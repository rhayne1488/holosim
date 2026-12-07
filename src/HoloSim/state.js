// HoloSim game state. Pure (no browser APIs) so it's tested in node.
import { ACHIEVEMENTS, BIRTHDAYS, DEBUTS, DIFFICULTIES, ENDINGS, GENDERS, HAPPENING_CHANCE, HAPPENINGS, LOVER, MILESTONES, PAY, PLACES, REQUESTS, ROLES, SCHEDULE,
  SHOP, TALENTS, TENDENCIES, TIERS } from "./data.js";

export const SLOTS = ["Morning", "Afternoon", "Evening", "Late Night"];
export const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MAX_SWING = 15; // per stat per turn, so one reply can't jump a relationship from 10 to 90
const REST_SWING = 30; // most energy the story can add in one turn (a meal, an energy drink)
const REST_RATE = 0.4; // energy back per minute of rest: an hour's rest gives 24
const REST_MIN = 60; // resting takes at least an hour
const REST_WORDS = /\b(rest(ing)?|recharge|nap|doze|lie down|take a (quiet )?break)\b/i;
const TIRED = 20; // energy below this: you're exhausted and gains with talents are halved
const STRESSED = 70; // stress at or above this: synergy gains halved and less pay
const EVENING = 18 * 60; // the earliest the story may end the day by sending you to bed
const DRIFT = 0.35; // share of talents not with the player who move on each new time block
const MEMORY = 8; // notes kept per talent
const START = "hololive HQ Lobby";

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(v)));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const swing = (v) => Math.max(-MAX_SWING, Math.min(MAX_SWING, num(v)));
const pick = (list, rng) => list[Math.floor(rng() * list.length)];
const PLACE_NAMES = Object.keys(PLACES);
const HANGOUTS = PLACE_NAMES.filter((p) => PLACES[p].length); // talents don't wander into the player's apartment
const OUTDOORS = ["Akihabara", "Shibuya", "Kanda Shrine", "Odaiba Beach"]; // empty on a rainy day
const ROMANCE_ENDING = 95; // a lover's affection for the "Inseparable" ending
const BURNOUTS = 3; // burnouts for the "Running on empty" ending

// The clock runs in minutes since midnight. Each action takes as long as the story says it does; the time
// block (Morning…Late Night) follows from the hour, and the day ends at midnight or when the player sleeps.
const SLOT_START = [9 * 60, 12 * 60, 17 * 60, 22 * 60]; // when a block starts (Morning: the day's start)
const MIDNIGHT = 24 * 60;
const STEP = { min: 5, max: 6 * 60, fallback: 30 }; // minutes one turn can take
export const slotOf = (m) => (m >= 22 * 60 ? 3 : m >= 17 * 60 ? 2 : m >= 12 * 60 ? 1 : 0);
export const timeText = (m) => `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, "0")} ${m >= 12 * 60 ? "PM" : "AM"}`;
export const minutesLeft = (s) => MIDNIGHT - s.minutes;
export const clockText = (s) => `Day ${s.day} | ${WEEK[(s.day - 1) % 7]} | ${timeText(s.minutes ?? SLOT_START[s.slot])}`;
export const eventAt = (day, slot) => SCHEDULE.find((e) => e.weekday === (day - 1) % 7 && e.slot === slot) || null;

