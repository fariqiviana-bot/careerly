import {
  MAX_SNAPSHOT_TEXT_CHARS,
  detectAtsPlatform,
  isSensitiveField,
  matchProfileField,
} from "./lib/ats-autofill.mjs";

const STORAGE_KEY = "farnavi_extension_profile_v1";
const DEFAULT_APP_ORIGIN = "https://farnavi.com";
const PROFILE_KEYS = [
  "firstName",
  "lastName",
  "fullName",
  "email",
  "phone",
  "location",
  "currentRole",
  "currentCompany",
  "linkedin",
  "website",
  "appOrigin",
];

const PLATFORM_LABELS = {
  workday: "Workday",
  greenhouse: "Greenhouse",
  lever: "Lever",
  generic: "Web",
};

const platformBadge = document.getElementById("platform-badge");
const saveJobBtn = document.getElementById("save-job-btn");
const fillFormBtn = document.getElementById("fill-form-btn");
const statusMsg = document.getElementById("status-msg");
const profileForm = document.getElementById("profile-form");
const mcpTokenInput = document.getElementById("mcp-token-input");
const syncMcpBtn = document.getElementById("sync-mcp-btn");

function setStatus(text, kind = "ok") {
  statusMsg.textContent = text;
  statusMsg.className = text ? `status is-${kind}` : "status";
}

function normalizeAppOrigin(raw) {
  const candidate = String(raw || "").trim() || DEFAULT_APP_ORIGIN;
  try {
    const u = new URL(candidate);
    const host = u.hostname.toLowerCase();
    const isLocal = host === "localhost" || host === "127.0.0.1";
    const isFarnavi = host === "farnavi.com" || host === "www.farnavi.com" || host.endsWith(".farnavi.com");
    if (u.protocol === "https:" && (isFarnavi || isLocal)) {
      return u.origin;
    }
    if (u.protocol === "http:" && isLocal) {
      return u.origin;
    }
    return DEFAULT_APP_ORIGIN;
  } catch {
    return DEFAULT_APP_ORIGIN;
  }
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs && tabs[0] ? tabs[0] : null;
}

async function loadProfile() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const profile = stored && typeof stored[STORAGE_KEY] === "object" ? stored[STORAGE_KEY] : {};
  for (const key of PROFILE_KEYS) {
    const input = profileForm.elements.namedItem(key);
    if (input && "value" in input) {
      input.value = typeof profile[key] === "string" ? profile[key] : key === "appOrigin" ? DEFAULT_APP_ORIGIN : "";
    }
  }
  return profile;
}

function readProfileFromForm() {
  const profile = {};
  for (const key of PROFILE_KEYS) {
    const input = profileForm.elements.namedItem(key);
    if (input && "value" in input) {
      profile[key] = String(input.value || "").trim();
    }
  }
  profile.appOrigin = normalizeAppOrigin(profile.appOrigin);
  return profile;
}

async function saveProfile(profile) {
  await chrome.storage.local.set({ [STORAGE_KEY]: profile });
}

function resolveProfileValue(profile, field) {
  const direct = String(profile[field] || "").trim();
  if (direct) return direct;
  if (field === "fullName") {
    return [profile.firstName, profile.lastName].map((s) => String(s || "").trim()).filter(Boolean).join(" ");
  }
  return "";
}

async function init() {
  await loadProfile();
  try {
    const tab = await getActiveTab();
    const platform = detectAtsPlatform(tab?.url || "");
    platformBadge.textContent = PLATFORM_LABELS[platform] || "Web";
  } catch {
    platformBadge.textContent = "Web";
  }
}

profileForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const profile = readProfileFromForm();
  await saveProfile(profile);
  setStatus("Local profile saved in this browser.", "ok");
});

