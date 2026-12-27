---
name: z2a-ideas
description: >-
  Manage Zero to Antigravity video ideas synced 4-way across Home Antigravity, Office Antigravity,
  Web/Mobile Gemini, and the Android Z2A Ideas PWA via Google Tasks & Apps Script.
  Use this skill whenever the user asks to list, read, add, update, backfill descriptions, or delete
  Zero to Antigravity (Z2A) video ideas or pull an idea from their Z2A Ideas app.
---

# Zero to Antigravity Ideas Sync Skill (`z2a-ideas`)

Zero-dependency PowerShell CLI (`scripts/z2a.ps1`) that reads and writes `[Z2A]` video ideas through your personal Google Apps Script bridge (`Z2A_ENDPOINT_URL` + `Z2A_SECRET_KEY`).

- **No Google account sign-in required on the machine** (safe for office/work PCs — scoped strictly to `[Z2A]` Google Tasks only).
- **4-way real-time sync:** Changes immediately appear in your **Android Z2A Ideas PWA**, **Web/Mobile Gemini**, **Home Antigravity**, and **Office Antigravity**.

---

## 1. One-Time Setup on Any Windows PC (Home or Office)

Store your Apps Script Web App URL and Secret Key once in Windows User environment variables (never hardcode them in prompts or repo files):

```powershell
[Environment]::SetEnvironmentVariable("Z2A_ENDPOINT_URL", "https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec", "User")
[Environment]::SetEnvironmentVariable("Z2A_SECRET_KEY", "your-secret-key", "User")
```

`scripts/z2a.ps1` automatically reads `Process` -> `User` -> `Machine` scopes even without restarting your terminal.

---

## 2. Format Rules (Always Enforce)

- **Title:** Concise, punchy topic title (no `[Z2A]` prefix needed when using `-Title`; script & Apps Script format it automatically as `[Z2A] <Title> | <Minutes>m | <Rating>`).
- **Minutes (`-Minutes`):** Realistic estimated final edited YouTube video render length in whole minutes (e.g., `8`, `10`, `12`). Guestimate if the user doesn't specify.
- **Difficulty (`-Rating`):** Integer `1` to `5` (`1` = very easy 1-prompt demo, `5` = complex end-to-end build/edit). Guestimate if the user doesn't specify.
- **Build Description (`-Notes` or `-NotesFile`):** Always include a crisp 3–4 line `Hook / Build / Payoff` summary so tapping the card in the Android app reminds the user exactly how to build and film the episode later.

---

## 3. CLI Commands (`scripts/z2a.ps1`)

Locate the script relative to this skill folder (`$env:USERPROFILE\.gemini\config\skills\z2a-ideas\scripts\z2a.ps1`).

### List All Ideas
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:USERPROFILE\.gemini\config\skills\z2a-ideas\scripts\z2a.ps1" -Action list
```
Add `-Json` to get raw JSON output (`items` with `id`, `listId`, `rawTitle`, `notes`, `updated`).

### Add a New Idea (with Build Description)
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:USERPROFILE\.gemini\config\skills\z2a-ideas\scripts\z2a.ps1" `
  -Action add `
  -Title "3-Second Voice Expense Tracker Controlled by Gemini" `
  -Minutes 8 `
  -Rating 2 `
  -Notes "Hook: Replace paid budgeting apps with a $0 voice-controlled phone app.`nBuild: 1) Google Tasks + Apps Script bridge 2) Build clean PWA with monthly spend bars 3) Deploy on GitHub Pages.`nPayoff: Speak an expense to Gemini and watch the mobile chart jump live."
```

*(For multi-line Korean/English notes, you can write the description to a UTF-8 temp file and pass `-NotesFile "path\to\notes.txt"` to avoid shell escaping issues.)*

### Update an Existing Idea (Title, Length, Difficulty, or Build Notes)
Match by `-Id "<taskId>"` (from `-Action list -Json`) or unique partial title `-Match "<keyword>"`:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:USERPROFILE\.gemini\config\skills\z2a-ideas\scripts\z2a.ps1" `
  -Action update `
  -Match "Voice Expense Tracker" `
  -Minutes 9 `
  -Rating 3 `
  -NotesFile "path\to\updated_notes.txt"
```

### Delete an Idea
Always confirm the target item first with `-Action list` if there is any ambiguity:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:USERPROFILE\.gemini\config\skills\z2a-ideas\scripts\z2a.ps1" `
  -Action delete `
  -Match "Voice Expense Tracker"
```
