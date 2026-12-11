// Run with `npm test` (Node's built-in runner, no extra packages).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_FILTER, filterLabel, forgetFilters, fromPicked, loadFilter, normaliseFilter, saveFilter, showsFriend, toggleFriend,
} from "./friend-filter.js";

const FRIENDS = ["ana", "priya", "sam"];

test("all friends is the default", () => {
  assert.deepEqual(normaliseFilter(undefined), DEFAULT_FILTER);
  assert.deepEqual(normaliseFilter({ mode: "nonsense" }), DEFAULT_FILTER);
  assert.ok(FRIENDS.every((u) => showsFriend(DEFAULT_FILTER, u)));
});

test("just me shows no friend; chosen shows only the picked", () => {
  assert.equal(showsFriend({ mode: "me", picked: [] }, "ana"), false);
  const some = { mode: "some", picked: ["sam"] };
  assert.equal(showsFriend(some, "sam"), true);
  assert.equal(showsFriend(some, "ana"), false);
});

test("a chosen list with nobody in it means just me", () => {
  assert.deepEqual(normaliseFilter({ mode: "some", picked: [] }), { mode: "me", picked: [] });
  assert.deepEqual(fromPicked([], FRIENDS), { mode: "me", picked: [] });
});

test("picking every friend means all friends", () => {
  assert.deepEqual(fromPicked(["sam", "ana", "priya"], FRIENDS), { mode: "all", picked: [] });
});

test("picks of people who aren't friends any more are dropped", () => {
  assert.deepEqual(fromPicked(["sam", "gone"], FRIENDS), { mode: "some", picked: ["sam"] });
});

test("tapping a chip hides or shows just that friend", () => {
  const fromAll = toggleFriend(DEFAULT_FILTER, "ana", FRIENDS);
  assert.deepEqual(fromAll, { mode: "some", picked: ["priya", "sam"] });
  const fromMe = toggleFriend({ mode: "me", picked: [] }, "sam", FRIENDS);
  assert.deepEqual(fromMe, { mode: "some", picked: ["sam"] });
  assert.deepEqual(toggleFriend(fromMe, "sam", FRIENDS), { mode: "me", picked: [] });
  assert.deepEqual(toggleFriend(fromAll, "ana", FRIENDS), { mode: "all", picked: [] });
});

test("labels read naturally", () => {
  assert.equal(filterLabel({ mode: "me", picked: [] }, FRIENDS), "Just me");
  assert.equal(filterLabel(DEFAULT_FILTER, FRIENDS), "All friends");
  assert.equal(filterLabel({ mode: "some", picked: ["sam"] }, FRIENDS), "sam");
  assert.equal(filterLabel({ mode: "some", picked: ["sam", "ana"] }, FRIENDS), "ana and sam");
  assert.equal(filterLabel({ mode: "some", picked: FRIENDS }, [...FRIENDS, "zoe"]), "3 friends");
});

test("the choice is remembered per account", () => {
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  saveFilter(7, { mode: "some", picked: ["sam"] }, storage);
  assert.deepEqual(loadFilter(7, storage), { mode: "some", picked: ["sam"] });
  assert.deepEqual(loadFilter(8, storage), DEFAULT_FILTER);
  box.set("timetify.schedule.showing.9", "{not json");
  assert.deepEqual(loadFilter(9, storage), DEFAULT_FILTER);
});

test("log-out forgets every saved choice and nothing else", () => {
  const box = new Map([["timetify.schedule.showing.7", "{}"], ["timetify.schedule.showing.8", "{}"], ["user", "x"]]);
  const storage = {
    get length() { return box.size; },
    key: (i) => [...box.keys()][i] ?? null,
    removeItem: (k) => box.delete(k),
  };
  forgetFilters(storage);
  assert.deepEqual([...box.keys()], ["user"]);
});
