// Every sound in the game is synthesized on the fly with the Web Audio API:
// oscillators and filtered noise shaped by short envelopes. There are no audio
// files to download, cache or license.
//
// Browsers only allow audio after the first click or key press, so the
// AudioContext is created then (initSound wires that up). Until it exists,
// play() quietly does nothing.

import { useEffect } from "react";
import { useSoundStore } from "../store/soundStore.js";

export type SoundName =
  | "select"
  | "dig"
  | "deadEnd"
  | "rockfall"
  | "broke"
  | "repaired"
  | "map"
  | "pass"
  | "yourTurn"
  | "tick"
  | "error"
  | "goalStone"
  | "goalGold"
  | "roundWin"
  | "roundLose"
  | "join"
  | "leave"
  | "start"
  | "takeover";

const MASTER_VOLUME = 0.6;
const AMBIENCE_VOLUME = 0.5;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

type Envelope = { at?: number; dur: number; gain?: number; attack?: number };

// A shaped oscillator note, optionally gliding to `to` Hz.
function tone(o: Envelope & { freq: number; to?: number; type?: OscillatorType }) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + (o.at ?? 0);
  const osc = ctx.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  osc.connect(envelope(t, o)).connect(master);
  osc.start(t);
  osc.stop(t + o.dur + 0.05);
}

// A burst of filtered white noise, optionally sweeping the filter to `to` Hz.
function noise(
  o: Envelope & { freq: number; to?: number; filter?: BiquadFilterType; q?: number },
  out: AudioNode | null = master,
) {
  if (!ctx || !noiseBuffer || !out) return;
  const t = ctx.currentTime + (o.at ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = o.filter ?? "lowpass";
  filter.Q.value = o.q ?? 1;
  filter.frequency.setValueAtTime(o.freq, t);
  if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  src.connect(filter).connect(envelope(t, o)).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + o.dur + 0.05);
}

function envelope(t: number, o: Envelope): GainNode {
  const g = ctx!.createGain();
  const attack = o.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.2, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(o.dur, attack + 0.01));
  return g;
}

const arpeggio = (notes: number[], step: number, last: number, type: OscillatorType) =>
  notes.forEach((freq, i) =>
    tone({
      freq,
      at: i * step,
      dur: i === notes.length - 1 ? last : step * 1.5,
      gain: 0.15,
      type,
    }),
  );

const SOUNDS: Record<SoundName, () => void> = {
  select: () => tone({ freq: 660, dur: 0.06, gain: 0.1, type: "triangle" }),
  dig: () => {
    noise({ freq: 1200, to: 250, dur: 0.22, gain: 0.5 });
    noise({ freq: 3000, filter: "highpass", dur: 0.03, gain: 0.1 });
    tone({ freq: 140, to: 55, dur: 0.18, gain: 0.35 });
  },
  deadEnd: () => {
    SOUNDS.dig();
    tone({ freq: 200, to: 110, at: 0.06, dur: 0.3, gain: 0.14, type: "triangle" });
  },
  rockfall: () => {
    noise({ freq: 500, to: 120, dur: 1.1, gain: 0.6, attack: 0.02 });
    tone({ freq: 70, to: 38, dur: 0.6, gain: 0.4 });
    for (let i = 0; i < 7; i++)
      noise({
        freq: 1500 + Math.random() * 2000,
        filter: "bandpass",
        q: 4,
        at: 0.05 + i * 0.1 + Math.random() * 0.05,
        dur: 0.05,
        gain: 0.25,
      });
  },
  broke: () => {
    noise({ freq: 2000, filter: "highpass", dur: 0.07, gain: 0.45 });
    noise({ freq: 900, filter: "bandpass", at: 0.04, dur: 0.15, gain: 0.2 });
    tone({ freq: 420, to: 90, dur: 0.22, gain: 0.1, type: "square" });
  },
  repaired: () => {
    for (let i = 0; i < 3; i++) {
      tone({ freq: 1600 + i * 150, at: i * 0.09, dur: 0.14, gain: 0.12 });
      tone({ freq: 2600 + i * 200, at: i * 0.09, dur: 0.1, gain: 0.04 });
    }
  },
  map: () => {
    noise({ freq: 2500, filter: "bandpass", q: 0.7, dur: 0.12, gain: 0.22 });
    noise({ freq: 3500, filter: "bandpass", q: 0.7, at: 0.1, dur: 0.16, gain: 0.18 });
  },
  pass: () =>
    noise({ freq: 1400, to: 500, filter: "bandpass", dur: 0.22, gain: 0.2, attack: 0.03 }),
  yourTurn: () => {
    tone({ freq: 880, dur: 0.7, gain: 0.16 });
    tone({ freq: 2429, dur: 0.3, gain: 0.03 });
    tone({ freq: 1318.5, at: 0.14, dur: 0.9, gain: 0.16 });
    tone({ freq: 3639, at: 0.14, dur: 0.35, gain: 0.03 });
  },
  tick: () => tone({ freq: 1500, dur: 0.025, gain: 0.05, type: "square" }),
  error: () => {
    tone({ freq: 196, dur: 0.1, gain: 0.07, type: "square" });
    tone({ freq: 147, at: 0.1, dur: 0.16, gain: 0.07, type: "square" });
  },
  goalStone: () => {
    tone({ freq: 110, to: 60, dur: 0.45, gain: 0.35 });
    noise({ freq: 400, dur: 0.35, gain: 0.3 });
  },
  goalGold: () => {
    [1046.5, 1318.5, 1568, 2093].forEach((freq, i) => {
      tone({ freq, at: i * 0.07, dur: 0.6, gain: 0.13 });
      tone({ freq: freq * 2, at: i * 0.07, dur: 0.25, gain: 0.03, type: "triangle" });
    });
    noise({ freq: 6000, filter: "highpass", dur: 0.5, gain: 0.05, attack: 0.05 });
  },
  roundWin: () => arpeggio([523.25, 659.25, 783.99, 1046.5], 0.12, 0.6, "triangle"),
  roundLose: () => arpeggio([392, 329.63, 261.63, 196], 0.16, 0.7, "triangle"),
  join: () => tone({ freq: 440, to: 880, dur: 0.12, gain: 0.14 }),
  leave: () => tone({ freq: 660, to: 330, dur: 0.14, gain: 0.11 }),
  start: () => {
    arpeggio([392, 523.25, 659.25], 0.1, 0.2, "triangle");
    for (const freq of [523.25, 659.25, 783.99])
      tone({ freq, at: 0.3, dur: 0.9, gain: 0.07, type: "triangle" });
  },
  takeover: () => {
    tone({ freq: 330, dur: 0.12, gain: 0.1, type: "triangle" });
    tone({ freq: 247, at: 0.12, dur: 0.18, gain: 0.1, type: "triangle" });
  },
};

