import test from "node:test";
import assert from "node:assert/strict";
import { applyResult, buy, castIn, clockText, formGroups, goalProgress, hereWith, migrate, newGame, placeOf, removeItem } from "./state.js";
import { LOCATIONS, PLACES, TALENTS } from "./data.js";
import { outfitOf, portraitOf, spriteOf } from "./art.js";
import { BOXES } from "./boxes.js";
import { OUTFITS } from "./outfits.js";

const never = () => 0.99; // rng that never triggers drift

test("a turn clamps stats, caps swings and advances the clock", () => {
  const s0 = newGame({ name: "Ren", role: "rookie" });
  assert.equal(clockText(s0), "Day 1 | Monday | 9:00 AM");
  const s1 = applyResult(s0, {
    narration: "Calli nods.",
    stats: { energy: 50, stress: -5, funds: -3000 },
    relationships: [{ name: "Mori Calliope", affection: 99, synergy: "4", status: "Curious" }],
    options: ["Say hi", { type: "Flirt", text: "Wink" }],
  }, "I wave.", never);
  assert.equal(s1.stats.energy, 100); // 90 + capped 15, clamped to 100
  assert.equal(s1.stats.stress, 25);
  assert.equal(s1.stats.funds, 57000);
  assert.deepEqual(s1.rel["Mori Calliope"], { affection: 25, synergy: 14, status: "Curious", unlocked: [] });
  assert.deepEqual(s1.options.map((o) => o.text), ["Say hi", "Wink"]);
  assert.equal(s1.log.length, 2);
  assert.equal(clockText(s1), "Day 1 | Monday | 9:30 AM"); // no "minutes" given: half an hour
  assert.equal(s0.log.length, 0); // input not mutated
});

test("time passes as long as the action takes; the day ends at midnight or when you sleep", () => {
  const s0 = newGame({ name: "", role: "manager" });
  assert.equal(applyResult(s0, { narration: "Hi" }, null).minutes, s0.minutes); // the opening turn takes no time
  const chat = applyResult(s0, { narration: ".", minutes: 10 }, "I say hi.", never);
  assert.equal(clockText(chat), "Day 1 | Monday | 9:10 AM");
  assert.equal(chat.slot, 0); // still morning
  assert.equal(applyResult(s0, { narration: ".", minutes: 2 }, "Hi.", never).minutes, 9 * 60 + 5); // at least 5 minutes
  assert.equal(applyResult(s0, { narration: ".", minutes: 999 }, "I sleep in.", never).minutes, 15 * 60); // at most 6 hours
  const lunch = applyResult(s0, { narration: ".", minutes: 180 }, "We talk for hours.", never);
  assert.equal(lunch.slot, 1); // noon: afternoon
  const late = { ...s0, slot: 3, minutes: 23 * 60 + 50, location: "Karaoke Box" };
  const next = applyResult(late, { narration: "Goodnight!", minutes: 20 }, "One more song.", never);
  assert.equal(clockText(next), "Day 2 | Tuesday | 9:00 AM");
  assert.equal(next.location, "Your Apartment"); // you went home
  assert.equal(next.recap.day, 1);
  const early = applyResult(s0, { narration: "You turn in.", minutes: 20, day_ends: true }, "I go home to sleep.", never);
  assert.equal(early.day, 2);
  assert.equal(migrate({ log: [], slot: 2 }).minutes, 17 * 60); // old saves get a time
});

test("the player's gender is kept, and an unknown one falls back to male", () => {
  assert.equal(newGame({ name: "", role: "rookie", gender: "female" }).player.gender, "female");
  assert.equal(newGame({ name: "", role: "rookie", gender: "x" }).player.gender, "male");
});

