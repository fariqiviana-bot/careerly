/**
 * Pure, zero-dependency ATS detection, field matching, safe human-in-the-loop
 * form autofill, and job-snapshot extraction for the Farnavi MV3 extension.
 *
 * Guarantees:
 * - Never clicks, triggers, or submits any form or submit/apply control.
 * - Strictly refuses password, hidden, file, auth, SSN, EEOC/demographic,
 *   salary, and date-of-birth inputs.
 * - Uses native prototype value setters + bubbling input/change events for
 *   React and Workday controlled inputs.
 */

export const MAX_SNAPSHOT_TEXT_CHARS = 3200;

const REFUSED_INPUT_TYPES = new Set([
  "password",
  "hidden",
  "file",
  "submit",
  "button",
  "checkbox",
  "radio",
  "reset",
  "image",
  "color",
  "range",
]);

const SENSITIVE_FIELD_RE =
  /\b(ssn|social\s*security|sin|national\s*id|tax\s*id|tin|ein|passport|driver'?s?\s*licen[cs]e|gender|sex|pronoun|sexual\s*orientation|lgbtq|transgender|race|ethnicity|hispanic|latino|eeoc|eeo|demographic|veteran|military|disability|handicap|accommodation|salary|compensation|desired\s*pay|expected\s*pay|pay\s*expectation|hourly\s*rate|wage|bonus|equity|current\s*pay|current\s*comp|dob|date\s*of\s*birth|birth\s*date|birthdate|birthday|age|password|passcode|pin|secret|token|otp|verification\s*code|captcha|credit\s*card|cvv|bank|routing|iban|visa|sponsorship|citizenship|work\s*authorization|authorized\s*to\s*work|felony|conviction|criminal|background\s*check|csrf)\b/i;

const SUBMIT_OR_APPLY_RE =
  /\b(submit|apply|apply\s+now|send\s+application|complete\s+application|finish\s+application|continue|next\s+step|sign\s+in|log\s+in|register|create\s+account)\b/i;

const NON_APPLICANT_FIELD_RE =
  /\b(reference|referee|emergency|supervisor|manager|recruiter|referrer|referred\s*by|spouse|guardian|next\s*of\s*kin|beneficiary|co\s*signer|contact\s*person)\b/i;

const PAST_EMPLOYMENT_RE =
  /\b(previous|former|past|prior|last|most\s*recent|recent)\s*(company|employer|organization|org|job|role|position|title)\b/i;

const DESIRED_ROLE_RE =
  /\b(desired|target|preferred|ideal|applying\s*for|applied\s*for)\b/i;

function tokenizeText(raw) {
  if (typeof raw !== "string" || !raw) return "";
  return raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[\s_\-[\].:/\\|()]+/g, " ")
    .trim()
    .toLowerCase();
}

function buildHaystack(d) {
  if (!d || typeof d !== "object") return "";
  return [
    d.dataAutomationId,
    d.autocomplete,
    d.id,
    d.name,
    d.ariaLabel,
    d.placeholder,
    d.labelText,
  ]
    .map(tokenizeText)
    .filter(Boolean)
    .join(" ");
}

/**
 * Classifies a URL into a supported ATS platform or "generic".
 * @param {string} url
 * @returns {"workday" | "greenhouse" | "lever" | "generic"}
 */
export function detectAtsPlatform(url) {
  if (typeof url !== "string" || !url.trim()) return "generic";
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "generic";
    const host = parsed.hostname.toLowerCase();
    if (host === "myworkdayjobs.com" || host.endsWith(".myworkdayjobs.com")) return "workday";
    if (host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io" || host.endsWith(".greenhouse.io")) {
      return "greenhouse";
    }
    if (host === "jobs.lever.co" || host.endsWith(".lever.co")) return "lever";
    return "generic";
  } catch {
    return "generic";
  }
}

/**
 * Explicitly identifies submit, apply, or form-action controls so autofill
 * never interacts with or clicks them.
 * @param {Record<string, any>} descriptor
 * @returns {boolean}
 */
