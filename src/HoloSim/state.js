// HoloSim game state. Pure (no browser APIs) so it's tested in node.
import { GENDERS, MILESTONES, PLACES, ROLES, SCHEDULE, SEASON_DAYS, SHOP, TALENTS } from "./data.js";

export const SLOTS = ["Morning", "Afternoon", "Evening", "Late Night"];
export const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MAX_SWING = 15; // per stat per turn, so one reply can't jump a relationship from 10 to 90
const DRIFT = 0.35; // share of talents not with the player who move on each new time block
const MEMORY = 8; // notes kept per talent
const START = "hololive HQ Lobby";

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(v)));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const swing = (v) => Math.max(-MAX_SWING, Math.min(MAX_SWING, num(v)));
const pick = (list, rng) => list[Math.floor(rng() * list.length)];
const PLACE_NAMES = Object.keys(PLACES);
const HANGOUTS = PLACE_NAMES.filter((p) => PLACES[p].length); // talents don't wander into the player's apartment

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

// The game's place for a free-text location ("the 3D studio" -> "3D Studio"), or the text itself.
export const placeOf = (text) => PLACE_NAMES.find((p) => p.toLowerCase() === String(text).toLowerCase())
  || PLACE_NAMES.find((p) => String(text).toLowerCase().includes(p.toLowerCase().replace(/ \(.*\)/, ""))) || String(text);

// Somewhere to be at this time of day: late at night nearly everyone is home.
function roam(slot, rng) {
  const place = slot === 3 && rng() < 0.85 ? pick(["Home (streaming)", "Home (offline)"], rng) : pick(HANGOUTS, rng);
  return { place, doing: pick(PLACES[place], rng) };
}

export const seedWhere = (slot = 0, rng = Math.random) => Object.fromEntries(TALENTS.map((t) => [t.name, roam(slot, rng)]));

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
const EXTRA = () => ({ inventory: [], owned: [], memory: {}, met: [], unlocks: [], recap: null, ending: null, event: null, groups: [] });

export function newGame({ name, role, gender }, rng = Math.random) {
  const r = ROLES.find((x) => x.id === role) || ROLES[0];
  const s = {
    v: 3,
    player: { name: name.trim() || "You", role: r.id, gender: GENDERS.some((g) => g.id === gender) ? gender : GENDERS[0].id },
    day: 1,
    slot: 0,
    minutes: SLOT_START[0],
    location: START,
    where: seedWhere(0, rng),
    stats: { ...r.stats },
    rel: {},
    ticker: [],
    options: [],
    log: [],
    ...EXTRA(),
  };
  s.groups = formGroups(s.where, rng);
  return { ...s, dayStart: snapshot(s) };
}

// v1 saves had a picked roster and no whereabouts; v2 saves lack memory, bag, recap and goals.
export function migrate(s) {
  if (!s) return s;
  const out = { ...EXTRA(), ...s, where: s.where || seedWhere(s.slot), minutes: s.minutes ?? SLOT_START[s.slot || 0] };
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
  s.met = [...s.met]; s.unlocks = [...s.unlocks];
  if (action) s.log.push({ role: "user", text: action });
  if (r.location) s.location = placeOf(r.location);
  s.log.push({ role: "gm", text: String(r.narration || "").trim() || "(The Game Master said nothing.)", at: clockText(state), day: state.day, place: s.location });

  const d = r.stats || {};
  for (const k of ["energy", "stress", "reputation"]) s.stats[k] = clamp(s.stats[k] + swing(d[k]));
  s.stats.funds = Math.round(s.stats.funds + num(d.funds));

  for (const x of Array.isArray(r.relationships) ? r.relationships : []) {
    if (!x?.name || !s.where[x.name]) continue; // only real talents
    const cur = s.rel[x.name] || { affection: 10, synergy: 10, status: "Just met", unlocked: [] };
    const next = {
      affection: clamp(cur.affection + swing(x.affection)),
      synergy: clamp(cur.synergy + swing(x.synergy)),
      status: String(x.status || cur.status),
      unlocked: [...(cur.unlocked || [])],
    };
    for (const m of MILESTONES) {
      if (next.affection >= m.at && !next.unlocked.includes(m.id)) { next.unlocked.push(m.id); s.unlocks.push(`${x.name}: ${m.label}`); }
    }
    s.rel[x.name] = next;
    if (!s.met.includes(x.name)) s.met.push(x.name);
  }

  // Short notes on what happened with each talent, so later turns remember it past the recent log.
  for (const m of Array.isArray(r.memory) ? r.memory : []) {
    if (!s.where[m?.name] || !m.note) continue;
    s.memory[m.name] = [...(s.memory[m.name] || []), `Day ${state.day}: ${String(m.note).slice(0, 200)}`].slice(-MEMORY);
  }

  // The story moves people first; then, on a new time block, some of those not with the player move on.
  const moved = new Set();
  for (const u of Array.isArray(r.world_updates) ? r.world_updates : []) {
    if (!s.where[u?.name]) continue;
    const place = u.place ? placeOf(u.place) : s.where[u.name].place;
    s.where[u.name] = { place, doing: String(u.doing || s.where[u.name].doing) };
    moved.add(u.name);
  }

  if (Array.isArray(r.world_ticker)) s.ticker = r.world_ticker.map(String).slice(0, 3);
  s.options = (Array.isArray(r.options) ? r.options : [])
    .map((o) => (typeof o === "string" ? { type: "", text: o } : { type: String(o?.type || ""), text: String(o?.text || "") }))
    .filter((o) => o.text).slice(0, 4);

  // Time passes as long as the action took; the world only reshuffles when a new time block (or day) begins.
  const spent = Math.min(STEP.max, Math.max(STEP.min, Math.round(num(r.minutes)) || STEP.fallback));
  const dayOver = action && (s.minutes + spent >= MIDNIGHT || r.day_ends === true);
  const newBlock = action && (dayOver || slotOf(s.minutes + spent) !== s.slot);
  if (action) s.minutes += spent;
  if (dayOver) {
    // The player goes home and sleeps; tomorrow everyone starts their own day.
    s.recap = dayRecap(s, state.day);
    s.day += 1;
    s.minutes = SLOT_START[0];
    s.location = "Your Apartment";
    s.where = seedWhere(0, rng);
    moved.clear();
    s.groups = [];
    s.dayStart = snapshot(s); s.met = []; s.unlocks = [];
  }
  if (newBlock) {
    s.slot = slotOf(s.minutes);
    for (const n of Object.keys(s.where)) {
      if (!dayOver && !moved.has(n) && s.where[n].place !== s.location && rng() < DRIFT) s.where[n] = roam(s.slot, rng);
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

  if (!s.ending) {
    if (goalProgress(s).done) s.ending = { won: true, day: s.day };
    else if (s.day > SEASON_DAYS) s.ending = { won: false, day: s.day };
  }
  return s;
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