test("every talent is somewhere doing something, from the first turn", () => {
  const s = newGame({ name: "", role: "indie" });
  assert.equal(Object.keys(s.where).length, TALENTS.length);
  for (const [n, w] of Object.entries(s.where)) {
    assert.ok(PLACES[w.place]?.includes(w.doing), n);
    assert.notEqual(w.place, "Your Apartment", n);
  }
  for (const [p, l] of Object.entries(LOCATIONS)) assert.ok(l.private || l.actions.length >= 3, `${p} has its own actions`);
  assert.ok(migrate({ log: [], slot: 0 }).where["Usada Pekora"]); // old saves gain whereabouts
});

test("the story moves people; drift never takes someone away from the player", () => {
  let s = newGame({ name: "", role: "manager" });
  s = { ...s, where: { ...s.where, "Usada Pekora": { place: "hololive HQ Lobby", doing: "waiting" } } };
  const always = () => 0; // rng that always drifts
  const s1 = applyResult(s, {
    narration: "Kiara bursts in.", location: "the 3d studio",
    world_updates: [{ name: "Takanashi Kiara", place: "3D Studio", doing: "warming up" }, { name: "Nobody Real", place: "Shibuya" }],
  }, "I go to the 3D studio.", always);
  assert.equal(s1.location, "3D Studio");
  assert.deepEqual(s1.where["Takanashi Kiara"], { place: "3D Studio", doing: "warming up" }); // story move kept over drift
  assert.equal(s1.where["Nobody Real"], undefined);
  assert.ok(hereWith(s1).includes("Takanashi Kiara"));
  const s2 = applyResult({ ...s, location: "hololive HQ Lobby" }, { narration: "..." }, "I wait.", always);
  assert.equal(s2.where["Usada Pekora"].place, "hololive HQ Lobby"); // with the player: stays
  assert.equal(placeOf("Somewhere odd"), "Somewhere odd");
});

test("castIn finds talents by name or nickname, in order", () => {
  assert.deepEqual(castIn("Pekora laughs while Calli and Ina'nis watch. Mori shrugs."), ["Usada Pekora", "Mori Calliope", "Ninomae Ina'nis"]);
  assert.deepEqual(castIn("Bae waves at Yukihana Lamy."), ["Hakos Baelz", "Yukihana Lamy"]);
  assert.deepEqual(castIn("A sunny morning."), []);
});

