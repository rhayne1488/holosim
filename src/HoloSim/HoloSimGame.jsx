import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import "./holosim.css";
import { ACHIEVEMENTS, BIRTHDAYS, DIFFICULTIES, DISTRICTS, ENDINGS, GENDERS, LOCATIONS, MILESTONES, ROLES, SCHEDULE, SHOP, TALENTS } from "./data.js";
import { SLOTS, WEEK, anniversariesOn, birthdaysOn, buy, castIn, clockText, dateText, goalProgress, migrate, newGame, newGamePlus, payFor, removeItem, seasonDays,
  tendencyOf, tierOf, timeText, unlocked } from "./state.js";
import { MOOD_LABEL, moodOf, playMusic } from "./music.js";
import { outfitOf, portraitOf } from "./art.js";
import { runTurn } from "./engine.js";
import { Icon } from "./icons.jsx";
import { PROVIDERS, getProvider, getSetting, setProvider, setSetting } from "./ai.js";

const SAVE_SLOTS = [1, 2, 3];
const saveKey = (n) => `holosim_save_${n}`;
const THEME_KEY = "holosim_theme";
// The single save from before slots becomes slot 1.
if (localStorage.getItem("holosim_save") && !localStorage.getItem(saveKey(1))) {
  localStorage.setItem(saveKey(1), localStorage.getItem("holosim_save"));
  localStorage.removeItem("holosim_save");
}
const readSave = (n) => { try { return migrate(JSON.parse(localStorage.getItem(saveKey(n)))); } catch { return null; } };
const talent = (name) => TALENTS.find((t) => t.name === name);
const listOf = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const UNDO_LIMIT = 30;
const MUSIC_KEY = "holosim_music";
const EVENING = 18 * 60; // from here "Call it a day" is offered
const SORTS = { affection: "Affection", synergy: "Synergy", closeness: "Closeness", name: "Name", recent: "Recent" };
const SLOT_ICON = ["sunrise", "sun", "sunset", "moon"];
const loc = (place) => LOCATIONS[place] || { area: "", icon: "pin", short: place, bg: ["#e3f6ff", "#b9e6ff"], blurb: "", actions: [] };
const who = (state, place) => TALENTS.filter((t) => state.where[t.name]?.place === place).map((t) => t.name);

function AISettings({ onClose }) {
  const [provider, pick] = useState(getProvider);
  const [, redraw] = useState(0);
  const field = (name, label, type = "text") => (
    <label className="hs-field">{label}
      <input type={type} value={getSetting(provider, name)} autoComplete="off" spellCheck={false}
        placeholder={name === "model" ? PROVIDERS[provider].model : ""}
        onChange={(e) => { setSetting(provider, name, e.target.value); redraw((n) => n + 1); }} />
    </label>
  );
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="hs-modal" role="dialog" aria-modal="true" aria-labelledby="hs-ai-title">
      <div className="hs-card hs-modal-body">
        <div className="hs-row"><h2 id="hs-ai-title">AI Settings</h2><button onClick={onClose}>Close</button></div>
        <p className="hs-muted">The Game Master is an AI. Pick a provider and paste your own API key (stored only in this app).</p>
        <label className="hs-field">Provider
          <select value={provider} onChange={(e) => { setProvider(e.target.value); pick(e.target.value); }}>
            {Object.entries(PROVIDERS).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}
          </select>
        </label>
        <p className="hs-muted">{PROVIDERS[provider].hint}</p>
        {PROVIDERS[provider].endpoint && field("endpoint", "Endpoint URL")}
        {field("apiKey", PROVIDERS[provider].endpoint ? "API key (if needed)" : "API key", "password")}
        {field("model", "Model (leave empty for the default)")}
      </div>
    </div>
  );
}

// Official art, hotlinked from hololive's site (see art.js).
const Face = ({ name, size = 40 }) => (
  <img className="hs-face" src={portraitOf(name)} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" />
);

const ThemeToggle = ({ theme, setTheme }) => (
  <button className="hs-icon-btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
    aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} title={`${theme === "dark" ? "Light" : "Dark"} mode`}>
    <Icon name={theme === "dark" ? "sun" : "moon"} />
  </button>
);