export function isSubmitOrApplyControl(descriptor) {
  if (!descriptor || typeof descriptor !== "object") return false;
  const type = String(descriptor.type || "").trim().toLowerCase();
  const tag = String(descriptor.tagName || "").trim().toLowerCase();
  const role = String(descriptor.role || "").trim().toLowerCase();

  if (type === "submit" || type === "reset") return true;

  const isButtonLike = tag === "button" || type === "button" || type === "image" || role === "button";
  const actionText = [
    descriptor.textContent,
    descriptor.innerText,
    descriptor.value,
    descriptor.ariaLabel,
    descriptor.id,
    descriptor.name,
    descriptor.dataAutomationId,
  ]
    .map(tokenizeText)
    .filter(Boolean)
    .join(" ");

  if (isButtonLike && SUBMIT_OR_APPLY_RE.test(actionText)) return true;
  if (tag === "a" && role === "button" && SUBMIT_OR_APPLY_RE.test(actionText)) return true;
  return false;
}

/**
 * Returns true if the input descriptor represents a sensitive/auth/EEOC/salary/DOB
 * field or a refused input type such as password, hidden, or file.
 * @param {Record<string, any>} descriptor
 * @returns {boolean}
 */
export function isSensitiveField(descriptor) {
  if (!descriptor || typeof descriptor !== "object") return false;
  const type = String(descriptor.type || "text").trim().toLowerCase();
  if (type === "password" || type === "hidden" || type === "file") return true;
  const haystack = buildHaystack(descriptor);
  return Boolean(haystack && SENSITIVE_FIELD_RE.test(haystack));
}

/**
 * Maps a form input descriptor to a safe Farnavi profile key, or null if
 * unmatched, non-fillable, submit/apply, or sensitive.
 * @param {Record<string, any>} descriptor
 * @returns {"firstName" | "lastName" | "fullName" | "email" | "phone" | "location" | "linkedin" | "website" | "currentRole" | "currentCompany" | null}
 */
export function matchProfileField(descriptor) {
  if (!descriptor || typeof descriptor !== "object") return null;
  if (descriptor.disabled || descriptor.readOnly) return null;

  const tag = String(descriptor.tagName || "input").trim().toLowerCase();
  if (tag !== "input" && tag !== "textarea" && tag !== "select") return null;

  const type = String(descriptor.type || (tag === "input" ? "text" : "")).trim().toLowerCase();
  if (tag === "input" && REFUSED_INPUT_TYPES.has(type)) return null;
  if (isSubmitOrApplyControl(descriptor)) return null;
  if (isSensitiveField(descriptor)) return null;

  const auto = String(descriptor.autocomplete || "").trim().toLowerCase();
  const rawName = String(descriptor.name || "").trim().toLowerCase();
  const rawId = String(descriptor.id || "").trim().toLowerCase();
  const automation = tokenizeText(descriptor.dataAutomationId || "");
  const haystack = buildHaystack(descriptor);

  // Never autofill third-party contact fields (references, emergency contacts, supervisors)
  if (NON_APPLICANT_FIELD_RE.test(haystack)) {
    return null;
  }

  // 1. First / Last name (before generic name)
  if (
    auto === "given-name" ||
    automation.includes("first name") ||
    /\b(first\s*name|fname|given\s*name)\b/i.test(haystack)
  ) {
    return "firstName";
  }
  if (
    auto === "family-name" ||
    automation.includes("last name") ||
    /\b(last\s*name|lname|family\s*name|surname)\b/i.test(haystack)
  ) {
    return "lastName";
  }

  // 2. Email
  if (type === "email" || auto === "email" || /\b(e\s*mail)\b/i.test(haystack)) {
    return "email";
  }

  // 3. Phone (exclude phone extension / prefix / country / dial code / area code / fax)
  if (
    !/\b(ext|extension|prefix|country|dial\s*code|calling\s*code|area\s*code|fax)\b/i.test(haystack) &&
    (
      type === "tel" ||
      auto === "tel" ||
      auto === "tel-national" ||
      /\b(phone|phone\s*number|mobile|telephone|cell)\b/i.test(haystack)
    )
  ) {
    return "phone";
  }

  // 4. LinkedIn (before generic website/url)
  if (/\blinked\s*in\b/i.test(haystack)) {
    return "linkedin";
  }

  // 5. Portfolio / Personal Website (exclude GitHub/social profiles and company/employer websites)
  if (
    !/\b(git\s*hub|twitter|dribbble|behance|stack\s*overflow)\b/i.test(haystack) &&
    !/\b(company|employer|organization|org|business|corporate)\s*(web\s*site|site|url)\b/i.test(haystack) &&
    /\b(portfolio|website|personal\s*site|personal\s*url|home\s*page|web\s*site|other\s*website)\b/i.test(haystack)
  ) {
    return "website";
  }

  // 6. Location / City (Workday addressSection_city, Greenhouse location; exclude company/office location & street address)
  if (
    auto !== "street-address" &&
    !/\b(company|employer|office|work|business|corporate)\s*(location|city|address)\b/i.test(haystack) &&
    !/\bstreet\s*address\b/i.test(haystack) &&
    (
      auto === "address-level2" ||
      automation.includes("address section city") ||
      /\b(location|city|current\s*location|city\s*state)\b/i.test(haystack)
    )
  ) {
    return "location";
  }

  // 7. Current Role / Title (MUST run before Current Company; exclude past or desired/target roles)
  if (
    !PAST_EMPLOYMENT_RE.test(haystack) &&
    !DESIRED_ROLE_RE.test(haystack) &&
    (
      auto === "organization-title" ||
      /\b(current\s*role|current\s*title|job\s*title|headline|current\s*position|position\s*title|organization\s*title)\b/i.test(haystack)
    )
  ) {
    return "currentRole";
  }

  // 8. Current Company (Lever uses name="org"; exclude past employers and company location/website/attributes)
  if (
    !PAST_EMPLOYMENT_RE.test(haystack) &&
    !/\b(web\s*site|site|url|location|city|address|size|industry|description)\b/i.test(haystack) &&
    (
      auto === "organization" ||
      rawName === "org" ||
      rawId === "org" ||
      /\b(current\s*company|company\s*name|company|employer|current\s*employer|organization|current\s*organization)\b/i.test(haystack)
    )
  ) {
    return "currentCompany";
  }

  // 9. Full Name (Lever uses name="name")
  if (
    auto === "name" ||
    rawName === "name" ||
    rawId === "name" ||
    /\b(full\s*name|legal\s*name|candidate\s*name|your\s*name|applicant\s*name)\b/i.test(haystack)
  ) {
    return "fullName";
  }

  return null;
}