export function play(name: SoundName) {
  if (!ctx || ctx.state !== "running" || useSoundStore.getState().muted) return;
  SOUNDS[name]();
}

// ── Campfire ambience: low rumble plus random crackles ──────────────────────

let ambienceWanted = 0;
let ambience: { stop: () => void } | null = null;

function startAmbience() {
  if (!ctx || !master || !noiseBuffer || ambience) return;
  const bus = ctx.createGain();
  bus.gain.value = AMBIENCE_VOLUME;
  bus.connect(master);

  const rumble = ctx.createBufferSource();
  rumble.buffer = noiseBuffer;
  rumble.loop = true;
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = 260;
  const rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0.06;
  rumble.connect(low).connect(rumbleGain).connect(bus);
  rumble.start();

  let timer = 0;
  const crackle = () => {
    noise(
      {
        freq: 1500 + Math.random() * 3500,
        filter: "highpass",
        dur: 0.01 + Math.random() * 0.03,
        gain: 0.02 + Math.random() * 0.12,
        attack: 0.002,
      },
      bus,
    );
    timer = window.setTimeout(crackle, 40 + Math.random() * 260);
  };
  crackle();

  ambience = {
    stop: () => {
      window.clearTimeout(timer);
      rumble.stop();
      bus.disconnect();
    },
  };
}

// Plays the campfire while a page that shows it is mounted.
export function useAmbience() {
  useEffect(() => {
    ambienceWanted++;
    startAmbience();
    return () => {
      ambienceWanted--;
      if (ambienceWanted === 0) {
        ambience?.stop();
        ambience = null;
      }
    };
  }, []);
}

// ── Setup ───────────────────────────────────────────────────────────────────

function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = useSoundStore.getState().muted ? 0 : MASTER_VOLUME;
    master.connect(ctx.destination);

    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  void ctx.resume();
  if (ambienceWanted > 0) startAmbience();
}

let initialized = false;

// Call once at start-up.
export function initSound() {
  if (initialized || typeof window === "undefined" || !("AudioContext" in window)) return;
  initialized = true;

  window.addEventListener("pointerdown", unlock, { once: true, capture: true });
  window.addEventListener("keydown", unlock, { once: true, capture: true });

  // M mutes and unmutes anywhere except while typing.
  window.addEventListener("keydown", (e) => {
    if (e.key !== "m" && e.key !== "M") return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
    useSoundStore.getState().toggleMuted();
  });

  useSoundStore.subscribe((s) => {
    if (ctx && master)
      master.gain.setTargetAtTime(s.muted ? 0 : MASTER_VOLUME, ctx.currentTime, 0.02);
  });

  // No campfire crackling from a background tab.
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else void ctx.resume();
  });
}
