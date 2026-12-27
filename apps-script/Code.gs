/**
 * Zero to Antigravity — Read-Only Google Tasks Bridge (Google Apps Script)
 *
 * Setup (takes ~2 minutes):
 * 1. Go to https://script.google.com -> New project -> name it "Z2A Ideas Bridge".
 * 2. Paste this entire file into Code.gs and replace SECRET_KEY below with any
 *    private passphrase you choose.
 * 3. In the left sidebar, click "+" next to "Services" -> add "Tasks API" (identifier: Tasks).
 * 4. Click "Deploy" -> "New deployment" -> Type: "Web app"
 *    - Execute as: Me
 *    - Who has access: Anyone   (protected by your SECRET_KEY below)
 * 5. Authorize once, copy the Web App URL (ends with /exec), and paste both
 *    the URL and your SECRET_KEY into the Z2A Ideas app's Settings screen.
 */

const SECRET_KEY = "REPLACE_WITH_YOUR_PRIVATE_SECRET_KEY";

const Z2A_PREFIX_RE = /^\s*(?:\[\s*(?:z2a|zero\s*to\s*antigravity)\s*\]|(?:z2a|zero\s*to\s*antigravity)\s*[:\-–—])/i;
const Z2A_LIST_RE = /^(?:z2a|zero\s*to\s*antigravity(?:\s*ideas?)?)$/i;

function doGet(e) {
  try {
    const providedKey = (e && e.parameter && e.parameter.key) ? String(e.parameter.key) : "";

    if (!SECRET_KEY || SECRET_KEY === "REPLACE_WITH_YOUR_PRIVATE_SECRET_KEY") {
      return jsonResponse({
        ok: false,
        error: "Please set your SECRET_KEY in Code.gs and redeploy.",
      });
    }

    if (providedKey !== SECRET_KEY) {
      return jsonResponse({
        ok: false,
        error: "Unauthorized: invalid secret key.",
      });
    }

    const items = fetchZ2ATasks();
    return jsonResponse({
      ok: true,
      updatedAt: new Date().toISOString(),
      count: items.length,
      items: items,
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function fetchZ2ATasks() {
  const results = [];
  let listPageToken = null;
  let orderIndex = 0;

  do {
    const listsRes = Tasks.Tasklists.list({
      maxResults: 100,
      pageToken: listPageToken || undefined,
    });

    const taskLists = (listsRes && listsRes.items) ? listsRes.items : [];

    for (let i = 0; i < taskLists.length; i++) {
      const list = taskLists[i];
      const isDedicatedList = Z2A_LIST_RE.test(String(list.title || "").trim());
      let taskPageToken = null;

      do {
        const tasksRes = Tasks.Tasks.list(list.id, {
          maxResults: 100,
          showCompleted: false,
          showHidden: false,
          showDeleted: false,
          pageToken: taskPageToken || undefined,
        });

        const tasks = (tasksRes && tasksRes.items) ? tasksRes.items : [];

        for (let j = 0; j < tasks.length; j++) {
          const task = tasks[j];
          if (!task || !task.title || task.status === "completed") continue;

          const title = String(task.title).trim();
          if (isDedicatedList || Z2A_PREFIX_RE.test(title)) {
            results.push({
              id: task.id,
              rawTitle: title,
              notes: task.notes ? String(task.notes).trim() : "",
              updated: task.updated || "",
              listTitle: list.title || "",
              order: orderIndex++,
            });
          }
        }

        taskPageToken = tasksRes ? tasksRes.nextPageToken : null;
      } while (taskPageToken);
    }

    listPageToken = listsRes ? listsRes.nextPageToken : null;
  } while (listPageToken);

  return results;
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