function getLabelTextForElement(doc, el) {
  try {
    if (el.id && typeof doc.querySelector === "function") {
      const escaped = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(el.id) : el.id.replace(/"/g, '\\"');
      const lbl = doc.querySelector(`label[for="${escaped}"]`);
      if (lbl && lbl.textContent) return lbl.textContent.trim().slice(0, 200);
    }
    const parentLabel = typeof el.closest === "function" ? el.closest("label") : null;
    if (parentLabel && parentLabel.textContent) return parentLabel.textContent.trim().slice(0, 200);
  } catch {
    // Ignore selector issues
  }
  return "";
}

/**
 * Sets a form element's value via its native prototype setter and dispatches
 * bubbling input + change events (required for React/Workday controlled inputs).
 */
export function applyPlanValueToElement(doc, el, value) {
  const str = String(value ?? "");
  const view = doc?.defaultView || globalThis;
  const tag = String(el.tagName || "").toUpperCase();

  if (tag === "SELECT") {
    const opts = Array.from(el.options || []);
    const target = str.trim().toLowerCase();
    const match = opts.find(
      (o) =>
        String(o.value || "").trim().toLowerCase() === target ||
        String(o.textContent || "").trim().toLowerCase() === target
    );
    if (!match) return false;
    const setter = view.HTMLSelectElement?.prototype
      ? Object.getOwnPropertyDescriptor(view.HTMLSelectElement.prototype, "value")?.set
      : null;
    if (setter) setter.call(el, match.value);
    else el.value = match.value;
  } else if (tag === "TEXTAREA") {
    const setter = view.HTMLTextAreaElement?.prototype
      ? Object.getOwnPropertyDescriptor(view.HTMLTextAreaElement.prototype, "value")?.set
      : null;
    if (setter) setter.call(el, str);
    else el.value = str;
  } else {
    const setter = view.HTMLInputElement?.prototype
      ? Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, "value")?.set
      : null;
    if (setter) setter.call(el, str);
    else el.value = str;
  }

  const EventCtor = view.Event || Event;
  el.dispatchEvent(new EventCtor("input", { bubbles: true }));
  el.dispatchEvent(new EventCtor("change", { bubbles: true }));
  return true;
}