function NewGame({ onStart, onBack }) {
  const [name, setName] = useState("");
  const [role, setRole] = useState(ROLES[0].id);
  const [gender, setGender] = useState(GENDERS[0].id);
  const [difficulty, setDifficulty] = useState("normal");
  const days = DIFFICULTIES.find((d) => d.id === difficulty).days;
  return (
    <div className="hs-card hs-new">
      <h2>New Game</h2>
      <label className="hs-field">Your name <input value={name} onChange={(e) => setName(e.target.value)} placeholder="You" /></label>
      <fieldset className="hs-gender">
        <legend>Gender</legend>
        {GENDERS.map((g) => (
          <label key={g.id} className={`hs-role ${gender === g.id ? "on" : ""}`}>
            <input type="radio" name="gender" checked={gender === g.id} onChange={() => setGender(g.id)} />
            <b>{g.label}</b><span className="hs-muted">{g.pronouns}</span>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Your role</legend>
        {ROLES.map((r) => (
          <label key={r.id} className={`hs-role ${role === r.id ? "on" : ""}`}>
            <input type="radio" name="role" checked={role === r.id} onChange={() => setRole(r.id)} />
            <b>{r.label}</b><span className="hs-muted">{r.note} Start: ¥{r.stats.funds.toLocaleString()}, Rep {r.stats.reputation}</span>
            <span className="hs-role-goal"><Icon name="trophy" size={14} /> Goal in {days} days: {r.goal.map(([, label, target]) => `${label}: ${target.toLocaleString()}`).join(", ")}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="hs-difficulty">
        <legend>Difficulty</legend>
        {DIFFICULTIES.map((d) => (
          <label key={d.id} className={`hs-role ${difficulty === d.id ? "on" : ""}`}>
            <input type="radio" name="difficulty" checked={difficulty === d.id} onChange={() => setDifficulty(d.id)} />
            <b>{d.label}</b><span className="hs-muted">{d.note}</span>
          </label>
        ))}
      </fieldset>
      <p className="hs-muted">All {TALENTS.length} hololive talents are active, each going about her own day across Tokyo. Who you meet is up to you.</p>
      <div className="hs-row">
        <button onClick={onBack}>Back</button>
        <button className="hs-primary" onClick={() => onStart(newGame({ name, role, gender, difficulty }))}>Start Day 1</button>
      </div>
    </div>
  );
}

const Gauge = ({ icon, label, value, max = 100, warn, hint = "" }) => (
  <div className={`hs-gauge ${warn ? "warn" : ""}`} title={`${label}: ${value}/${max}${hint && `. ${hint}`}`}>
    <Icon name={icon} size={16} />
    <span className="hs-gauge-label">{label}</span>
    <meter min={0} max={max} value={value} aria-label={label} />
    <b>{value}</b>
  </div>
);

function Modal({ label, onClose, children, className = "" }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="hs-modal" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`hs-card hs-modal-body ${className}`}>{children}</div>
    </div>
  );
}

const signed = (v) => (v > 0 ? `+${v.toLocaleString()}` : v.toLocaleString());

// Everything about one talent: her sourced profile, your bond, what you two remember, and what you can do together.
function Profile({ state, name, busy, act, onClose }) {
  const t = talent(name);
  const r = state.rel[name];
  const w = state.where[name];
  const l = loc(w.place);
  const fit = outfitOf(name, w.place, state.day);
  const here = w.place === state.location;
  const has = (id) => unlocked(state, name, id);
  const go = (text, after) => { onClose(); act(text, after); };
  const gifts = [...new Set(state.inventory)];
  return (
    <Modal label={name} onClose={onClose} className="hs-profile">
      <div className="hs-profile-head">
        <img className="hs-profile-sprite" src={fit.src} style={{ objectViewBox: fit.crop }} alt={`${name} in ${fit.kind}`} referrerPolicy="no-referrer" />
        <div>
          <div className="hs-row"><h2>{name}</h2><button className="hs-icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
          <p className="hs-muted">hololive {t.branch} · {t.unit}{BIRTHDAYS[name] && <> · <Icon name="cake" size={14} /> {longDate(BIRTHDAYS[name])}</>}</p>
          <p><Icon name={l.icon} size={16} /> {w.place}, {w.doing}{here && " (with you)"} · wearing {fit.kind}</p>
          {r ? <>
            <Gauge icon="heart" label="Affection" value={r.affection} />
            <Gauge icon="link" label="Synergy" value={r.synergy} />
            <p><span className={`hs-tier hs-tier-${tierOf(r).id}`}>{tierOf(r).label}</span> <span className="hs-muted">{r.status}</span></p>
            {tendencyOf(r) && <p className="hs-muted"><b>As your partner: {tendencyOf(r).label}.</b> She {tendencyOf(r).note}. (Only how she treats you; she's still herself.)</p>}
          </> : <p className="hs-muted">You haven't met yet.</p>}
          <ul className="hs-milestones">
            {MILESTONES.map((m) => (
              <li key={m.id} className={has(m.id) ? "on" : ""}>
                <Icon name={has(m.id) ? "heart" : "lock"} size={14} /> <b>{m.label}</b> <span className="hs-muted">{has(m.id) ? m.note : `at affection ${m.at}`}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="hs-profile-actions">
        {!l.private && <button className="hs-primary" disabled={busy} onClick={() => go(here ? `I go talk to ${name}.` : `I go to ${w.place} to find ${name}.`)}>
          <Icon name={here ? "chat" : "arrow"} size={16} /> {here ? "Talk" : "Find her"}</button>}
        {!here && has("contact") && <button disabled={busy} onClick={() => go(`I send ${name} a message.`)}><Icon name="mail" size={16} /> Message</button>}
        {has("date") && (here || has("contact")) && <button disabled={busy} onClick={() => go(`I ask ${name} out on a date.`)}><Icon name="heart" size={16} /> Ask her out</button>}
        {has("close") && <button disabled={busy} onClick={() => go(`I invite ${name} over to my apartment.`)}><Icon name="home" size={16} /> Invite over</button>}
        {has("close") && <button disabled={busy} onClick={() => go(`I invite ${name} to a private collab stream.`)}><Icon name="live" size={16} /> Private collab</button>}
        {r && !r.lover && r.affection >= 80 && (here || has("contact")) && <button disabled={busy} onClick={() => go(`I confess my feelings to ${name} and ask her to be my girlfriend.`)}><Icon name="heart" size={16} /> Confess</button>}
        {here && gifts.map((g) => (
          <button key={g} disabled={busy} onClick={() => go(`I give ${name} the ${g.toLowerCase()}.`, (s) => removeItem(s, g))}><Icon name="gift" size={16} /> Give {g.toLowerCase()}</button>
        ))}
      </div>
      {state.memory[name]?.length > 0 && (
        <section><h3>Your history</h3><ul className="hs-history">{state.memory[name].map((m, i) => <li key={i}>{m}</li>)}</ul></section>
      )}
      <section className="hs-profile-facts">
        <h3>Profile</h3>
        <p><b>Personality.</b> {t.personality}</p>
        <p><b>How she talks.</b> {t.speech}</p>
        <p><b>Close to.</b> {t.ties}</p>
        <p className="hs-muted">Source: <a href={t.source} target="_blank" rel="noreferrer">hololive.wiki</a></p>
      </section>
    </Modal>
  );
}

function Recap({ recap, onClose }) {
  const labels = { energy: "Energy", stress: "Stress", reputation: "Reputation", funds: "Funds (¥)" };
  return (
    <Modal label={`Day ${recap.day} recap`} onClose={onClose} className="hs-recap">
      <h2><Icon name="moon" /> Day {recap.day} is over</h2>
      <div className="hs-recap-stats">
        {Object.entries(labels).map(([k, label]) => (
          <div key={k} className={recap.stats[k] > 0 ? "up" : recap.stats[k] < 0 ? "down" : ""}><small>{label}</small><b>{signed(recap.stats[k] || 0)}</b></div>
        ))}
      </div>
      <p className="hs-muted">Today's changes, before you sleep.</p>
      {recap.sleep && (
        <p className="hs-recap-sleep"><Icon name="bed" size={18} /> {recap.sleep.full ? "A full night's sleep" : "A short night"}: you wake up with
          {" "}<b>Energy {recap.sleep.energy}</b> and <b>Stress {recap.sleep.stress}</b>.{!recap.sleep.full && " Get to bed before midnight to wake up fresher."}</p>
      )}
      {recap.bonds.length > 0 && <>
        <h3>Bonds</h3>
        {recap.bonds.map((b) => (
          <p key={b.name} className="hs-recap-bond"><Face name={b.name} size={32} /> <b>{b.name}</b>
            <span>affection {signed(b.affection)} · synergy {signed(b.synergy)}</span></p>
        ))}
      </>}
      {recap.pay && <>
        <h3><Icon name="yen" size={18} /> Pay</h3>
        <p>Base ¥{recap.pay.base.toLocaleString()} + work ¥{recap.pay.work.toLocaleString()}{recap.pay.stressed && " × 75% (too stressed)"} = <b>¥{recap.pay.total.toLocaleString()}</b></p>
      </>}
      {recap.unlocks.length > 0 && <><h3>Milestones</h3><ul>{recap.unlocks.map((u) => <li key={u}>{u}</li>)}</ul></>}
      {recap.notes?.length > 0 && <><h3>Tonight</h3><ul>{recap.notes.map((u) => <li key={u}>{u}</li>)}</ul></>}
      {!recap.met.length && <p className="hs-muted">A quiet day: you didn't spend time with anyone.</p>}
      <button className="hs-primary" onClick={onClose} autoFocus>Start Day {recap.day + 1}</button>
    </Modal>
  );
}

// An ending never ends the save: Keep playing goes on from here, and other endings can still be found.
function Ending({ state, onKeep, onMenu, onPlus }) {
  const e = ENDINGS.find((x) => x.id === state.ending.id) || ENDINGS[0];
  return (
    <Modal label={e.title} onClose={onKeep} className="hs-recap">
      <h2><Icon name={e.id === "romance" ? "heart" : e.id === "goal" || e.id === "star" ? "trophy" : "calendar"} /> {e.title} <small className="hs-muted">Day {state.ending.day}</small></h2>
      <p>{e.text.replace("{name}", state.ending.name || "her")}</p>
      <GoalList state={state} />
      <p className="hs-muted">Endings found: {state.endings.length} of {ENDINGS.length}. This save keeps going: keep playing to find the others, or start a New Game+ (also in the Journal).</p>
      <div className="hs-row">
        <button onClick={onMenu}>Main menu</button>
        <button onClick={onPlus}>New Game+</button>
        <button className="hs-primary" onClick={onKeep} autoFocus>Keep playing</button>
      </div>
    </Modal>
  );
}

// A new season keeping one bond. Saved to a slot you pick (an empty one by default, so this save stays).
function NewGamePlus({ state, slot, onStart, onClose }) {
  const bonds = Object.entries(state.rel).sort(([, a], [, b]) => b.affection - a.affection);
  const [keep, setKeep] = useState(bonds[0]?.[0] || "");
  const used = (n) => (n === slot ? true : readSave(n)?.log?.length > 0);
  const [to, setTo] = useState(() => SAVE_SLOTS.find((n) => !used(n)) || slot);
  return (
    <Modal label="New Game+" onClose={onClose} className="hs-recap">
      <h2><Icon name="sparkle" /> New Game+</h2>
      <p>A new season as {state.player.name}, same role and difficulty. Keep one bond (her affection, milestones, memories and your dates) and all your achievements; everyone else starts fresh.</p>
      <label className="hs-field">Keep your bond with
        <select value={keep} onChange={(e) => setKeep(e.target.value)}>
          <option value="">Nobody</option>
          {bonds.map(([n, r]) => <option key={n} value={n}>{n} ({tierOf(r).label}, affection {r.affection})</option>)}
        </select>
      </label>
      <label className="hs-field">Save it in
        <select value={to} onChange={(e) => setTo(Number(e.target.value))}>
          {SAVE_SLOTS.map((n) => <option key={n} value={n}>Slot {n}{n === slot ? " (replaces this save)" : used(n) ? " (replaces the game there)" : " (empty)"}</option>)}
        </select>
      </label>
      <div className="hs-row">
        <button onClick={onClose}>Cancel</button>
        <button className="hs-primary" onClick={() => onStart(newGamePlus(state, keep), to)}>Start New Game+</button>
      </div>
    </Modal>
  );
}

const longDate = ([m, d]) => new Date(Date.UTC(2028, m - 1, d)).toLocaleDateString("en", { month: "long", day: "numeric", timeZone: "UTC" }); // 2028: has a Feb 29

function JournalTab({ state, onPlus }) {
  return (
    <>
      <section>
        <h3><Icon name="medal" size={18} /> Achievements <small className="hs-muted">{state.achievements.length} of {ACHIEVEMENTS.length}</small></h3>
        <ul className="hs-achievements">
          {ACHIEVEMENTS.map((a) => {
            const has = state.achievements.includes(a.id);
            return <li key={a.id} className={has ? "on" : ""}><Icon name={has ? "medal" : "lock"} size={16} /><span><b>{a.label}</b><small className="hs-muted">{a.note}</small></span></li>;
          })}
        </ul>
      </section>
      <section>
        <h3><Icon name="trophy" size={18} /> Endings <small className="hs-muted">{state.endings.length} of {ENDINGS.length}</small></h3>
        <ul className="hs-achievements">
          {ENDINGS.map((e) => {
            const has = state.endings.includes(e.id);
            return <li key={e.id} className={has ? "on" : ""}><Icon name={has ? "trophy" : "lock"} size={16} /><span><b>{has ? e.title : "???"}</b></span></li>;
          })}
        </ul>
        {state.endings.length > 0
          ? <button onClick={onPlus}><Icon name="sparkle" size={16} /> Start a New Game+</button>
          : <p className="hs-muted">Reach any ending to unlock New Game+. Reaching one never ends this save.</p>}
      </section>
      <section>
        <h3><Icon name="heart" size={18} /> Dates <small className="hs-muted">{state.dates.length}</small></h3>
        {state.dates.length ? (
          <div className="hs-gallery">
            {[...state.dates].reverse().map((d, i) => {
              const f = outfitOf(d.name, d.place, d.day);
              return (
                <figure key={i}>
                  <img src={f.src} style={{ objectViewBox: f.crop }} alt={`${d.name} on your date`} loading="lazy" referrerPolicy="no-referrer" />
                  <figcaption><b>{d.name}</b><small className="hs-muted">{d.place} · Day {d.day}{d.date && `, ${d.date}`}</small><span>{d.note}</span></figcaption>
                </figure>
              );
            })}
          </div>
        ) : <p className="hs-muted">No dates yet. From affection 60 you can ask someone out.</p>}
      </section>
    </>
  );
}

const GoalList = ({ state }) => (
  <div className="hs-goal">
    {goalProgress(state).parts.map((p) => (
      <div key={p.label} className={p.done ? "done" : ""}>
        <small>{p.label}</small>
        <meter min={0} max={p.target} value={Math.min(p.value, p.target)} aria-label={p.label} />
        <b>{p.value.toLocaleString()} / {p.target.toLocaleString()}</b>
      </div>
    ))}
  </div>
);

function WeekTab({ state, busy, act }) {
  const today = (state.day - 1) % 7;
  const bag = Object.entries(state.inventory.reduce((m, i) => ({ ...m, [i]: (m[i] || 0) + 1 }), {}));
  const pay = payFor(state);
  const bdays = birthdaysOn(state), annis = anniversariesOn(state);
  const coming = [];
  for (let d = state.day + 1; d <= state.day + 14; d++) {
    for (const n of birthdaysOn(state, d)) coming.push({ d, n, what: "birthday" });
    for (const a of anniversariesOn(state, d)) coming.push({ d, n: a.name, what: `${a.years}-year debut anniversary` });
  }
  return (
    <>
      <section>
        <h3><Icon name="trophy" size={18} /> Season goal <small className="hs-muted">{state.day > seasonDays(state)
          ? `Season over · free play, Day ${state.day}` : `Day ${state.day} of ${seasonDays(state)}`}</small></h3>
        <GoalList state={state} />
      </section>
      {(state.happening || bdays.length > 0 || annis.length > 0) && (
        <section className="hs-event-now">
          <h3><Icon name="sparkle" size={18} /> Today, {dateText(state)}</h3>
          {state.happening && <p><b>{state.happening.title}.</b> {state.happening.note.replace(/the player/g, "you")}</p>}
          {bdays.map((n) => <p key={n}><Icon name="cake" size={16} /> <b>{n}</b>'s birthday! Gains with her count 1.5×.</p>)}
          {annis.map((a) => <p key={a.name}><Icon name="star" size={16} /> <b>{a.name}</b>'s {a.years}-year debut anniversary.</p>)}
        </section>
      )}
      {coming.length > 0 && (
        <section>
          <h3><Icon name="cake" size={18} /> Coming up</h3>
          <ul className="hs-requests">
            {coming.map((c) => (
              <li key={c.n + c.d}><Face name={c.n} size={32} /><span><b>{c.n}</b> {c.what}</span><em>{dateText(state, c.d)}</em></li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3><Icon name="yen" size={18} /> Today's work <small className="hs-muted">pay so far ¥{pay.total.toLocaleString()}{pay.stressed && " (stressed: −25%)"}</small></h3>
        <p className="hs-muted">Paid at day's end: base pay, plus synergy you build, requests you help with, and agency events you show up to.</p>
        <ul className="hs-requests">
          {(state.requests || []).map((q) => (
            <li key={q.name} className={q.done ? "done" : ""}>
              <Face name={q.name} size={32} />
              <span><b>{q.name}</b> {q.text}</span>
              {q.done ? <em>Done</em> : <button disabled={busy} onClick={() => act(`I find ${q.name} and offer to help: she ${q.text}.`)}>Help</button>}
            </li>
          ))}
        </ul>
      </section>
      {state.event && (
        <section className="hs-event-now">
          <h3><Icon name="sparkle" size={18} /> Happening now</h3>
          <p><b>{state.event.title}</b> at {state.event.place}</p>
          <p className="hs-muted">{state.event.crew.join(", ")}</p>
        </section>
      )}
      <section>
        <h3><Icon name="calendar" size={18} /> This week</h3>
        <ul className="hs-schedule">
          {SCHEDULE.map((e) => (
            <li key={e.title} className={e.weekday === today ? "today" : ""}>
              <span>{WEEK[e.weekday].slice(0, 3)} · {SLOTS[e.slot]}</span><b>{e.title}</b><small className="hs-muted">{e.place}</small>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3><Icon name="gift" size={18} /> Your bag</h3>
        {bag.length ? <ul className="hs-bag">{bag.map(([i, n]) => <li key={i}>{i}{n > 1 && ` ×${n}`}</li>)}</ul>
          : <p className="hs-muted">Empty. The shops in Akihabara and Shibuya sell gifts.</p>}
      </section>
      <section>
        <h3><Icon name="news" size={18} /> World ticker</h3>
        <ul className="hs-ticker">{state.ticker.map((t, i) => <li key={i}>{t}</li>)}</ul>
        {!state.ticker.length && <p className="hs-muted">Quiet so far.</p>}
      </section>
    </>
  );
}

// Arrow keys (or a gamepad's d-pad) move between pins: to the nearest one in that direction.
const DIRS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const PINS = Object.entries(LOCATIONS).filter(([, l]) => !l.private);
function nextPin(from, key) {
  const [dx, dy] = DIRS[key];
  const a = LOCATIONS[from] && !LOCATIONS[from].private ? LOCATIONS[from] : { x: 50, y: 50 };
  let best = null, score = Infinity;
  for (const [p, l] of PINS) {
    const along = (l.x - a.x) * dx + (l.y - a.y) * dy;
    if (p === from || along <= 0) continue;
    const s = along + 2 * Math.abs((l.x - a.x) * dy + (l.y - a.y) * dx);
    if (s < score) { score = s; best = p; }
  }
  return best;
}

// Tokyo at a glance: districts, a pin per place with who's there, and the online strip.
function TownMap({ state, selected, onSelect }) {
  const onKey = (e) => {
    if (!DIRS[e.key]) return;
    e.preventDefault();
    const p = nextPin(e.target.dataset?.place || selected, e.key);
    if (!p) return;
    onSelect(p);
    e.currentTarget.querySelector(`[data-place="${CSS.escape(p)}"]`)?.focus();
  };
  return (
    <div>
      <div className="hs-map" role="group" aria-label="Map of Tokyo (arrow keys move between places)" onKeyDown={onKey}>
        {DISTRICTS.map((d) => (
          <div key={d.name} className="hs-district" style={{ left: `${d.x}%`, top: `${d.y}%`, width: `${d.w}%`, height: `${d.h}%` }}>
            <span>{d.name}</span>
          </div>
        ))}
        {Object.entries(LOCATIONS).filter(([, l]) => !l.private).map(([p, l]) => {
          const names = who(state, p);
          const classes = ["hs-pin", p === state.location && "here", p === selected && "selected"].filter(Boolean).join(" ");
          return (
            <button key={p} data-place={p} className={classes} style={{ left: `${l.x}%`, top: `${l.y}%` }} onClick={() => onSelect(p)}
              aria-pressed={p === selected} aria-label={`${p}${p === state.location ? " (you are here)" : ""}, ${names.length} talents`}>
              <span className="hs-pin-marker">
                <Icon name={l.icon} size={20} />
                {names.length > 0 && <span className="hs-pin-count">{names.length}</span>}
              </span>
              <span className="hs-pin-name">{l.short}</span>
              {p === state.location && <span className="hs-pin-you" aria-hidden="true">YOU</span>}
            </button>
          );
        })}
      </div>
      <div className="hs-online">
        {["Home (streaming)", "Home (offline)"].map((p) => (
          <button key={p} className={`hs-online-row ${p === selected ? "selected" : ""}`} onClick={() => onSelect(p)} aria-pressed={p === selected}>
            <span><Icon name={loc(p).icon} size={18} /> {p === "Home (streaming)" ? "Live now" : "Offline at home"}</span>
            <b>{who(state, p).length}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

// The selected place: who's there, and what you can do there (or how to get there).
function PlaceCard({ state, setState, place, busy, act, onProfile }) {
  const l = loc(place);
  const names = who(state, place);
  const here = place === state.location;
  const groups = (state.groups || []).filter((g) => g.place === place);
  const groupOf = (n) => groups.find((g) => g.names.includes(n));
  const canPick = here && !l.private; // pick several people here to talk to at once
  const [picked, setPicked] = useState([]);
  const pickedHere = picked.filter((n) => names.includes(n)); // drops anyone who has left
  const togglePick = (n) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]));
  const effect = (i) => i.gift ? "Gift" : Object.entries(i.use).map(([k, v]) => `${k[0].toUpperCase() + k.slice(1)} ${v > 0 ? "+" : ""}${v}`).join(", ")
    + (i.once && state.owned.includes(i.name) ? " · owned" : "");
  return (
    <section className="hs-place-card" style={{ "--loc-a": l.bg[0], "--loc-b": l.bg[1] }} aria-label={place}>
      <header>
        <span className="hs-place-icon"><Icon name={l.icon} size={26} /></span>
        <div><h3>{place}</h3><small>{here ? <><Icon name="pin" size={14} /> You are here</> : l.area}</small></div>
      </header>
      <p className="hs-place-blurb">{l.blurb}</p>
      {groups.length > 0 && (
        <div className="hs-groups">
          {groups.map((g) => {
            const locked = l.private && !g.names.every((n) => unlocked(state, n, "contact"));
            return (
              <button key={g.names.join()} className="hs-group" disabled={busy || locked}
                onClick={() => act(l.private ? `I send a group message to ${listOf(g.names)}.` : here
                  ? `I join ${listOf(g.names)}, who are ${g.doing} together.` : `I go to ${place} to join ${listOf(g.names)}.`)}
                title={locked ? "You need everyone's contact to message the group" : `${listOf(g.names)}: ${g.doing}`}>
                <span className="hs-group-faces">{g.names.slice(0, 4).map((n) => <Face key={n} name={n} size={34} />)}</span>
                <span className="hs-group-text"><b>{listOf(g.names)}</b><small>{g.doing}, together</small></span>
                <em><Icon name={locked ? "lock" : l.private ? "mail" : here ? "chat" : "arrow"} size={16} />
                  {locked ? "No contact" : l.private ? "Message all" : here ? "Join them" : "Find them"}</em>
              </button>
            );
          })}
        </div>
      )}
      {canPick && names.length > 1 && <p className="hs-muted hs-pick-hint">Tick two or more people to talk to them together.</p>}
      <div className="hs-people">
        {names.map((n) => {
          const locked = l.private && !unlocked(state, n, "contact"); // no contact, no messages
          return (
            <div key={n} className={`hs-person-row ${canPick ? "pick" : ""}`}>
              {canPick && <input type="checkbox" className="hs-pick" checked={pickedHere.includes(n)} onChange={() => togglePick(n)} aria-label={`Pick ${n}`} />}
              <button className="hs-person" disabled={busy || locked}
                onClick={() => act(l.private ? `I send ${n} a message.` : here ? `I go talk to ${n}.` : `I go to ${place} to find ${n}.`)}
                title={locked ? `You don't have ${n}'s contact yet (affection 30)` : `${n}: ${state.where[n].doing}`}>
                <Face name={n} size={44} />
                <span><b>{n}</b>{state.rel[n] && <span className={`hs-tier hs-tier-${tierOf(state.rel[n]).id}`}>{tierOf(state.rel[n]).label}</span>}
                  <small>{state.where[n].doing}{groupOf(n) && `, with ${listOf(groupOf(n).names.filter((x) => x !== n))}`}</small>
                  {state.requests?.some((q) => q.name === n && !q.done) && <small className="hs-needs">Needs a hand today</small>}</span>
                <em><Icon name={locked ? "lock" : l.private ? "mail" : here ? "chat" : "arrow"} size={16} />{locked ? "No contact" : l.private ? "Message" : here ? "Talk" : "Find"}</em>
              </button>
              <button className="hs-icon-btn hs-person-info" onClick={() => onProfile(n)} aria-label={`About ${n}`} title="Profile"><Icon name="info" /></button>
            </div>
          );
        })}
        {!names.length && <p className="hs-muted">Nobody here right now.</p>}
      </div>
      {pickedHere.length > 1 && (
        <button className="hs-primary hs-go" disabled={busy} onClick={() => { act(`I talk with ${listOf(pickedHere)} together.`); setPicked([]); }}>
          <Icon name="chat" size={18} /><span>Talk with {pickedHere.length} together</span>
        </button>
      )}
      {here ? (
        <div className="hs-place-actions">
          {l.actions.map((a) => <button key={a} disabled={busy} onClick={() => act(a)}><Icon name="sparkle" size={16} /><span>{a}</span></button>)}
        </div>
      ) : !l.private && (
        <button className="hs-primary hs-go" disabled={busy} onClick={() => act(`I head to ${place}.`)}><span>Go to {place}</span><Icon name="arrow" size={18} /></button>
      )}
      {SHOP[place] && (
        <div className="hs-shop">
          <h4><Icon name="bag" size={16} /> Shop {!here && <small className="hs-muted">(go there to buy)</small>}</h4>
          {SHOP[place].map((i) => {
            const bought = here && !busy && buy(state, place, i.name);
            return (
              <button key={i.name} disabled={!bought} onClick={() => setState(bought)}>
                <span><b>{i.name}</b><small>{effect(i)}</small></span><em>¥{i.price.toLocaleString()}</em>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Play({ state, setState, slot, onNewGamePlus, onMenu, onSettings, theme, setTheme }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null); // { msg, opening } so Retry knows what to resend
  const [queue, setQueue] = useState([]); // button actions staged for the next turn: { text, after?, sleep? }
  const [past, setPast] = useState([]); // earlier states, newest last, for Undo (this session only)
  const [input, setInput] = useState(""); // your own words for the turn; suggestions add to it
  const inputRef = useRef(null);
  const [tab, setTab] = useState("map");
  const [selected, setSelected] = useState(state.location);
  const [profile, setProfile] = useState(null);
  const [plus, setPlus] = useState(false); // the New Game+ chooser
  const [view, setView] = useState("story"); // phones show one pane at a time: the story or the side panel
  const [sortBy, setSortBy] = useState("affection");
  const [shown, setShown] = useState(12); // log entries shown; older ones fold away
  const [music, setMusic] = useState(() => JSON.parse(localStorage.getItem(MUSIC_KEY) || '{"on":true,"volume":0.35}'));
  const abort = useRef(null);
  const logEnd = useRef(null);
  const mood = moodOf(state);
  useEffect(() => { playMusic(mood, music.on, music.volume); localStorage.setItem(MUSIC_KEY, JSON.stringify(music)); }, [mood, music]);
  useEffect(() => () => playMusic(null, false), []);

  // Every change you can take back goes through here.
  const commit = (prev, next) => { setPast((p) => [...p, prev].slice(-UNDO_LIMIT)); setState(next); };
  const undo = () => {
    if (busy || !past.length) return;
    setState(past.at(-1)); setPast((p) => p.slice(0, -1)); setError(null);
  };
  // Buttons stage an action instead of playing it; `after` adjusts the state once its turn lands (e.g. takes a given gift out of the bag).
  const enqueue = (text, after) => setQueue((q) => (q.some((x) => x.text === text) ? q : [...q, { text, after }]));
  // Suggestions are added to your words in the box; nothing runs until Act (or Enter).
  const addToInput = (text) => {
    setInput((cur) => { const t = cur.trim(); return t ? `${t}${/[.!?]$/.test(t) ? "" : "."} ${text}` : text; });
    inputRef.current?.focus();
  };
  // Act: the staged actions plus what you typed, as one turn.
  const send = (extra = []) => {
    const items = [...queue, ...(input.trim() ? [{ text: input.trim() }] : []), ...extra];
    if (items.length && !busy) run(items);
  };

  // Sends every queued action at once, as one turn the story plays out in order. On an error they all stay queued.
  const run = async (items, opening = false) => {
    setBusy(true); setError(null); setView("story");
    abort.current = new AbortController();
    const text = items.length > 1 ? `I do all of these this turn, in order:\n${items.map((it, i) => `${i + 1}. ${it.text}`).join("\n")}` : items[0].text;
    try {
      const next = await runTurn(state, text, { signal: abort.current.signal, sleep: items.some((it) => it.sleep) });
      const cur = items.reduce((s, it) => (it.after ? it.after(s) : s), next);
      if (opening) setState(cur); else { commit(state, cur); setQueue([]); setInput(""); }
      setSelected(cur.location);
    } catch (e) {
      if (e?.name !== "AbortError") setError({ msg: e?.message || String(e), opening });
    } finally { setBusy(false); }
  };

  useEffect(() => { if (!state.log.length && !busy) run([{ text: null }], true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { logEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [state.log.length, busy]);
  // Number keys add a suggestion to your action and Ctrl+Z undoes, unless you're typing.
  useEffect(() => {
    const onKey = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.querySelector(".hs-modal")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); return undo(); }
      if (busy || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
      const o = state.options[Number(e.key) - 1];
      if (o) { e.preventDefault(); addToInput(o.text); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const st = state.stats;
  const rank = { acquaintance: 0, friend: 1, close: 2, special: 3, lover: 4 };
  const bonds = Object.entries(state.rel).sort(([a, x], [b, y]) => sortBy === "name" ? a.localeCompare(b)
    : sortBy === "recent" ? (state.met.indexOf(b) - state.met.indexOf(a)) || a.localeCompare(b)
    : sortBy === "closeness" ? rank[tierOf(y).id] - rank[tierOf(x).id] || y.affection - x.affection
    : y[sortBy] - x[sortBy]);
  const firstShown = Math.max(0, state.log.length - shown);
  return (
    <div className="hs-play" data-view={view}>
      <header className="hs-topbar">
        <img src={`${import.meta.env.BASE_URL}hs-logo.svg`} alt="" width="36" height="36" />
        <div className="hs-clock">
          <b><Icon name={SLOT_ICON[state.slot]} size={18} /> {timeText(state.minutes)} <small>{SLOTS[state.slot]}</small></b>
          <small>{clockText(state).split(" | ").slice(0, 2).join(" · ")}, {dateText(state)}{birthdaysOn(state).length > 0 && <span title={`Birthday: ${birthdaysOn(state).join(", ")}`}> <Icon name="cake" size={13} /></span>} · {state.location}</small>
        </div>
        <div className="hs-gauges">
          <Gauge icon="bolt" label="Energy" value={st.energy} warn={st.energy < 20}
            hint="Wears down as time passes; sleep restores it. Under 20 you're exhausted (gains with talents halved); at 0 you pass out." />
          <Gauge icon="pulse" label="Stress" value={st.stress} warn={st.stress >= 70}
            hint="Builds from staying up late and running on empty. At 70+ synergy gains are halved and pay drops 25%; at 100 you burn out." />
          <Gauge icon="star" label="Rep" value={st.reputation} />
          <div className="hs-funds" title="Funds"><Icon name="yen" size={16} /> ¥{st.funds.toLocaleString()}</div>
        </div>
        <div className="hs-top-actions">
          <button className="hs-icon-btn" onClick={() => setMusic((m) => ({ ...m, on: !m.on }))} aria-pressed={music.on}
            aria-label={music.on ? "Music on" : "Music off"} title={music.on ? `Music: ${MOOD_LABEL[mood]} (click to mute)` : "Music off"}><Icon name={music.on ? "music" : "mute"} /></button>
          {music.on && <input className="hs-volume" type="range" min="0" max="1" step="0.05" value={music.volume} aria-label="Music volume"
            onChange={(e) => setMusic((m) => ({ ...m, volume: Number(e.target.value) }))} />}
          <button className="hs-icon-btn" onClick={undo} disabled={busy || !past.length} aria-label="Undo" title="Undo (Ctrl+Z)"><Icon name="undo" /></button>
          <ThemeToggle theme={theme} setTheme={setTheme} />
          <button className="hs-icon-btn" onClick={onSettings} aria-label="AI Settings" title="AI Settings"><Icon name="gear" /></button>
          <button className="hs-icon-btn" onClick={onMenu} aria-label="Menu" title="Menu"><Icon name="menu" /></button>
        </div>
        {(st.energy < 20 || st.stress >= 70) && (
          <p className="hs-condition" role="status">
            {st.energy < 20 && <span><Icon name="bolt" size={14} /> Exhausted: gains with talents are halved. Rest or sleep.</span>}
            {st.stress >= 70 && <span><Icon name="pulse" size={14} /> Stressed: synergy gains halved, pay −25%. Unwind or sleep early.</span>}
          </p>
        )}
      </header>

      <main className="hs-story">
        {firstShown > 0 && <button className="hs-earlier" onClick={() => setShown((n) => n + 20)}>Show earlier ({firstShown})</button>}
        {state.log.slice(firstShown).map((e, j) => { const i = firstShown + j; return e.role === "gm" ? (
          <article key={i} className="hs-turn" style={{ "--loc-a": loc(e.place).bg[0], "--loc-b": loc(e.place).bg[1] }}>
            <div className="hs-stage">
              <span className="hs-stage-tag"><Icon name={loc(e.place).icon} size={14} /> {e.place} · {e.at}</span>
              <div className="hs-sprites" aria-hidden="true">
                {castIn(e.text).slice(0, 4).map((n) => {
                  const f = outfitOf(n, e.place, e.day);
                  return <img key={n} src={f.src} style={{ objectViewBox: f.crop }} alt="" title={n} loading="lazy" referrerPolicy="no-referrer" onClick={() => setProfile(n)} />;
                })}
              </div>
            </div>
            <div className="hs-narration"><ReactMarkdown>{e.text}</ReactMarkdown></div>
          </article>
        ) : <p key={i} className="hs-you">▶ {e.text}</p>; })}
        {busy && <p className="hs-thinking" aria-live="polite"><span className="hs-dots" aria-hidden="true" /> The story continues… <button onClick={() => abort.current?.abort()}>Cancel</button></p>}
        {error && <div className="hs-error" role="alert">{error.msg} <button onClick={onSettings}>AI Settings</button> <button onClick={() => (error.opening ? run([{ text: null }], true) : send())}>Retry</button></div>}
        <div ref={logEnd} />
        {state.log.length > 0 && (
          <section className="hs-compose" aria-label="What do you do?">
            {!busy && (
              <div className="hs-suggest">
                {state.options.map((o, i) => (
                  <button key={i} className="hs-chip" onClick={() => addToInput(o.text)} aria-label={`Add to your action: ${o.text}`} title={o.type}>
                    <kbd>{i + 1}</kbd> + {o.text}
                  </button>
                ))}
                {state.minutes >= EVENING && (
                  <button className="hs-chip hs-sleep" onClick={() => send([{ text: "I call it a day: I say my goodbyes, head home and go to sleep.", sleep: true }])}
                    title={state.minutes < 22 * 60 ? "Bed before midnight: a full night's sleep (more energy, less stress)" : "Head home and sleep"}>
                    <Icon name="bed" size={16} /> Call it a day
                  </button>
                )}
              </div>
            )}
            <form className="hs-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
              {queue.map((q) => (
                <div key={q.text} className="hs-staged">
                  <span><Icon name="sparkle" size={14} /> {q.text}</span>
                  <button type="button" className="hs-icon-btn" disabled={busy} onClick={() => setQueue((x) => x.filter((y) => y !== q))} aria-label={`Cancel "${q.text}"`} title="Cancel this action"><Icon name="close" size={14} /></button>
                </div>
              ))}
              <textarea ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} aria-label="Your action" rows={1} disabled={busy}
                placeholder={queue.length ? "Add anything else you say or do (optional), then Act…" : "What do you do? Type, or tap suggestions to combine them, then Act…"}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
              <button className="hs-primary" disabled={busy || (!input.trim() && !queue.length)}>{busy ? "Writing…" : "Act"}</button>
            </form>
          </section>
        )}
      </main>

      <aside className="hs-side">
        <div className="hs-tabs" role="tablist">
          {[["map", "map", "Map"], ["bonds", "heart", `Bonds (${Object.keys(state.rel).length})`], ["week", "calendar", "Week"], ["journal", "medal", "Journal"]].map(([id, icon, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}><Icon name={icon} size={16} /> {label}</button>
          ))}
        </div>
        {tab === "map" && (
          <div className="hs-tab-body">
            <TownMap state={state} selected={selected} onSelect={setSelected} />
            <PlaceCard key={selected} state={state} setState={(next) => commit(state, next)} place={selected} busy={busy} act={enqueue} onProfile={setProfile} />
          </div>
        )}
        {tab === "bonds" && (
          <div className="hs-tab-body">
            {bonds.length > 1 && (
              <label className="hs-sort">Sort by
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                  {Object.entries(SORTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
            )}
            {bonds.map(([n, r]) => (
              <button key={n} className="hs-bond" onClick={() => setProfile(n)} aria-label={`${n}, open profile`}>
                <Face name={n} size={48} />
                <span>
                  <b>{n} <span className={`hs-tier hs-tier-${tierOf(r).id}`}>{tierOf(r).label}{tendencyOf(r) && ` · ${tendencyOf(r).label}`}</span></b>
                  <small className="hs-muted">{r.status} · {state.where[n]?.place}</small>
                  <Gauge icon="heart" label="Affection" value={r.affection} />
                  <Gauge icon="link" label="Synergy" value={r.synergy} />
                </span>
              </button>
            ))}
            {!Object.keys(state.rel).length && <p className="hs-muted">No bonds yet. Go meet someone!</p>}
          </div>
        )}
        {tab === "week" && <div className="hs-tab-body"><WeekTab state={state} busy={busy} act={enqueue} /></div>}
        {tab === "journal" && <div className="hs-tab-body"><JournalTab state={state} onPlus={() => setPlus(true)} /></div>}
      </aside>
      <nav className="hs-bottom-nav" aria-label="Panels">
        {[["story", "book", "Story"], ["map", "map", "Map"], ["bonds", "heart", "Bonds"], ["week", "calendar", "Week"], ["journal", "medal", "Journal"]].map(([id, icon, label]) => {
          const on = id === "story" ? view === "story" : view === "side" && tab === id;
          return <button key={id} className={on ? "on" : ""} aria-pressed={on} onClick={() => { if (id === "story") setView("story"); else { setView("side"); setTab(id); } }}>
            <Icon name={icon} size={20} /><span>{label}</span>{id === "story" && queue.length > 0 && <em className="hs-badge">{queue.length}</em>}</button>;
        })}
      </nav>
      {profile && <Profile state={state} name={profile} busy={busy} act={enqueue} onClose={() => setProfile(null)} />}
      {plus && <NewGamePlus state={state} slot={slot} onStart={(next, n) => { setPlus(false); onNewGamePlus(next, n); }} onClose={() => setPlus(false)} />}
      {!busy && state.recap && <Recap recap={state.recap} onClose={() => setState({ ...state, recap: null })} />}
      {!busy && !state.recap && state.ending && !state.ending.seen && (
        <Ending state={state} onMenu={onMenu} onKeep={() => setState({ ...state, ending: { ...state.ending, seen: true } })}
          onPlus={() => { setState({ ...state, ending: { ...state.ending, seen: true } }); setPlus(true); }} />
      )}
    </div>
  );
}

// A gamepad drives the same controls: d-pad moves (between pins on the map, otherwise between buttons), A presses, B goes back.
function useGamepad() {
  useEffect(() => {
    let raf = 0;
    const prev = [];
    const ARROWS = { 12: "ArrowUp", 13: "ArrowDown", 14: "ArrowLeft", 15: "ArrowRight" };
    const press = (i) => {
      const el = document.activeElement;
      if (i === 0) return el?.click?.();
      if (i === 1) return window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      const key = ARROWS[i];
      if (!key) return;
      if (el?.closest?.(".hs-map")) return el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      const scope = document.querySelector(".hs-modal") || document.querySelector(".hs-root");
      const all = [...scope.querySelectorAll("button:not(:disabled), input, a[href]")].filter((b) => b.offsetParent);
      const step = key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1;
      all[(all.indexOf(el) + step + all.length) % all.length]?.focus();
    };
    const loop = () => {
      const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
      if (!pad) { raf = 0; return; }
      pad.buttons.forEach((b, i) => { if (b.pressed && !prev[i]) press(i); prev[i] = b.pressed; });
      raf = requestAnimationFrame(loop);
    };
    const start = () => { if (!raf) raf = requestAnimationFrame(loop); };
    window.addEventListener("gamepadconnected", start);
    start();
    return () => { window.removeEventListener("gamepadconnected", start); cancelAnimationFrame(raf); };
  }, []);
}

export default function HoloSimGame() {
  const [slot, setSlot] = useState(null);
  const [state, setState] = useState(null);
  const [screen, setScreen] = useState("menu");
  const [showSettings, setShowSettings] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [, setRefresh] = useState(0); // re-reads the slot list after a delete
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  useEffect(() => {
    document.title = "HoloSim: Virtual Heartbeats";
    // The site opens the One Piece game by default; point install ("Add to Home Screen") and the tab icon at HoloSim.
    const set = (sel, href) => document.querySelector(sel)?.setAttribute("href", import.meta.env.BASE_URL + href);
    set('link[rel="manifest"]', "holosim.webmanifest");
    set('link[rel="apple-touch-icon"]', "hs-icon-192.png");
    set('link[rel="icon"]', "hs-icon-192.png");
  }, []);
  useEffect(() => { localStorage.setItem(THEME_KEY, theme); }, [theme]);
  useGamepad();

  useEffect(() => {
    if (!state || !slot) return;
    try { localStorage.setItem(saveKey(slot), JSON.stringify(state)); setSaveError(""); } catch (e) { setSaveError(`Couldn't save: ${e.message}`); }
  }, [state, slot]);

  const startNew = (n, used) => {
    if (used && !confirm(`Start a new game in slot ${n}? The game saved there will be replaced.`)) return;
    setSlot(n); setScreen("new");
  };
  const startPlus = (next, n) => {
    if (readSave(n)?.log?.length && !confirm(`Start the New Game+ in slot ${n}? The game saved there will be replaced.`)) return;
    setSlot(n); setState(next);
  };
  const remove = (n) => {
    if (!confirm(`Delete the game in slot ${n}? This can't be undone.`)) return;
    localStorage.removeItem(saveKey(n));
    if (n === slot) { setSlot(null); setState(null); }
    setRefresh((x) => x + 1);
  };

  return (
    <div className="hs-root" data-theme={theme}>
      {screen === "menu" && (
        <div className="hs-card hs-menu">
          <div className="hs-menu-theme"><ThemeToggle theme={theme} setTheme={setTheme} /></div>
          <img className="hs-logo" src={`${import.meta.env.BASE_URL}hs-logo.svg`} alt="" width="112" height="112" />
          <h1>HoloSim<small>Virtual Heartbeats</small></h1>
          <p className="hs-muted">A sandbox dating &amp; agency sim in the hololive universe. Fan-made, unofficial; talent art © COVER Corp., shown from hololive's official site.</p>
          <div className="hs-slots">
            {SAVE_SLOTS.map((n) => {
              const s = n === slot && state ? state : readSave(n);
              const used = s?.log?.length > 0;
              return (
                <div key={n} className="hs-slot">
                  <div>
                    <b>Slot {n}</b>
                    <small className="hs-muted">{used ? `${s.player.name} · ${ROLES.find((r) => r.id === s.player.role)?.label} · ${clockText(s)}` : "Empty"}</small>
                  </div>
                  {used && <button className="hs-primary" onClick={() => { setSlot(n); setState(s); setScreen("play"); }}>Continue</button>}
                  <button onClick={() => startNew(n, used)}>New game</button>
                  {s && <button className="hs-icon-btn" onClick={() => remove(n)} aria-label={`Delete slot ${n}`} title="Delete"><Icon name="close" /></button>}
                </div>
              );
            })}
          </div>
          <button onClick={() => setShowSettings(true)}>AI Settings</button>
        </div>
      )}
      {screen === "new" && <NewGame onBack={() => setScreen("menu")} onStart={(s) => { setState(s); setScreen("play"); }} />}
      {screen === "play" && state && (
        <Play key={`${slot}-${state.ngPlus || 0}`} state={state} setState={setState} slot={slot} onNewGamePlus={startPlus} theme={theme} setTheme={setTheme}
          onMenu={() => setScreen("menu")} onSettings={() => setShowSettings(true)} />
      )}
      {saveError && <p className="hs-error" role="alert">{saveError}</p>}
      {showSettings && <AISettings onClose={() => setShowSettings(false)} />}
    </div>
  );
}
