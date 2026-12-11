// Run with `npm test` (Node's built-in runner, no extra packages).
import { test } from "node:test";
import assert from "node:assert/strict";
import { blockBox, blockTitle, isMine, layoutLanes } from "./grid-lanes.js";

const m = (hhmm) => { const [h, mi] = hhmm.split(":").map(Number); return h * 60 + mi; };
const block = (key, from, to, extra = {}) => ({ key, kind: "class", mine: true, start: m(from), end: m(to), ...extra });
const byKey = (items) => Object.fromEntries(layoutLanes(items).map((it) => [it.key, it]));

test("a block that overlaps nothing fills the column", () => {
  const { a } = byKey([block("a", "09:00", "10:30")]);
  assert.equal(a.lane, 0);
  assert.equal(a.lanes, 1);
  assert.equal(a.span, 1);
  assert.deepEqual(blockBox(a, true), { left: 0, width: 100, cascade: false, z: null });
  assert.deepEqual(blockBox(a, false), { left: 0, width: 100, cascade: false, z: null });
});

test("blocks that only touch don't share lanes", () => {
  const { a, b } = byKey([block("a", "09:00", "10:00"), block("b", "10:00", "11:00")]);
  assert.equal(a.lanes, 1);
  assert.equal(b.lanes, 1);
});

test("a block widens into lanes that are free for its own time", () => {
  // a runs all morning; b and c overlap it early on, d only overlaps a.
  const r = byKey([
    block("a", "09:00", "12:00"),
    block("b", "09:30", "10:30"),
    block("c", "10:00", "11:00"),
    block("d", "11:00", "12:00"),
  ]);
  assert.deepEqual([r.a.lane, r.b.lane, r.c.lane, r.d.lane], [0, 1, 2, 1]);
  assert.equal(r.a.lanes, 3);
  assert.equal(r.d.span, 2, "lane 2 is free from 11:00, so d takes it");
  assert.equal(r.b.span, 1, "c is in lane 2 while b runs");
  const desk = blockBox(r.d, false);
  assert.ok(Math.abs(desk.left - 100 / 3) < 1e-9);
  assert.ok(Math.abs(desk.width - 200 / 3) < 1e-9);
});

test("on phones overlapping blocks cascade, later lanes on top", () => {
  const r = byKey([block("a", "14:30", "15:30"), block("b", "15:00", "16:30")]);
  assert.deepEqual(blockBox(r.a, true), { left: 0, width: 100, cascade: true, z: 1 });
  assert.deepEqual(blockBox(r.b, true), { left: 38, width: 62, cascade: true, z: 2 });
  // Desktop keeps them side by side.
  assert.deepEqual(blockBox(r.b, false), { left: 50, width: 50, cascade: false, z: null });
});

test("at the same start my block goes on top of a friend's", () => {
  const friend = block("econ", "11:00", "12:00", { mine: false });
  const mine = block("math", "11:00", "12:30");
  for (const order of [[friend, mine], [mine, friend]]) {
    const r = byKey(order);
    assert.equal(r.econ.lane, 0);
    assert.equal(r.math.lane, 1);
  }
});

test("only a block whose title is overlapped is shortened, to whole words", () => {
  const r = byKey([
    block("chem", "10:00", "11:30", { mine: false }), // math starts 60 min later
    block("math", "11:00", "12:30"),
    block("busy", "14:30", "15:30", { kind: "event", from: "priya" }), // bio 30 min later
    block("bio", "15:00", "16:30", { mine: false }),
    block("econ", "17:00", "18:00", { mine: false }), // same start as psyc
    block("psyc", "17:00", "18:00"),
  ]);
  assert.equal(r.chem.titleCovered, false);
  assert.equal(r.busy.titleCovered, true, "30 min is less than a two-line title");
  assert.equal(r.econ.titleCovered, true);
  assert.equal(r.psyc.titleCovered, false, "the top block is never covered");
  assert.equal(blockTitle("CHEM 150", r.chem, true), "CHEM 150");
  assert.equal(blockTitle("ECON 120", r.econ, true), "ECON");
  assert.equal(blockTitle("priya is busy", r.busy, true), "priya");
  assert.equal(blockTitle("Invite · Problem set", { ...r.econ }, true), "Invite");
  assert.equal(blockTitle("ECON 120", r.econ, false), "ECON 120", "desktop keeps the full title");
});

test("isMine knows classes, events and exams", () => {
  assert.equal(isMine({ kind: "class", mine: true }), true);
  assert.equal(isMine({ kind: "class", mine: false }), false);
  assert.equal(isMine({ kind: "event", from: null }), true);
  assert.equal(isMine({ kind: "event", from: "priya" }), false);
  assert.equal(isMine({ kind: "exam" }), true);
});