function resolveProfileValue(profile, field) {
  if (!profile || typeof profile !== "object") return "";
  const direct = profile[field];
  if (typeof direct === "string" && direct.trim()) return direct.trim();
  if (field === "fullName") {
    const combined = [profile.firstName, profile.lastName].map((s) => String(s || "").trim()).filter(Boolean).join(" ");
    if (combined) return combined;
  }
  return "";
}

/**
 * Fills matched safe inputs in a Document using the provided profile object.
 * Never fills sensitive/auth fields and never clicks or submits any control.
 *
 * @param {Document} doc
 * @param {Record<string, string>} profile
 * @param {{ overwrite?: boolean, url?: string }} [opts]
 */
export function fillAtsFormInDocument(doc, profile, opts = {}) {
  const url = typeof opts.url === "string" ? opts.url : doc?.location?.href || "";
  const platform = detectAtsPlatform(url);
  const overwrite = opts.overwrite === true;
  const filledFields = [];
  let skippedSensitiveCount = 0;

  if (!doc || typeof doc.querySelectorAll !== "function") {
    return { platform, filledFields, skippedSensitiveCount, filledCount: 0 };
  }

  const controls = Array.from(doc.querySelectorAll("input, textarea, select"));
  for (const el of controls) {
    if (el.disabled || el.readOnly) continue;

    const descriptor = {
      tagName: el.tagName,
      type: el.getAttribute?.("type") || el.type || "",
      id: el.id || "",
      name: el.getAttribute?.("name") || el.name || "",
      autocomplete: el.getAttribute?.("autocomplete") || "",
      ariaLabel: el.getAttribute?.("aria-label") || "",
      placeholder: el.getAttribute?.("placeholder") || "",
      dataAutomationId: el.getAttribute?.("data-automation-id") || "",
      role: el.getAttribute?.("role") || "",
      labelText: getLabelTextForElement(doc, el),
      value: el.value || "",
      disabled: Boolean(el.disabled),
      readOnly: Boolean(el.readOnly),
    };

    if (isSensitiveField(descriptor)) {
      skippedSensitiveCount++;
      continue;
    }

    const field = matchProfileField(descriptor);
    if (!field) continue;

    const nextValue = resolveProfileValue(profile, field);
    if (!nextValue) continue;

    const currentValue = String(el.value || "").trim();
    if (currentValue && !overwrite) continue;

    const applied = applyPlanValueToElement(doc, el, nextValue);
    if (applied) {
      filledFields.push({
        field,
        target: descriptor.dataAutomationId || descriptor.id || descriptor.name || field,
      });
    }
  }

  return {
    platform,
    filledFields,
    skippedSensitiveCount,
    filledCount: filledFields.length,
  };
}

/**
 * Extracts a clean, bounded job snapshot from a Document for /capture handoff.
 * Rejects non-http(s) URLs and caps text at MAX_SNAPSHOT_TEXT_CHARS (3200).
 *
 * @param {Document} doc
 * @param {string} [url]
 * @returns {{ title: string, company: string, url: string, text: string }}
 */
export function extractJobSnapshotFromDocument(doc, url) {
  const rawUrl = typeof url === "string" ? url.trim() : String(doc?.location?.href || "").trim();
  let safeUrl = "";
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        safeUrl = parsed.toString().slice(0, 2048);
      }
    } catch {
      safeUrl = "";
    }
  }

  const h1 = String(doc?.querySelector?.("h1")?.textContent || "").replace(/\s+/g, " ").trim();
  const docTitle = String(doc?.title || "").replace(/\s+/g, " ").trim();
  const title = (docTitle || h1).slice(0, 300);

  let company = String(doc?.querySelector?.('meta[property="og:site_name"]')?.getAttribute?.("content") || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!company && docTitle) {
    const atMatch = docTitle.match(/\bat\s+([^|\-–—]{2,80})/i);
    if (atMatch) company = atMatch[1].trim();
  }
  company = company.slice(0, 160);

  let rawText = "";
  try {
    rawText = String(doc?.defaultView?.getSelection?.()?.toString() || "").trim();
  } catch {
    rawText = "";
  }
  if (!rawText) {
    rawText = String(doc?.body?.innerText || doc?.body?.textContent || "");
  }
  const text = rawText.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_SNAPSHOT_TEXT_CHARS);

  return { title, company, url: safeUrl, text };
}
