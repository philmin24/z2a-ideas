# Zero to Antigravity — Video Ideas App

A minimalist, clean light-mode Android PWA for viewing **Zero to Antigravity** video ideas synced directly with **Web Gemini** and **Mobile Gemini** via Google Tasks.

- **Pure view-only UI:** Shows only **Topic Idea**, **Est. Render Length**, and **Difficulty (1–5 ★)**.
- **Sorting:** Sort by **Recent**, **Length** (`↑` shortest / `↓` longest), or **Difficulty** (`↑` lowest ★ / `↓` highest ★).
- **Zero server cost:** Static frontend on GitHub Pages + read-only Google Apps Script bridge to Google Tasks.

---

## 3-Minute Setup

### Step 1 — Deploy the Google Apps Script Bridge
1. Open [script.google.com](https://script.google.com) → click **New project** → name it `Z2A Ideas Bridge`.
2. Copy everything from `apps-script/Code.gs` and paste it into `Code.gs`.
3. Replace `REPLACE_WITH_YOUR_PRIVATE_SECRET_KEY` with any private passphrase (e.g., `z2a-my-secret-2026`).
4. In the left sidebar, click **`+`** next to **Services** → choose **Tasks API** → click **Add**.
5. Click **Deploy** → **New deployment** → select **Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone` *(reads are locked behind your `SECRET_KEY`)*
6. Click **Deploy**, authorize your Google account once, and copy the **Web app URL** (ends with `/exec`).

---

### Step 2 — Teach Gemini the Format (1-Time Rule)
Open Gemini (Web or Mobile) and send this once (or save it under **개인 인텔리전스 → 맞춤 지침 / 메모리**):

**English:**
> Remember this: Whenever I ask to add a Zero to Antigravity (or Z2A) video idea, add it to Google Tasks using the exact format `[Z2A] <Topic Title> | <minutes>m | <1-5>`. If I don't specify the video length or difficulty rating, guestimate realistic render minutes and difficulty (1 to 5) automatically. When I ask to delete or remove a Z2A idea, delete that task from Google Tasks.

**한국어:**
> 이거 기억해 줘: 내가 Zero to Antigravity(또는 Z2A) 영상 아이디어를 추가해 달라고 하면, 항상 Google Tasks에 `[Z2A] <주제> | <분>m | <1-5>` 형식으로 추가해 줘. 영상 길이(분)나 난이도(1~5)를 따로 말하지 않으면 현실적으로 알아서 추정해서 넣어 줘. 그리고 Z2A 아이디어를 삭제해 달라고 하면 Google Tasks에서 해당 작업을 삭제해 줘.

---

### Step 3 — Host on GitHub Pages & Install on Android
1. Create a GitHub repository (e.g. `z2a-ideas`) and push this folder to the `main` branch.
2. In your GitHub repo: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
3. Wait ~1 minute, then open `https://<your-username>.github.io/<repo-name>/` in **Chrome on Android**.
4. Tap Chrome's menu (`⋮`) → **Add to Home screen / Install app**.
5. Open the installed app → tap the **Settings (gear)** icon → paste your **Web App URL** and **Secret Key** → tap **Save & Sync**.