test("every talent has a full sourced profile and official art", () => {
  for (const t of TALENTS) {
    for (const k of ["personality", "speech", "ties"]) assert.ok(t[k]?.length > 10, `${t.name}: ${k}`);
    assert.match(t.source, /^https:\/\/hololive\.wiki\/wiki\//, t.name);
    assert.match(portraitOf(t.name), /^https:\/\/hololive\.hololivepro\.com\//, `${t.name} portrait`);
    assert.match(spriteOf(t.name), /^https:\/\/hololive\.hololivepro\.com\//, `${t.name} sprite`);
  }
  assert.equal(new Set(TALENTS.map((t) => t.name)).size, TALENTS.length);
});

test("milestones unlock once and stay; memory notes are kept per talent", () => {
  let s = newGame({ name: "", role: "manager" });
  s = { ...s, rel: { "Usada Pekora": { affection: 25, synergy: 10, status: "", unlocked: [] } } };
  s = applyResult(s, { narration: ".", relationships: [{ name: "Usada Pekora", affection: 10 }, { name: "Not Real", affection: 5 }],
    memory: [{ name: "Usada Pekora", note: "You promised her a rematch." }, { name: "Not Real", note: "x" }] }, "I play.", never);
  assert.deepEqual(s.rel["Usada Pekora"].unlocked, ["contact"]);
  assert.deepEqual(s.unlocks, ["Usada Pekora: Traded contacts"]);
  assert.equal(s.rel["Not Real"], undefined);
  assert.deepEqual(s.memory, { "Usada Pekora": ["Day 1: You promised her a rematch."] });
  s = applyResult(s, { narration: ".", relationships: [{ name: "Usada Pekora", affection: -15 }] }, "I tease.", never);
  assert.deepEqual(s.rel["Usada Pekora"].unlocked, ["contact"]); // affection fell, the contact stays
});

test("the day's end leaves a recap, and a new day starts clean", () => {
  let s = newGame({ name: "", role: "rookie" });
  s = applyResult({ ...s, slot: 3, minutes: 23 * 60 + 30 }, { narration: ".", minutes: 60, stats: { stress: 10 }, relationships: [{ name: "Usada Pekora", affection: 5 }] }, "I stay up.", never);
  assert.equal(s.recap.day, 1);
  assert.equal(s.recap.stats.stress, 10);
  assert.deepEqual(s.recap.bonds, [{ name: "Usada Pekora", affection: 5, synergy: 0 }]);
  assert.deepEqual(s.recap.met, ["Usada Pekora"]);
  assert.deepEqual(s.met, []);
});

test("scheduled events gather their crew, but never from the player's scene", () => {
  let s = newGame({ name: "", role: "manager" }); // Monday morning; the planning meeting is Monday afternoon
  s = { ...s, where: { ...s.where, "Usada Pekora": { place: s.location, doing: "chatting" } } };
  s = applyResult(s, { narration: ".", minutes: 180 }, "I wait.", () => 0); // into the afternoon
  assert.equal(s.event.title, "Weekly planning meeting");
  assert.equal(s.event.crew.length, 4);
  for (const n of s.event.crew) assert.deepEqual(s.where[n], { place: "Staff Office", doing: "Weekly planning meeting" });
  assert.equal(s.where["Usada Pekora"].place, "hololive HQ Lobby");
});

test("shopping costs funds, not time; gifts go in the bag", () => {
  const s = newGame({ name: "", role: "indie" }); // ¥40,000
  const a = buy(s, "Shibuya", "Bouquet of flowers");
  assert.equal(a.stats.funds, 37000);
  assert.deepEqual(a.inventory, ["Bouquet of flowers"]);
  assert.equal(a.slot, s.slot);
  assert.deepEqual(removeItem(a, "Bouquet of flowers").inventory, []);
  assert.equal(buy({ ...a, stats: { ...a.stats, funds: 1000 } }, "Akihabara", "Studio microphone"), null); // too expensive
  const rich = { ...a, stats: { ...a.stats, funds: 60000 } };
  const b = buy(rich, "Akihabara", "Studio microphone");
  assert.equal(b.stats.reputation, rich.stats.reputation + 5);
  assert.equal(buy(b, "Akihabara", "Studio microphone"), null); // only one
  assert.equal(buy(s, "Shibuya", "Video game"), null); // not sold there
});

test("role goals: progress, a win, and the season's end", () => {
  const s = newGame({ name: "", role: "indie" });
  assert.equal(goalProgress(s).done, false);
  const won = applyResult({ ...s, stats: { ...s.stats, funds: 300000, reputation: 60 } }, { narration: "." }, "I sell.", never);
  assert.deepEqual(won.ending, { won: true, day: 1 });
  const late = applyResult({ ...s, day: 30 }, { narration: ".", day_ends: true }, "I sleep.", never);
  assert.deepEqual(late.ending, { won: false, day: 31 });
  assert.deepEqual(migrate({ log: [], slot: 0, stats: s.stats, rel: {}, player: s.player }).inventory, []); // old saves gain a bag
});

test("talents pair up and form groups, with friends from their sourced ties, never pulling from the player's scene", () => {
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // repeatable
  const s = newGame({ name: "", role: "manager" }, rng);
  assert.ok(s.groups.length > 0);
  const seen = new Set();
  for (const g of s.groups) {
    assert.ok(g.names.length >= 2 && g.names.length <= 4, g.names.join());
    for (const n of g.names) {
      assert.deepEqual(s.where[n], { place: g.place, doing: g.doing }, n); // together, same activity
      assert.ok(!seen.has(n), `${n} is in one group at a time`); seen.add(n);
    }
    assert.notEqual(g.place, "Home (offline)");
  }
  // Pekora and Miko name each other in their ties: in different places with nobody else free, they still end up together.
  const where = Object.fromEntries(Object.keys(s.where).map((n) => [n, { place: "Home (offline)", doing: "resting" }]));
  where["Usada Pekora"] = { place: "Akihabara", doing: "at an arcade" };
  where["Sakura Miko"] = { place: "Shibuya", doing: "shopping" };
  where["Mori Calliope"] = { place: "hololive HQ Lobby", doing: "waiting" };
  const groups = formGroups(where, () => 0, "hololive HQ Lobby");
  assert.ok(groups.some((g) => g.names.includes("Usada Pekora") && g.names.includes("Sakura Miko")));
  assert.deepEqual(where["Sakura Miko"], where["Usada Pekora"]); // one went to the other
  assert.deepEqual(where["Mori Calliope"], { place: "hololive HQ Lobby", doing: "waiting" }); // with the player: untouched
});

test("a group keeps only members still at its place after the story moves someone", () => {
  let s = newGame({ name: "", role: "manager" });
  const names = ["Usada Pekora", "Sakura Miko", "Shirogane Noel"];
  for (const n of names) s.where[n] = { place: "Akihabara", doing: "at an arcade" };
  s = { ...s, groups: [{ place: "Akihabara", doing: "at an arcade", names }] };
  const s1 = applyResult(s, { narration: ".", world_updates: [{ name: "Shirogane Noel", place: "Shibuya" }] }, null);
  assert.deepEqual(s1.groups.find((g) => g.place === "Akihabara").names, ["Usada Pekora", "Sakura Miko"]);
});

test("outfits follow the place and fall back to the default", () => {
  for (const [n, list] of Object.entries(OUTFITS)) for (const o of list) assert.match(o, /^[dschkw]:\d{4}\/\d\d\/.+\.(webp|png|jpe?g)$/, n);
  assert.equal(outfitOf("Usada Pekora", "Staff Office", 3).src, spriteOf("Usada Pekora")); // work: default
  assert.equal(outfitOf("Usada Pekora", "Home (streaming)", 3).src, spriteOf("Usada Pekora"));
  const stage = outfitOf("Usada Pekora", "3D Studio", 3);
  assert.equal(stage.kind, "a stage outfit");
  assert.ok(OUTFITS["Usada Pekora"].includes("s:" + stage.src.split("/uploads/")[1]));
  assert.equal(outfitOf("Usada Pekora", "3D Studio", 3).src, stage.src); // same pick all day
  assert.equal(outfitOf("Usada Pekora", "Home (offline)", 3).kind, "loungewear");
  assert.equal(outfitOf("Kaela Kovalskia", "Home (offline)", 3).src, spriteOf("Kaela Kovalskia")); // no homewear or casual: default
  assert.equal(outfitOf("Tokino Sora", "Shibuya", 3).src, spriteOf("Tokino Sora")); // no alternatives
});

test("every sprite image has a measured crop box", () => {
  for (const t of TALENTS) assert.match(outfitOf(t.name, "Staff Office").crop || "", /^inset\(/, t.name);
  for (const [n, list] of Object.entries(OUTFITS)) for (const o of list) assert.ok(BOXES[o.slice(2)], `${n} ${o}`);
});

test("the Game Master is told the time, what's left of the day, and when a new day begins", async () => {
  const { buildSystemPrompt } = await import("./engine.js");
  const s = newGame({ name: "", role: "manager" });
  const p = buildSystemPrompt(s, "Hi");
  assert.match(p, /it is 9:00 AM \(Morning\); the day ends at midnight, 900 minutes from now/);
  assert.doesNotMatch(p, /A NEW DAY/);
  const next = applyResult({ ...s, minutes: 23 * 60 + 50 }, { narration: "Goodnight." }, "I head home.", never);
  assert.match(buildSystemPrompt(next, "I wake up."), /A NEW DAY/);
});
