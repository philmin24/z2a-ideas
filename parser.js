/**
 * Forgiving parser & deterministic sorter for Zero to Antigravity ideas.
 *
 * Expected primary format from Gemini:
 *   [Z2A] Auto-sort Gmail receipts into Sheets | 8m | 3
 *
 * Also handles flexible variations gracefully:
 *   - Case-insensitive [z2a], Z2A:, [Zero to Antigravity]
 *   - Separators: |, —, –, •, /
 *   - Minutes: 8m, 8 min, 8 mins, 8 minutes, 8분, 8-10m, 10~12분
 *   - Rating: 3, 3/5, 3★, ★3, ★★★, ★★★☆☆, 3 stars, 3점, 난이도 3, 별 3개
 *   - Extra length/rating tucked into task `notes`
 */

const PREFIX_RE = /^\s*(?:\[\s*(?:z2a|zero\s*to\s*antigravity)\s*\]|(?:z2a|zero\s*to\s*antigravity)\s*[:\-–—])\s*/i;

/**
 * Parse a minutes token like "8m", "12 min", "8-10m", "8분", "10~12분".
 * Returns { value: number, label: string } or null.
 */
export function parseMinutes(text) {
  if (!text) return null;
  const cleaned = String(text).trim();

  // Range like "8-10m", "8~10 min", "8-10분"
  const rangeMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*[-–~]\s*(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m|분)\b/i)
    || cleaned.match(/(\d+(?:\.\d+)?)\s*[-–~]\s*(\d+(?:\.\d+)?)\s*분/i);
  if (rangeMatch) {
    const low = parseFloat(rangeMatch[1]);
    const high = parseFloat(rangeMatch[2]);
    if (Number.isFinite(low) && Number.isFinite(high) && high > 0) {
      const avg = (low + high) / 2;
      return {
        value: avg,
        label: `${formatNum(low)}–${formatNum(high)} min`,
      };
    }
  }

  // Single duration like "8m", "8 min", "12 minutes", "8분"
  const singleMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)\b/i)
    || cleaned.match(/(\d+(?:\.\d+)?)\s*분/);
  if (singleMatch) {
    const num = parseFloat(singleMatch[1]);
    if (Number.isFinite(num) && num > 0) {
      return {
        value: num,
        label: `${formatNum(num)} min`,
      };
    }
  }

  return null;
}

/**
 * Parse a 1-5 difficulty rating token like "3", "3/5", "3★", "★★★☆☆", "3 stars", "3점".
 * Returns integer 1..5 (or rounded value clamped to 1..5), or null.
 */
export function parseRating(text, allowBareNumber = false) {
  if (!text) return null;
  const cleaned = String(text).trim();

  // Visual filled stars: "★★★☆☆" or "★★★"
  const filledStars = (cleaned.match(/★|⭐/g) || []).length;
  if (filledStars > 0 && !/\d/.test(cleaned)) {
    return clampRating(filledStars);
  }

  // Explicit fraction: "3/5", "4 / 5"
  const fracMatch = cleaned.match(/(\d(?:\.\d)?)\s*\/\s*5\b/);
  if (fracMatch) {
    return clampRating(parseFloat(fracMatch[1]));
  }

  // Labeled rating: "3 stars", "3★", "★3", "3점", "별 3개", "난이도 4", "difficulty 3"
  const labeledMatch =
    cleaned.match(/(?:difficulty|rating|난이도|별)\s*[:\-]?\s*(\d(?:\.\d)?)/i) ||
    cleaned.match(/(\d(?:\.\d)?)\s*(?:stars?|star|★|⭐|점|개)/i) ||
    cleaned.match(/(?:★|⭐)\s*(\d(?:\.\d)?)/i);
  if (labeledMatch) {
    return clampRating(parseFloat(labeledMatch[1]));
  }

  // Bare number in its own segment, e.g. "| 3"
  if (allowBareNumber) {
    const bareMatch = cleaned.match(/^(\d(?:\.\d)?)$/);
    if (bareMatch) {
      const val = parseFloat(bareMatch[1]);
      if (val >= 1 && val <= 5) {
        return clampRating(val);
      }
    }
  }

  return null;
}

function clampRating(n) {
  if (!Number.isFinite(n)) return null;
  return Math.max(1, Math.min(5, Math.round(n)));
}

function formatNum(n) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

/**
 * Parse a raw task object `{ id, rawTitle, notes, updated, order }`
 * into `{ id, title, minutes, minutesLabel, rating, updated, order }`.
 */
