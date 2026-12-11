// Where each timed block sits inside one day column of the week grid. Pure
// functions, so the rules can be unit-tested (grid-lanes.test.js).
//
// Overlapping blocks are put in lanes. On desktop the lanes sit side by side,
// and a block widens into lanes to its right that are free for its own time
// span. Phone columns are only ~45px wide, too narrow to split, so there the
// lanes overlap: each later lane is shifted right by a fixed step, keeps the
// rest of the width and is drawn on top. See DESIGN.md (Schedule).

// Mine = my class, my own event or my exam; friends' classes and events aren't.
export const isMine = (it) => (it.kind === "class" ? !!it.mine : it.kind === "event" ? !it.from : true);

// Roughly the height of a phone block's title: two lines plus padding,
// about 25px, is 40 minutes at the phone grid's 38px an hour.
export const TITLE_MINS = 40;

/**
 * items: [{ start, end, ... }] in minutes. Returns copies with
 *   lane  — 0-based lane within its overlap group,
 *   lanes — lanes in that group,
 *   span  — lanes this block can fill (its own plus free ones to its right),
 *   titleCovered — a block in a higher lane starts within TITLE_MINS of this
 *                  one, so on phones it lies over this block's title.
 * Earlier blocks get lower lanes. At the same start a friend's block goes
 * first, so mine lands in the higher lane and, on phones, on top.
 */
export function layoutLanes(items) {
  const sorted = [...items].sort(
    (a, b) => a.start - b.start || isMine(a) - isMine(b) || b.end - a.end,
  );
  const out = [];
  let group = [];
  let groupEnd = -1;
  const flush = () => {
    const laneEnds = [];
    const placed = group.map((it) => {
      let lane = laneEnds.findIndex((end) => end <= it.start);
      if (lane === -1) { lane = laneEnds.length; laneEnds.push(it.end); } else laneEnds[lane] = it.end;
      return { ...it, lane };
    });
    const lanes = laneEnds.length;
    placed.forEach((it) => {
      let span = 1;
      for (let l = it.lane + 1; l < lanes; l += 1) {
        if (placed.some((o) => o.lane === l && o.start < it.end && o.end > it.start)) break;
        span += 1;
      }
      const titleCovered = placed.some(
        (o) => o.lane > it.lane && o.start < it.end && o.end > it.start && o.start - it.start < TITLE_MINS,
      );
      out.push({ ...it, lanes, span, titleCovered });
    });
    group = [];
  };
  sorted.forEach((it) => {
    if (group.length && it.start >= groupEnd) flush();
    group.push(it);
    groupEnd = Math.max(groupEnd, it.end);
  });
  if (group.length) flush();
  return out;
}

// Phone: how far right each later lane is shifted, in % of the column.
export const cascadeStep = (lanes) => (lanes <= 2 ? 38 : 28);

/**
 * Horizontal box for a laid-out block, in % of the day column:
 * { left, width, cascade, z }. z only orders blocks within one column.
 */
export function blockBox({ lane, lanes, span }, compact) {
  if (compact && lanes > 1) {
    const left = lane * cascadeStep(lanes);
    return { left, width: 100 - left, cascade: true, z: 1 + lane };
  }
  const w = 100 / lanes;
  return { left: lane * w, width: span * w, cascade: false, z: null };
}

// On phones, a block whose title a later lane lies over only shows a strip on
// the left, so it gets its title's first word: whole words, never "MA/TH/24/0".
export function blockTitle(title, { lanes, titleCovered }, compact) {
  if (!(compact && lanes > 1 && titleCovered)) return title;
  return title.split(/[\s·]+/).find(Boolean) || title;
}