saveJobBtn.addEventListener("click", async () => {
  saveJobBtn.disabled = true;
  setStatus("");
  try {
    const tab = await getActiveTab();
    if (!tab || typeof tab.id !== "number") {
      throw new Error("No active tab available.");
    }
    const tabUrl = String(tab.url || "");
    if (!/^https?:\/\//i.test(tabUrl)) {
      throw new Error("Open an http(s) job posting page first.");
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (maxChars) => {
        const h1 = String(document.querySelector("h1")?.textContent || "").replace(/\s+/g, " ").trim();
        const title = String(document.title || h1).replace(/\s+/g, " ").trim().slice(0, 300);
        const sel = String(window.getSelection?.()?.toString() || "").trim();
        const body = String(document.body?.innerText || document.body?.textContent || "");
        const text = (sel || body).replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, maxChars);
        return { url: window.location.href, title, text };
      },
      args: [MAX_SNAPSHOT_TEXT_CHARS],
    });

    const snap = results?.[0]?.result;
    if (!snap || !/^https?:\/\//i.test(String(snap.url || ""))) {
      throw new Error("Could not capture job details from this page.");
    }

    const profile = readProfileFromForm();
    const appOrigin = normalizeAppOrigin(profile.appOrigin);
    const qs = new URLSearchParams();
    qs.set("url", String(snap.url).slice(0, 2048));
    if (snap.title) qs.set("title", String(snap.title).slice(0, 300));
    if (snap.text) qs.set("text", String(snap.text).slice(0, MAX_SNAPSHOT_TEXT_CHARS));

    await chrome.tabs.create({ url: `${appOrigin}/capture?${qs.toString()}` });
    setStatus("Opened job in Farnavi Capture.", "ok");
  } catch (err) {
    setStatus(err?.message || "Failed to save job.", "err");
  } finally {
    saveJobBtn.disabled = false;
  }
});

fillFormBtn.addEventListener("click", async () => {
  fillFormBtn.disabled = true;
  setStatus("");
  try {
    const profile = readProfileFromForm();
    await saveProfile(profile);

    const hasAnyValue = PROFILE_KEYS.some((k) => k !== "appOrigin" && Boolean(profile[k]));
    if (!hasAnyValue) {
      document.getElementById("profile-panel").open = true;
      throw new Error("Add at least one profile field (or sync via MCP) first.");
    }

    const tab = await getActiveTab();
    if (!tab || typeof tab.id !== "number") {
      throw new Error("No active tab available.");
    }
    if (!/^https?:\/\//i.test(String(tab.url || ""))) {
      throw new Error("Open an http(s) job application page first.");
    }

    // Step 1: Collect input descriptors from the active tab (read-only)
    const scanResults = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const els = Array.from(document.querySelectorAll("input, textarea, select"));
        return els.map((el, index) => {
          let labelText = "";
          try {
            if (el.id) {
              const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
              if (lbl?.textContent) labelText = lbl.textContent.trim().slice(0, 200);
            }
            if (!labelText) {
              const parent = el.closest("label");
              if (parent?.textContent) labelText = parent.textContent.trim().slice(0, 200);
            }
          } catch {
            // ignore
          }
          const inputType = String(el.getAttribute("type") || el.type || "").toLowerCase();
          const isSensitive = inputType === "password" || inputType === "hidden";
          return {
            index,
            tagName: el.tagName,
            type: inputType,
            id: el.id || "",
            name: el.getAttribute("name") || el.name || "",
            autocomplete: el.getAttribute("autocomplete") || "",
            ariaLabel: el.getAttribute("aria-label") || "",
            placeholder: el.getAttribute("placeholder") || "",
            dataAutomationId: el.getAttribute("data-automation-id") || "",
            role: el.getAttribute("role") || "",
            labelText,
            value: isSensitive ? "" : (el.value || ""),
            disabled: Boolean(el.disabled),
            readOnly: Boolean(el.readOnly),
          };
        });
      },
    });

    const descriptors = Array.isArray(scanResults?.[0]?.result) ? scanResults[0].result : [];
    const plan = [];
    let skippedSensitiveCount = 0;

    for (const d of descriptors) {
      if (d.disabled || d.readOnly) continue;
      if (isSensitiveField(d)) {
        skippedSensitiveCount++;
        continue;
      }
      const field = matchProfileField(d);
      if (!field) continue;
      if (String(d.value || "").trim()) continue;
      const val = resolveProfileValue(profile, field);
      if (!val) continue;
      plan.push({ index: d.index, field, value: val });
    }

    if (plan.length === 0) {
      setStatus(
        skippedSensitiveCount > 0
          ? `No empty matching safe fields found (${skippedSensitiveCount} sensitive field(s) skipped).`
          : "No empty matching safe fields found on this page.",
        "ok"
      );
      return;
    }

    // Step 2: Apply ONLY matched safe values via native setters; never click any button
    const applyResults = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (items) => {
        const els = Array.from(document.querySelectorAll("input, textarea, select"));
        let filled = 0;
        for (const item of items) {
          const el = els[item.index];
          if (!el || el.disabled || el.readOnly) continue;
          const tag = String(el.tagName || "").toUpperCase();
          if (tag === "SELECT") {
            const target = String(item.value || "").trim().toLowerCase();
            const match = Array.from(el.options || []).find(
              (o) =>
                String(o.value || "").trim().toLowerCase() === target ||
                String(o.textContent || "").trim().toLowerCase() === target
            );
            if (!match) continue;
            const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
            if (setter) setter.call(el, match.value);
            else el.value = match.value;
          } else if (tag === "TEXTAREA") {
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
            if (setter) setter.call(el, item.value);
            else el.value = item.value;
          } else {
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
            if (setter) setter.call(el, item.value);
            else el.value = item.value;
          }
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
          filled++;
        }
        return filled;
      },
      args: [plan],
    });

    const filledCount = Number(applyResults?.[0]?.result || 0);
    const skipNote = skippedSensitiveCount > 0 ? ` Skipped ${skippedSensitiveCount} sensitive field(s).` : "";
    setStatus(`Filled ${filledCount} field(s).${skipNote} Review and click Submit manually.`, "ok");
  } catch (err) {
    setStatus(err?.message || "Failed to autofill this page.", "err");
  } finally {
    fillFormBtn.disabled = false;
  }
});

