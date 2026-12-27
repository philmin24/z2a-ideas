/**
 * Zero to Antigravity — Full 4-Way Google Tasks Bridge (Google Apps Script)
 * Syncs: Web/Mobile Gemini <-> Android PWA <-> Home Antigravity <-> Office Antigravity
 *
 * Endpoints (all protected by SECRET_KEY):
 *   GET  ?key=SECRET_KEY                 -> Returns active [Z2A] tasks (used by Android PWA)
 *   POST { key, action: "list" }         -> Lists active [Z2A] tasks with listId & notes
 *   POST { key, action: "add", ... }     -> Adds a [Z2A] task with title, minutes, rating, notes
 *   POST { key, action: "update", ... }  -> Updates an existing [Z2A] task (id or match)
 *   POST { key, action: "delete", ... }  -> Deletes an existing [Z2A] task (id or match)
 *
 * Updating an existing deployment:
 * 1. Replace SECRET_KEY below with YOUR secret key.
 * 2. Press Ctrl+S to save.
 * 3. Deploy -> Manage deployments -> Edit (pencil) -> Version: "New version" -> Deploy.
 *    (Your /exec URL stays the exact same!)
 */

const SECRET_KEY = "REPLACE_WITH_YOUR_PRIVATE_SECRET_KEY";

const Z2A_PREFIX_RE = /^\s*(?:\[\s*(?:z2a|zero\s*to\s*antigravity)\s*\]|(?:z2a|zero\s*to\s*antigravity)\s*[:\-–—])/i;
const Z2A_LIST_RE = /^(?:z2a|zero\s*to\s*antigravity(?:\s*ideas?)?)$/i;

function doGet(e) {
  try {
    const providedKey = (e && e.parameter && e.parameter.key) ? String(e.parameter.key) : "";
    const authErr = validateKey(providedKey);
    if (authErr) return jsonResponse(authErr);

    const items = fetchZ2ATasks();
    return jsonResponse({
      ok: true,
      updatedAt: new Date().toISOString(),
      count: items.length,
      items: items,
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: formatError(err) });
  }
}

function doPost(e) {
  try {
    const rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const body = JSON.parse(rawBody);

    const providedKey = body.key || ((e && e.parameter && e.parameter.key) ? String(e.parameter.key) : "");
    const authErr = validateKey(providedKey);
    if (authErr) return jsonResponse(authErr);

    const action = String(body.action || "list").toLowerCase().trim();

    if (action === "list") {
      const items = fetchZ2ATasks();
      return jsonResponse({
        ok: true,
        action: "list",
        updatedAt: new Date().toISOString(),
        count: items.length,
        items: items,
      });
    }

    if (action === "add") {
      return jsonResponse(handleAdd(body));
    }

    if (action === "update") {
      return jsonResponse(handleUpdate(body));
    }

    if (action === "delete") {
      return jsonResponse(handleDelete(body));
    }

    return jsonResponse({ ok: false, error: "Unknown action: " + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: formatError(err) });
  }
}

function validateKey(providedKey) {
  if (!SECRET_KEY || SECRET_KEY === "REPLACE_WITH_YOUR_PRIVATE_SECRET_KEY") {
    return { ok: false, error: "Please set your SECRET_KEY in Code.gs and redeploy a New version." };
  }
  if (String(providedKey || "") !== SECRET_KEY) {
    return { ok: false, error: "Unauthorized: invalid secret key." };
  }
  return null;
}

function buildFormattedTitle(title, minutes, rating) {
  const cleanTitle = String(title || "").replace(Z2A_PREFIX_RE, "").trim();
  if (!cleanTitle) throw new Error("Title is required.");

  // If caller already passed a full pipe-formatted title and no separate minutes/rating
  if (cleanTitle.indexOf("|") !== -1 && minutes === undefined && rating === undefined) {
    return "[Z2A] " + cleanTitle;
  }

  const parts = ["[Z2A] " + cleanTitle];
  if (minutes !== undefined && minutes !== null && String(minutes).trim() !== "") {
    const minStr = String(minutes).trim();
    parts.push(/(?:m|min|분)$/i.test(minStr) ? minStr : minStr + "m");
  }
  if (rating !== undefined && rating !== null && String(rating).trim() !== "") {
    const num = Math.max(1, Math.min(5, Math.round(Number(rating))));
    if (!isNaN(num)) parts.push(String(num));
  }
  return parts.join(" | ");
}

