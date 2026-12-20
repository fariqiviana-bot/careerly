# Farnavi — Free ATS Autofill & Job Saver (MV3)

A 100% free, least-privilege Manifest V3 browser extension for **human-in-the-loop** autofill on **Workday**, **Greenhouse**, and **Lever**, plus 1-click job saving into Farnavi's `/capture` inbox.

## Load Unpacked (Chrome, Edge, Brave)

1. Open your browser's extensions page:
   - **Chrome:** `chrome://extensions`
   - **Edge:** `edge://extensions`
   - **Brave:** `brave://extensions`
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select this `extension/` folder.
4. Pin **Farnavi** to your toolbar.

## Usage

- **Save Job to Farnavi:** Click the Farnavi icon on any job posting to send the cleaned URL, title, and selected/visible text (capped at 3,200 chars) straight to `/capture`.
- **Fill This Form:** Open a Workday, Greenhouse, or Lever application, click **Fill This Form**, review every populated field, and click **Submit** manually.
- **Local Profile & Optional MCP Sync:** Edit your details in **Local Profile** (stored strictly in `chrome.storage.local`), or paste a `resume:read` token from **Settings → Integrations** to pull your latest resume contact details once. The token is never persisted.

## Privacy & Permissions Guarantee

`manifest.json` requests **only** three permissions:

| Permission | Why it is requested |
| --- | --- |
| `activeTab` | Temporary access to the single tab you are viewing, **only** after you click the extension icon. |
| `storage` | Saves your local profile fields inside `chrome.storage.local` on your device. |
| `scripting` | Reads job text or fills matched empty inputs in the active tab when you click a button. |

- **No `<all_urls>` background access** — zero background page tracking or browsing-history reads.
- **No `tabs`, `cookies`, `history`, or `webRequest` permissions.**
- **No remote scripts, `eval`, or `new Function`.**
- **No auto-apply / auto-submit bot behavior:** The extension never clicks Submit or Apply buttons.
- **Sensitive fields strictly refused:** Never fills `password`, `hidden`, `file`, SSN, tax/national ID, gender/pronouns, race/ethnicity/EEOC, veteran status, disability, salary expectations, or date of birth.