// The game's place for a free-text location ("the 3D studio" -> "3D Studio"), or `fallback` (the text itself by default).
// "my place", "your apartment" and the like are the player's apartment; for the player, plain "home" is too.
const APARTMENT = /apartment|\b(my|your|the player'?s) (place|home|room)\b/i;
export function placeOf(text, fallback = String(text), player = false) {
  const t = String(text).toLowerCase();
  if (APARTMENT.test(t) || (player && /\bhome\b/.test(t) && !/stream|offline/.test(t))) return "Your Apartment";
  const alias = [[/shrine/, "Kanda Shrine"], [/beach|seaside|odaiba/, "Odaiba Beach"], [/convention|expo|big sight/, "Convention Hall"]].find(([re]) => re.test(t));
  if (alias && !PLACE_NAMES.some((p) => p.toLowerCase() === t)) return alias[1];
  return PLACE_NAMES.find((p) => p.toLowerCase() === t) || PLACE_NAMES.find((p) => t.includes(p.toLowerCase().replace(/ \(.*\)/, ""))) || fallback;
}

export const difficultyOf = (s) => DIFFICULTIES.find((d) => d.id === s.difficulty) || DIFFICULTIES[1];
export const seasonDays = (s) => difficultyOf(s).days;

// The calendar: Day 1 is a Monday in 2027 (the game's weeks start on Monday), picked per game.
const DAY_MS = 864e5;
const FIRST_MONDAY = Date.UTC(2027, 0, 4);
const DEFAULT_START = Date.UTC(2027, 3, 5); // for saves from before the calendar
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dateOf = (s, day = s.day) => new Date((s.start ?? DEFAULT_START) + (day - 1) * DAY_MS);
export const dateText = (s, day = s.day) => { const d = dateOf(s, day); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };
const sameDay = (d, [m, day]) => {
  const leap = new Date(Date.UTC(d.getUTCFullYear(), 1, 29)).getUTCMonth() === 1;
  return d.getUTCMonth() + 1 === m && (d.getUTCDate() === day || (!leap && m === 2 && day === 29 && d.getUTCDate() === 28)); // Feb 29 birthdays on Feb 28
};
// Whose birthday it is, and whose debut anniversary (with how many years), on a day of this game.
export const birthdaysOn = (s, day = s.day) => Object.keys(BIRTHDAYS).filter((n) => sameDay(dateOf(s, day), BIRTHDAYS[n]));
export const anniversariesOn = (s, day = s.day) => Object.entries(DEBUTS)
  .filter(([, [y, m, d]]) => sameDay(dateOf(s, day), [m, d]) && dateOf(s, day).getUTCFullYear() > y)
  .map(([name, [y]]) => ({ name, years: dateOf(s, day).getUTCFullYear() - y }));

// How close you are with a talent: lovers once she said yes, otherwise by affection.
export const tierOf = (r) => (r?.lover ? LOVER : TIERS.findLast((t) => (r?.affection ?? 0) >= t.at));
export const tendencyOf = (r) => TENDENCIES.find((t) => t.id === r?.tendency) || null;

// Somewhere to be at this time of day: late at night nearly everyone is home.
function roam(slot, rng, indoors = false) {
  const place = slot === 3 && rng() < 0.85 ? pick(["Home (streaming)", "Home (offline)"], rng) : pick(indoors ? HANGOUTS.filter((p) => !OUTDOORS.includes(p)) : HANGOUTS, rng);
  return { place, doing: pick(PLACES[place], rng) };
}

export const seedWhere = (slot = 0, rng = Math.random, indoors = false) => Object.fromEntries(TALENTS.map((t) => [t.name, roam(slot, rng, indoors)]));

// Talents spend time together: a few pairs and small groups each time block, built around friends named in
// a talent's sourced ties (or whoever shares her place). Mutates `where` (members join the leader) and returns
// the groups. Groups already in the player's scene, anyone in it, and `fixed` (moved by the story) are left alone.
const GROUPS = 8; // groups formed per time block
let FRIENDS; // built on first use: castIn's name patterns are defined further down
const friendsOf = (n) => (FRIENDS ||= Object.fromEntries(TALENTS.map((t) => [t.name, castIn(t.ties).filter((x) => x !== t.name)])))[n] || [];
export function formGroups(where, rng, playerAt = null, keep = [], fixed = new Set()) {
  const groups = keep.filter((g) => g.place === playerAt && g.names.every((n) => where[n]?.place === g.place));
  const taken = new Set([...fixed, ...groups.flatMap((g) => g.names), ...Object.keys(where).filter((n) => where[n].place === playerAt)]);
  const free = (n) => where[n] && !taken.has(n) && where[n].place !== "Home (offline)";
  for (let i = 0; i < GROUPS; i++) {
    const leaders = Object.keys(where).filter(free);
    if (!leaders.length) break;
    const lead = pick(leaders, rng);
    const { place, doing } = where[lead];
    const friends = friendsOf(lead).filter(free);
    const nearby = Object.keys(where).filter((n) => n !== lead && free(n) && where[n].place === place);
    const pool = friends.length ? friends : nearby;
    const size = 1 + Math.floor(rng() * Math.min(3, pool.length)); // 1-3 others
    const names = [lead];
    while (names.length <= size && pool.length) names.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    if (names.length < 2) { taken.add(lead); continue; }
    for (const n of names) { where[n] = { place, doing }; taken.add(n); }
    groups.push({ place, doing, names });
  }
  return groups;
}

const snapshot = (s) => ({ stats: { ...s.stats }, rel: Object.fromEntries(Object.entries(s.rel || {}).map(([n, r]) => [n, { affection: r.affection, synergy: r.synergy }])) });

// Fields added after v2; filled in for old saves.
const EXTRA = () => ({ inventory: [], owned: [], memory: {}, met: [], unlocks: [], recap: null, ending: null, event: null, groups: [], requests: [], today: freshDay(),
  difficulty: "normal", start: DEFAULT_START, happening: null, endings: [], achievements: [], dates: [], burnouts: 0, eventsTotal: 0, ngPlus: 0 });
const freshDay = () => ({ synergy: 0, requests: 0, events: [], closer: [] }); // the day's work, paid at its end

// A few small jobs talents need a hand with today.
function postRequests(rng) {
  const names = TALENTS.map((t) => t.name), texts = [...REQUESTS], out = [];
  for (let i = 0; i < 3; i++) out.push({ name: names.splice(Math.floor(rng() * names.length), 1)[0], text: texts.splice(Math.floor(rng() * texts.length), 1)[0], done: false });
  return out;
}

// A new morning: maybe something different about today, then everyone sets out and talents post their requests.
// The first day of a game is a plain one.
function startDay(s, rng, first = false) {
  const h = !first && rng() < HAPPENING_CHANCE ? pick(HAPPENINGS, rng) : null;
  s.happening = h && { id: h.id, title: h.title, note: h.note, indoors: !!h.indoors, place: h.place || null };
  s.where = seedWhere(0, rng, !!h?.indoors);
  if (h?.place) for (const n of Object.keys(s.where)) if (rng() < 0.12) s.where[n] = { place: h.place, doing: pick(PLACES[h.place], rng) };
  s.requests = postRequests(rng);
  if (h?.collab) {
    const n = pick(TALENTS, rng).name;
    s.requests = [...s.requests.filter((q) => q.name !== n), { name: n, text: "asked you to join her collab stream today", done: false, worth: 2 }];
  }
  for (const [k, v] of Object.entries(h?.stats || {})) s.stats[k] = k === "funds" ? s.stats.funds + v : clamp(s.stats[k] + v);
}

const award = (s, id) => {
  if (s.achievements.includes(id)) return;
  s.achievements = [...s.achievements, id];
  s.unlocks.push(`Achievement: ${ACHIEVEMENTS.find((a) => a.id === id).label}`);
};

// Pay for the day just ended.
export function payFor(s) {
  const t = s.today || freshDay();
  const base = PAY.base[s.player.role] ?? PAY.base.rookie;
  const work = t.synergy * PAY.synergy + t.requests * PAY.request + t.events.length * PAY.event;
  const stressed = s.stats.stress >= STRESSED;
  const rate = difficultyOf(s).pay * (stressed ? PAY.stressed : 1);
  return { base, work, stressed, rate, total: Math.round((base + work) * rate) };
}

// Her way of loving you, picked when you get together. Other close bonds make jealousy likelier.
function pickTendency(s, name, rng) {
  const rivals = Object.entries(s.rel).filter(([n, r]) => n !== name && r.affection >= 60).length;
  const weights = TENDENCIES.map((t) => (t.jealous >= 4 ? 1 + rivals * 2 : 2));
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  return TENDENCIES.find((_, i) => (roll -= weights[i]) < 0)?.id || TENDENCIES[0].id;
}

export function newGame({ name, role, gender, difficulty = "normal" }, rng = Math.random) {
  const r = ROLES.find((x) => x.id === role) || ROLES[0];
  const s = {
    v: 3,
    player: { name: name.trim() || "You", role: r.id, gender: GENDERS.some((g) => g.id === gender) ? gender : GENDERS[0].id },
    day: 1,
    slot: 0,
    minutes: SLOT_START[0],
    location: START,
    stats: { ...r.stats },
    rel: {},
    ticker: [],
    options: [],
    log: [],
    ...EXTRA(),
    difficulty: DIFFICULTIES.some((d) => d.id === difficulty) ? difficulty : "normal",
    start: FIRST_MONDAY + Math.floor(rng() * 52) * 7 * DAY_MS,
  };
  startDay(s, rng, true);
  s.groups = formGroups(s.where, rng);
  return { ...s, dayStart: snapshot(s) };
}

// A fresh season with the same player and difficulty, keeping one bond (and her memories) and your achievements.
export function newGamePlus(prev, keep, rng = Math.random) {
  const s = newGame({ ...prev.player, difficulty: prev.difficulty }, rng);
  if (prev.rel[keep]) {
    s.rel = { [keep]: { ...prev.rel[keep], status: "Together again" } };
    s.memory = { [keep]: prev.memory?.[keep] || [] };
    s.dates = (prev.dates || []).filter((d) => d.name === keep);
  }
  s.achievements = [...(prev.achievements || [])];
  s.ngPlus = (prev.ngPlus || 0) + 1;
  award(s, "ngplus");
  return { ...s, dayStart: snapshot(s) };
}

// v1 saves had a picked roster and no whereabouts; v2 saves lack memory, bag, recap and goals.
export function migrate(s) {
  if (!s) return s;
  const out = { ...EXTRA(), ...s, where: s.where || seedWhere(s.slot), minutes: s.minutes ?? SLOT_START[s.slot || 0] };
  // Saves from before several endings had one { won } ending.
  if (s.ending && !s.ending.id) { out.endings = [s.ending.won ? "goal" : "season"]; out.ending = { ...s.ending, id: out.endings[0] }; }
  return { ...out, v: 3, dayStart: out.dayStart || snapshot(out) };
}

export const hereWith = (s) => TALENTS.filter((t) => s.where[t.name]?.place === s.location).map((t) => t.name);
export const unlocked = (s, name, id) => (s.rel[name]?.unlocked || []).includes(id);

// The role's goal, each part with how far along it is.
export function goalProgress(s) {
  const role = ROLES.find((r) => r.id === s.player.role) || ROLES[0];
  const syn = Object.values(s.rel).map((r) => r.synergy);
  const value = { reputation: s.stats.reputation, funds: s.stats.funds, synergy: Math.max(0, ...syn), synergy3: syn.filter((v) => v >= 50).length };
  const parts = role.goal.map(([key, label, target]) => ({ label, value: value[key], target, done: value[key] >= target }));
  return { parts, done: parts.every((p) => p.done) };
}

// Buying happens in code, not in the story: it costs no time. Returns null if you can't.
export function buy(s, place, itemName) {
  const item = (SHOP[place] || []).find((i) => i.name === itemName);
  if (!item || s.stats.funds < item.price || (item.once && s.owned.includes(item.name))) return null;
  const stats = { ...s.stats, funds: s.stats.funds - item.price };
  for (const [k, v] of Object.entries(item.use || {})) stats[k] = clamp(stats[k] + v);
  return {
    ...s,
    stats,
    inventory: item.gift ? [...s.inventory, item.name] : s.inventory,
    owned: item.once ? [...s.owned, item.name] : s.owned,
  };
}

export function removeItem(s, itemName) {
  const i = s.inventory.indexOf(itemName);
  return i < 0 ? s : { ...s, inventory: s.inventory.filter((_, j) => j !== i) };
}

// Applies one Game Master reply. Stats and relationships come as deltas; the code clamps them.
export function applyResult(state, r, action, rng = Math.random) {
  const s = { ...migrate(state), log: [...state.log] };
  s.stats = { ...s.stats }; s.rel = { ...s.rel }; s.where = { ...s.where }; s.memory = { ...s.memory };
  s.met = [...s.met]; s.unlocks = [...s.unlocks]; s.dates = [...s.dates];
  s.today = { ...freshDay(), ...s.today }; s.today.events = [...s.today.events]; s.today.closer = [...s.today.closer];
  s.requests = s.requests.map((q) => ({ ...q }));
  r = r && typeof r === "object" && !Array.isArray(r) ? r : { narration: String(r ?? "") };
  const list = (v) => (Array.isArray(v) ? v : []);
  // A talent's exact name, or the one a nickname or part of a name points to ("Pekora", "Calli").
  const nameOf = (v) => (typeof v === "string" && s.where[v] ? v : castIn(String(v ?? ""))[0] || null);
  if (action) s.log.push({ role: "user", text: action });
  if (r.location) s.location = placeOf(r.location, s.location, true);
  s.log.push({ role: "gm", text: String(r.narration || "").trim() || "(The Game Master said nothing.)", at: clockText(state), day: state.day, place: s.location });

  const d = r.stats && typeof r.stats === "object" ? r.stats : {};
  // Resting gives energy back by how long you rest (below), so the story's own +energy isn't added on top.
  const resting = !!action && (r.resting === true || REST_WORDS.test(action));
  s.stats.energy = clamp(s.stats.energy + Math.max(-MAX_SWING, Math.min(resting ? 0 : REST_SWING, num(d.energy))));
  for (const k of ["stress", "reputation"]) s.stats[k] = clamp(s.stats[k] + swing(d[k]));
  s.stats.funds = Math.round(s.stats.funds + num(d.funds));

  // Exhausted, you make less of an impression; stressed, your work suffers.
  const tired = s.stats.energy < TIRED, stressed = s.stats.stress >= STRESSED;
  const gain = (v, halve) => { const g = swing(v); return g > 0 && halve ? Math.ceil(g / 2) : g; };
  const birthdays = birthdaysOn(state);
  for (const x of list(r.relationships)) {
    const name = nameOf(x?.name);
    if (!name) continue; // only real talents
    const cur = s.rel[name] || { affection: 10, synergy: 10, status: "Just met", unlocked: [] };
    const next = {
      ...cur,
      affection: clamp(cur.affection + gain(x.affection, tired) * (birthdays.includes(name) && num(x.affection) > 0 ? 1.5 : 1)), // birthdays mean more
      synergy: clamp(cur.synergy + gain(x.synergy, tired || stressed)),
      status: String(x.status || cur.status).slice(0, 80),
      unlocked: [...(cur.unlocked || [])],
    };
    for (const m of MILESTONES) {
      if (next.affection >= m.at && !next.unlocked.includes(m.id)) { next.unlocked.push(m.id); s.unlocks.push(`${name}: ${m.label}`); }
    }
    s.today.synergy += Math.max(0, next.synergy - cur.synergy);
    if (next.affection > cur.affection && !s.today.closer.includes(name)) s.today.closer.push(name);
    s.rel[name] = breakUp(next, name, s.unlocks);
    if (!s.met.includes(name)) s.met.push(name);
    if (birthdays.includes(name)) award(s, "birthday");
  }

  // A date: kept for the gallery (once per talent a day), only with someone open to dating you.
  const dateWith = nameOf(r.date_with);
  if (dateWith && action && (unlocked(s, dateWith, "date") || s.rel[dateWith]?.lover) && !s.dates.some((x) => x.day === state.day && x.name === dateWith)) {
    const note = list(r.memory).find((m) => nameOf(m?.name) === dateWith)?.note || String(r.narration || "").split(/(?<=[.!?])\s/)[0];
    s.dates.push({ day: state.day, date: dateText(state), name: dateWith, place: s.location, note: String(note).slice(0, 200) });
  }

  // She said yes: you're together. Only someone you're already very close to can.
  for (const v of list(r.lovers)) {
    const name = nameOf(v), cur = s.rel[name];
    if (!cur || cur.lover || cur.affection < LOVER.at) continue;
    const tendency = pickTendency(s, name, rng);
    s.rel[name] = { ...cur, lover: true, tendency };
    s.unlocks.push(`${name}: ${LOVER.label} (${tendencyOf({ tendency }).label})`);
  }

  // Requests you helped with today.
  for (const v of list(r.requests_done)) {
    const q = s.requests.find((x) => !x.done && x.name === nameOf(v));
    if (q) { q.done = true; s.today.requests += q.worth || 1; }
  }

  // Short notes on what happened with each talent, so later turns remember it past the recent log.
  for (const m of list(r.memory)) {
    const name = nameOf(m?.name);
    if (!name || !m.note) continue;
    s.memory[name] = [...(s.memory[name] || []), `Day ${state.day}: ${String(m.note).slice(0, 200)}`].slice(-MEMORY);
  }

  // The story moves people first; then, on a new time block, some of those not with the player move on.
  const moved = new Set();
  for (const u of list(r.world_updates)) {
    const name = nameOf(u?.name);
    if (!name) continue;
    s.where[name] = { place: u.place ? placeOf(u.place, s.where[name].place) : s.where[name].place, doing: String(u.doing || s.where[name].doing).slice(0, 80) };
    moved.add(name);
  }
  // Whoever comes along with the player (an accepted invitation home, a walk to the café) ends up where the player is.
  for (const v of list(r.with_player)) {
    const name = nameOf(v);
    if (!name) continue;
    s.where[name] = { place: s.location, doing: s.where[name].place === s.location ? s.where[name].doing : "With you" };
    moved.add(name);
  }
  // An agency event you showed up to counts as work.
  if (action && s.event && s.location === s.event.place && !s.today.events.includes(s.event.title)) { s.today.events.push(s.event.title); s.eventsTotal += 1; }

  if (Array.isArray(r.world_ticker)) s.ticker = r.world_ticker.map(String).slice(0, 3);
  s.options = list(r.options)
    .map((o) => (typeof o === "string" ? { type: "", text: o } : { type: String(o?.type || ""), text: String(o?.text || "") }))
    .filter((o) => o.text).slice(0, 4);

  // Time passes as long as the action took; the world only reshuffles when a new time block (or day) begins.
  const spent = Math.min(STEP.max, Math.max(resting ? REST_MIN : STEP.min, Math.round(num(r.minutes)) || STEP.fallback));
  const end = s.minutes + spent;
  if (action) {
    // Being up and about wears you down; staying up late or running on empty piles on stress.
    s.stats.energy = clamp(resting ? s.stats.energy + spent * REST_RATE : s.stats.energy - spent / difficultyOf(s).drain);
    if (resting) s.stats.stress = clamp(s.stats.stress - spent / 12); // an hour's rest: -5 stress
    const late = Math.max(0, Math.min(end, MIDNIGHT) - Math.max(s.minutes, 22 * 60));
    s.stats.stress = clamp(s.stats.stress + late / 30 + (s.stats.energy < TIRED ? 3 : 0));
  }
  const passedOut = action && s.stats.energy <= 0;
  const burnout = action && s.stats.stress >= 100;
  // The story can send you to bed only in the evening; before that a "day_ends" is ignored.
  const dayOver = action && (end >= MIDNIGHT || (r.day_ends === true && end >= EVENING) || passedOut || burnout);
  const newBlock = action && (dayOver || slotOf(end) !== s.slot);
  if (action) s.minutes = Math.min(end, MIDNIGHT);
  if (action && end >= MIDNIGHT) award(s, "allnighter");
  if (burnout) s.burnouts += 1;
  if (dayOver) {
    // Payday, then lovers react to how you treated them, then the player goes home and sleeps.
    const pay = payFor(s);
    s.stats.funds += pay.total;
    const notes = [];
    if (passedOut) notes.push("You ran out of energy and passed out. You'll wake up groggy.");
    if (burnout) notes.push("Stress hit its limit: you burned out. Reputation -5, and you'll wake up drained.");
    for (const [name, rel] of Object.entries(s.rel)) {
      const t = rel.lover && tendencyOf(rel);
      if (!t) continue;
      const neglect = s.met.includes(name) ? 0 : t.neglect;
      const jealous = s.today.closer.some((n) => n !== name) ? t.jealous : 0;
      if (!neglect && !jealous) continue;
      notes.push(`${name} ${neglect ? "missed you today" : ""}${neglect && jealous ? " and " : ""}${jealous ? "noticed you got closer to someone else" : ""} (affection -${neglect + jealous}).`);
      s.rel[name] = breakUp({ ...rel, affection: clamp(rel.affection - neglect - jealous), status: jealous ? "Jealous" : "Missing you" }, name, notes);
    }
    s.recap = { ...dayRecap(s, state.day), pay, notes };
    // Sleep: a full night (in bed before midnight) does the most good.
    const fullNight = end < MIDNIGHT && !passedOut && !burnout;
    s.stats.stress = clamp(s.stats.stress - (fullNight ? 25 : 15));
    s.stats.energy = clamp(100 - s.stats.stress / 3 - (fullNight ? 0 : 15));
    if (burnout) { s.stats.energy = Math.min(s.stats.energy, 50); s.stats.reputation = clamp(s.stats.reputation - 5); }
    s.recap.sleep = { full: fullNight, energy: s.stats.energy, stress: s.stats.stress }; // how you wake up (before the morning's happening)
    s.day += 1;
    s.minutes = SLOT_START[0];
    s.location = "Your Apartment";
    startDay(s, rng);
    moved.clear();
    s.groups = [];
    s.today = freshDay();
    s.dayStart = snapshot(s); s.met = []; s.unlocks = [];
  }
  if (newBlock) {
    s.slot = slotOf(s.minutes);
    for (const n of Object.keys(s.where)) {
      if (!dayOver && !moved.has(n) && s.where[n].place !== s.location && rng() < DRIFT) s.where[n] = roam(s.slot, rng, !!s.happening?.indoors);
    }
    s.groups = formGroups(s.where, rng, s.location, s.groups, moved);
    // A scheduled agency event pulls its crew in from anyone who isn't in the player's scene.
    const ev = eventAt(s.day, s.slot);
    s.event = null;
    if (ev) {
      const pool = Object.keys(s.where).filter((n) => !moved.has(n) && s.where[n].place !== s.location);
      const crew = [];
      while (crew.length < ev.size && pool.length) crew.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
      for (const n of crew) s.where[n] = { place: ev.place, doing: ev.title };
      s.event = { ...ev, crew };
      s.groups = [...s.groups.map((g) => ({ ...g, names: g.names.filter((n) => !crew.includes(n)) })), { place: ev.place, doing: ev.title, names: crew }];
    }
  }
  // The story may have moved people since: a group keeps only members still at its place.
  s.groups = s.groups.map((g) => ({ ...g, names: g.names.filter((n) => s.where[n]?.place === g.place) })).filter((g) => g.names.length > 1);

  checkAchievements(s);
  // Endings: each one once per save, one at a time. Reaching one never stops the game.
  const lover = Object.entries(s.rel).find(([, x]) => x.lover && x.affection >= ROMANCE_ENDING)?.[0];
  const reached = {
    goal: goalProgress(s).done,
    season: s.day > seasonDays(s) && !s.endings.includes("goal"),
    romance: !!lover,
    star: s.stats.reputation >= 100,
    burnout: s.burnouts >= BURNOUTS,
  };
  const next = ENDINGS.find((e) => reached[e.id] && !s.endings.includes(e.id));
  if (next) { s.endings = [...s.endings, next.id]; s.ending = { id: next.id, day: s.day, name: next.id === "romance" ? lover : null, seen: false }; }
  return s;
}

function checkAchievements(s) {
  const bonds = Object.values(s.rel);
  const friends = bonds.filter((x) => x.affection >= 30).length;
  const done = { friend: friends >= 1, five: friends >= 5, lover: bonds.some((x) => x.lover), date: s.dates.length >= 1, dates5: s.dates.length >= 5,
    requests: s.requests.length > 0 && s.requests.every((q) => q.done), events: s.eventsTotal >= 5, rep50: s.stats.reputation >= 50, rich: s.stats.funds >= 500000 };
  for (const [id, ok] of Object.entries(done)) if (ok) award(s, id);
}

// Below the breakup line, lovers go back to being close friends.
function breakUp(rel, name, notes) {
  if (!rel.lover || rel.affection >= LOVER.breakup) return rel;
  notes.push(`${name}: you broke up`);
  const { lover: _l, tendency: _t, ...rest } = rel;
  return rest;
}

function dayRecap(s, day) {
  const start = s.dayStart || snapshot(s);
  const stats = Object.fromEntries(Object.keys(s.stats).map((k) => [k, s.stats[k] - (start.stats[k] ?? s.stats[k])]));
  const bonds = Object.entries(s.rel).map(([name, r]) => {
    const b = start.rel[name] || { affection: 10, synergy: 10 };
    return { name, affection: r.affection - b.affection, synergy: r.synergy - b.synergy };
  }).filter((b) => b.affection || b.synergy);
  return { day, stats, bonds, met: s.met, unlocks: s.unlocks };
}

// Talents named in a piece of text (full name, a distinctive part of it, or a common nickname), in order of first mention.
const NICK = { "Mori Calliope": ["Calli"], "Ninomae Ina'nis": ["Ina"], "Hakos Baelz": ["Bae"], "Koseki Bijou": ["Biboo"], "Akai Haato": ["Haachama"],
  "Airani Iofifteen": ["Iofi"], "Kureiji Ollie": ["Ollie"], "Shiori Novella": ["Shiori"], "Nerissa Ravencroft": ["Nerissa"], "Elizabeth Rose Bloodflame": ["Liz"],
  "Cecilia Immergreen": ["Ceci"], "La+ Darknesss": ["Laplus", "La+"], "Momosuzu Nene": ["Nenechi"], "Roboco": ["Robocosan"] };
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const NAME_RE = TALENTS.map((t) => {
  const words = [t.name, ...t.name.split(" ").filter((w) => w.length >= 4), ...(NICK[t.name] || [])];
  return [t.name, new RegExp(`(?<![\\w'])(?:${words.map(esc).join("|")})(?![\\w'])`)];
});
export function castIn(text) {
  return NAME_RE.map(([name, re]) => [name, re.exec(text)?.index ?? -1]).filter(([, at]) => at >= 0)
    .sort((a, b) => a[1] - b[1]).map(([name]) => name);
}