function handleAdd(body) {
  const rawTitle = body.rawTitle
    ? (Z2A_PREFIX_RE.test(body.rawTitle) ? String(body.rawTitle).trim() : "[Z2A] " + String(body.rawTitle).trim())
    : buildFormattedTitle(body.title, body.minutes, body.rating);

  const notes = body.notes ? String(body.notes).trim() : "";
  const listId = "@default";

  const created = Tasks.Tasks.insert(
    { title: rawTitle, notes: notes },
    listId
  );

  return {
    ok: true,
    action: "add",
    item: {
      id: created.id,
      listId: listId,
      rawTitle: created.title,
      notes: created.notes || "",
      updated: created.updated || "",
    },
  };
}

function findMatchingZ2ATask(id, match) {
  const all = fetchZ2ATasks();

  if (id) {
    const byId = all.filter(function (t) { return t.id === String(id); });
    if (byId.length === 1) return { task: byId[0] };
    return { error: "No active [Z2A] task found with id: " + id };
  }

  if (match) {
    const needle = String(match).toLowerCase().trim();
    const hits = all.filter(function (t) {
      return t.rawTitle.toLowerCase().indexOf(needle) !== -1;
    });
    if (hits.length === 1) return { task: hits[0] };
    if (hits.length === 0) return { error: "No active [Z2A] task matched: " + match };
    return {
      error: "Multiple [Z2A] tasks matched '" + match + "'. Pass a more specific match or exact id.",
      matches: hits.map(function (h) { return { id: h.id, rawTitle: h.rawTitle }; }),
    };
  }

  return { error: "Please provide either 'id' or 'match'." };
}

function handleUpdate(body) {
  const found = findMatchingZ2ATask(body.id, body.match);
  if (found.error) return Object.assign({ ok: false }, found);

  const target = found.task;
  const patchPayload = {};

  if (body.rawTitle) {
    patchPayload.title = Z2A_PREFIX_RE.test(body.rawTitle)
      ? String(body.rawTitle).trim()
      : "[Z2A] " + String(body.rawTitle).trim();
  } else if (body.title !== undefined || body.minutes !== undefined || body.rating !== undefined) {
    // Preserve existing parsed parts when only some fields are updated
    const stripped = target.rawTitle.replace(Z2A_PREFIX_RE, "").trim();
    const segs = stripped.split("|").map(function (s) { return s.trim(); });
    const curTitle = segs[0] || stripped;
    const curMin = segs.length >= 2 ? segs[1] : undefined;
    const curRate = segs.length >= 3 ? segs[2] : undefined;

    patchPayload.title = buildFormattedTitle(
      body.title !== undefined ? body.title : curTitle,
      body.minutes !== undefined ? body.minutes : curMin,
      body.rating !== undefined ? body.rating : curRate
    );
  }

  if (body.notes !== undefined) {
    patchPayload.notes = String(body.notes).trim();
  }

  if (Object.keys(patchPayload).length === 0) {
    return { ok: false, error: "Nothing to update. Pass title, minutes, rating, or notes." };
  }

  const updated = Tasks.Tasks.patch(patchPayload, target.listId, target.id);
  return {
    ok: true,
    action: "update",
    item: {
      id: updated.id,
      listId: target.listId,
      rawTitle: updated.title,
      notes: updated.notes || "",
      updated: updated.updated || "",
    },
  };
}

function handleDelete(body) {
  const found = findMatchingZ2ATask(body.id, body.match);
  if (found.error) return Object.assign({ ok: false }, found);

  const target = found.task;
  Tasks.Tasks.remove(target.listId, target.id);

  return {
    ok: true,
    action: "delete",
    deleted: {
      id: target.id,
      listId: target.listId,
      rawTitle: target.rawTitle,
    },
  };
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
              listId: list.id,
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

function formatError(err) {
  return err && err.message ? err.message : String(err);
}
