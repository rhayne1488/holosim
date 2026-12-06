// Background music: short looping tunes generated with WebAudio, one per mood, so there are no audio files to load.
// The tune follows the situation (time of day, where you are, an event, a date at home) and fades between moods.
import { LOCATIONS } from "./data.js";

// Chords are semitones above the mood's root note (MIDI); four bars, then it loops.
const MOODS = {
  morning: { bpm: 96, root: 60, prog: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], wave: "triangle", arp: true },
  work: { bpm: 104, root: 62, prog: [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 17]], wave: "sine", arp: true },
  town: { bpm: 118, root: 65, prog: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], wave: "square", arp: true },
  evening: { bpm: 84, root: 57, prog: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]], wave: "triangle", arp: true },
  night: { bpm: 66, root: 57, prog: [[0, 3, 7, 10], [5, 8, 12, 15], [-2, 2, 5, 9], [3, 7, 10, 14]], wave: "sine", arp: false },
  home: { bpm: 74, root: 63, prog: [[0, 4, 7, 11], [9, 12, 16, 19], [2, 5, 9, 12], [7, 10, 14, 17]], wave: "sine", arp: true },
  romance: { bpm: 70, root: 58, prog: [[0, 4, 7, 11], [5, 9, 12, 16], [9, 12, 16, 19], [7, 11, 14, 17]], wave: "triangle", arp: false },
  event: { bpm: 128, root: 64, prog: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], wave: "square", arp: true },
};
export const MOOD_LABEL = { morning: "Morning", work: "At work", town: "Out in town", evening: "Evening", night: "Late night", home: "At home", romance: "Romance", event: "Event" };

export function moodOf(s) {
  const here = Object.keys(s.where || {}).filter((n) => s.where[n].place === s.location);
  if ((s.event && s.event.place === s.location) || (s.happening?.place === s.location && s.slot < 3)) return "event";
  if (here.some((n) => s.rel?.[n]?.lover || (s.location === "Your Apartment" && s.rel?.[n]?.affection >= 60))) return "romance";
  if (s.location === "Your Apartment") return s.slot === 3 ? "night" : "home";
  if (s.slot === 3) return "night";
  if (s.slot === 2) return "evening";
  if (LOCATIONS[s.location]?.area === "hololive HQ") return s.slot === 0 ? "morning" : "work";
  return "town";
}

let ctx, master, bus, timer, mood = null, want = null, nextTime = 0, step = 0; // want: the mood being faded to
const freq = (m) => 440 * 2 ** ((m - 69) / 12);

function note(midi, t, len, gain, wave) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = wave; o.frequency.value = freq(midi);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(bus); o.start(t); o.stop(t + len + 0.05);
}

// Schedules the next few eighth notes ahead of time (a lookahead scheduler), so timing stays steady.
function tick() {
  const m = MOODS[mood], eighth = 60 / m.bpm / 2;
  while (nextTime < ctx.currentTime + 0.25) {
    const chord = m.prog[Math.floor(step / 8) % 4], i = step % 8;
    if (i === 0) {
      for (const n of chord) note(m.root + n, nextTime, eighth * 8, 0.045, "sine");
      note(m.root - 12 + chord[0], nextTime, eighth * 4, 0.12, "triangle");
    }
    if (i === 4) note(m.root - 12 + chord[0], nextTime, eighth * 3, 0.09, "triangle");
    if (m.arp) note(m.root + 12 + chord[i % chord.length], nextTime, eighth * 1.5, m.wave === "square" ? 0.018 : 0.035, m.wave);
    if (Math.random() < (i % 2 ? 0.12 : 0.3)) note(m.root + 24 + chord[Math.floor(Math.random() * chord.length)], nextTime, eighth * 2.5, 0.03, "sine");
    nextTime += eighth; step++;
  }
}

function setup() {
  ctx = new AudioContext();
  master = ctx.createGain(); master.gain.value = 0;
  const soft = ctx.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 2400;
  const echo = ctx.createDelay(); echo.delayTime.value = 0.32;
  const fb = ctx.createGain(); fb.gain.value = 0.25;
  bus = ctx.createGain();
  bus.connect(soft); soft.connect(master); soft.connect(echo); echo.connect(fb); fb.connect(echo); fb.connect(master);
  master.connect(ctx.destination);
  // Browsers only start audio after the player touches the page.
  const wake = () => ctx.resume();
  for (const e of ["pointerdown", "keydown"]) window.addEventListener(e, wake, { once: true });
}

// Call on every change: plays `next` mood at `volume` (0-1), or stops when `on` is false.
export function playMusic(next, on, volume) {
  if (!on) {
    if (ctx) { master.gain.setTargetAtTime(0, ctx.currentTime, 0.2); clearInterval(timer); mood = want = null; }
    return;
  }
  if (!ctx) setup();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  if (next !== (want ?? mood)) {
    // Fade out, switch tune, fade back in.
    const playing = mood !== null;
    want = next;
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    clearInterval(timer);
    setTimeout(() => {
      if (want !== next) return; // switched again (or stopped) during the fade
      mood = next; want = null; step = 0; nextTime = ctx.currentTime + 0.05;
      master.gain.setTargetAtTime(volume, ctx.currentTime, 0.4);
      timer = setInterval(tick, 80);
    }, playing ? 500 : 0);
    return;
  }
  if (want) return; // mid-fade: the new tune comes in at its own volume
  master.gain.setTargetAtTime(volume, ctx.currentTime, 0.1);
}