export function parseIdeaTask(task, fallbackOrder = 0) {
  const rawTitle = String(task?.rawTitle ?? task?.title ?? "").trim();
  const notes = String(task?.notes ?? "").trim();

  // Strip [Z2A] prefix
  const withoutPrefix = rawTitle.replace(PREFIX_RE, "").trim();

  // Split by pipe "|" first (primary format); fallback to " — " or " • "
  let parts = withoutPrefix.split("|").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 1) {
    const altParts = withoutPrefix.split(/\s+[—–•]\s+/).map((p) => p.trim()).filter(Boolean);
    if (altParts.length >= 2) {
      parts = altParts;
    }
  }

  let titleParts = [];
  let extraDescParts = [];
  let minutesObj = null;
  let rating = null;

  if (parts.length >= 2) {
    // First part is always the topic title
    titleParts.push(parts[0]);

    for (let i = 1; i < parts.length; i++) {
      const seg = parts[i];
      const maybeMin = !minutesObj ? parseMinutes(seg) : null;
      if (maybeMin) {
        minutesObj = maybeMin;
        continue;
      }
      const maybeRate = rating === null ? parseRating(seg, true) : null;
      if (maybeRate !== null) {
        rating = maybeRate;
        continue;
      }
      // If segment contains both length & rating together (e.g. "8m, 3/5")
      let consumed = false;
      if (!minutesObj) {
        const embeddedMin = parseMinutes(seg);
        if (embeddedMin) {
          minutesObj = embeddedMin;
          consumed = true;
        }
      }
      if (rating === null) {
        const embeddedRate = parseRating(seg, false);
        if (embeddedRate !== null) {
          rating = embeddedRate;
          consumed = true;
        }
      }
      if (!consumed) {
        // If we already parsed minutes or rating, treat trailing pipe text as description
        if (minutesObj || rating !== null) {
          extraDescParts.push(seg);
        } else {
          titleParts.push(seg);
        }
      }
    }
  } else {
    // Single segment without pipes: try extracting trailing metadata in parens or tags
    let working = withoutPrefix;
    const minFound = parseMinutes(working);
    if (minFound) {
      minutesObj = minFound;
    }
    const rateFound = parseRating(working, false);
    if (rateFound !== null) {
      rating = rateFound;
    }
    titleParts.push(working);
  }

  // Fallback: check task notes if length or rating wasn't in the title
  if (notes) {
    if (!minutesObj) {
      minutesObj = parseMinutes(notes);
    }
    if (rating === null) {
      rating = parseRating(notes, false);
    }
  }

  const title = titleParts.join(" — ").trim() || rawTitle || "Untitled idea";
  const description = [notes, ...extraDescParts].filter(Boolean).join("\n\n").trim();

  return {
    id: String(task?.id ?? `idea-${fallbackOrder}`),
    title,
    description,
    minutes: minutesObj ? minutesObj.value : null,
    minutesLabel: minutesObj ? minutesObj.label : null,
    rating,
    updated: task?.updated ? Date.parse(task.updated) || 0 : 0,
    order: typeof task?.order === "number" ? task.order : fallbackOrder,
  };
}

/**
 * Sort parsed ideas.
 * Missing values (null) are ALWAYS placed at the bottom so valid items rank cleanly.
 *
 * Modes:
 *  - "recent"       : newest updated first, then original task order
 *  - "minutes-asc"  : shortest -> longest
 *  - "minutes-desc" : longest -> shortest
 *  - "rating-asc"   : lowest ★ -> highest ★
 *  - "rating-desc"  : highest ★ -> lowest ★
 */
export function sortIdeas(items, mode = "recent") {
  const list = [...items];

  const compareNullable = (aVal, bVal, dir) => {
    const aMissing = aVal === null || aVal === undefined;
    const bMissing = bVal === null || bVal === undefined;
    if (aMissing && bMissing) return 0;
    if (aMissing) return 1;
    if (bMissing) return -1;
    return dir === "asc" ? aVal - bVal : bVal - aVal;
  };

  list.sort((a, b) => {
    if (mode === "minutes-asc") {
      const diff = compareNullable(a.minutes, b.minutes, "asc");
      if (diff !== 0) return diff;
      return compareNullable(a.rating, b.rating, "asc") || a.title.localeCompare(b.title);
    }
    if (mode === "minutes-desc") {
      const diff = compareNullable(a.minutes, b.minutes, "desc");
      if (diff !== 0) return diff;
      return compareNullable(a.rating, b.rating, "desc") || a.title.localeCompare(b.title);
    }
    if (mode === "rating-asc") {
      const diff = compareNullable(a.rating, b.rating, "asc");
      if (diff !== 0) return diff;
      return compareNullable(a.minutes, b.minutes, "asc") || a.title.localeCompare(b.title);
    }
    if (mode === "rating-desc") {
      const diff = compareNullable(a.rating, b.rating, "desc");
      if (diff !== 0) return diff;
      return compareNullable(a.minutes, b.minutes, "desc") || a.title.localeCompare(b.title);
    }

    // "recent": newest updated timestamp first, fallback to task order
    if (b.updated !== a.updated) {
      return b.updated - a.updated;
    }
    return a.order - b.order;
  });

  return list;
}