syncMcpBtn.addEventListener("click", async () => {
  const token = String(mcpTokenInput.value || "").trim();
  if (!token) {
    setStatus("Paste a resume:read MCP token first.", "err");
    return;
  }
  syncMcpBtn.disabled = true;
  setStatus("");
  try {
    const profile = readProfileFromForm();
    const appOrigin = normalizeAppOrigin(profile.appOrigin);
    const callMcp = async (args) => {
      const res = await fetch(`${appOrigin}/api/mcp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "read_resume", arguments: args },
        }),
      });
      if (!res.ok) throw new Error(`MCP request failed (HTTP ${res.status}). Check token and App URL.`);
      return res.json();
    };

    const listResp = await callMcp({});
    const resumes = listResp?.result?.structuredContent?.resumes || [];
    if (!resumes.length) throw new Error("No resumes found in your Farnavi account.");

    const docResp = await callMcp({ documentId: resumes[0].id });
    const content = docResp?.result?.structuredContent?.resume?.content || {};
    const fullName = String(content.name || content.fullName || "").trim();
    const parts = fullName.split(/\s+/).filter(Boolean);
    const firstExp = Array.isArray(content.experience) && content.experience[0] ? content.experience[0] : {};

    const nextProfile = {
      ...profile,
      fullName,
      firstName: parts[0] || profile.firstName || "",
      lastName: parts.length > 1 ? parts.slice(1).join(" ") : profile.lastName || "",
      email: String(content.email || profile.email || "").trim(),
      phone: String(content.phone || profile.phone || "").trim(),
      location: String(content.location || profile.location || "").trim(),
      linkedin: String(content.linkedin || profile.linkedin || "").trim(),
      website: String(content.website || profile.website || "").trim(),
      currentRole: String(content.role || firstExp.role || firstExp.title || profile.currentRole || "").trim(),
      currentCompany: String(firstExp.company || profile.currentCompany || "").trim(),
      appOrigin,
    };

    await saveProfile(nextProfile);
    await loadProfile();
    mcpTokenInput.value = "";
    setStatus(`Synced contact info from "${resumes[0].title}".`, "ok");
  } catch (err) {
    setStatus(err?.message || "Could not sync from Farnavi MCP.", "err");
  } finally {
    syncMcpBtn.disabled = false;
  }
});

void init();
