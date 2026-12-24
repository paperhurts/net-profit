/**
 * Ambience: waves, gulls, a calm pad, wind chimes near shore, dolphins
 * chirping when a pod is close, and the whales singing in the far water. All procedural, on one bus that ducks under
 * every cue so nothing cute gets stepped on. Designed with the cues in mind:
 * the dolphin whistle lives around 1.4 to 2.4 kHz and ends on C7 and D7, so
 * the pad is rooted on F and nothing here sits in that band for long.
 *
 * The pure helpers at the top are unit-tested; the Ambience class owns the
 * Web Audio graph and is exercised by the browser smoke run.
 *
 * Tuned 2026-09-18: the first mix was only ever heard on a phone, whose
 * speaker cannot play the pad's 87 Hz root, so on a desktop the pad read as an
 * engine hum and masked the swell. The pad went up an octave and down by
 * half, and the surf came in: the mid wash that says water on any speaker.
 */
import type { Phase } from '../world/daycycle';
import { isAsleep } from './sfx';

/* ---------- pure helpers ---------- */

/** Cues push the ambience down by this much, recovering over DUCK_TIME seconds. */
export const DUCK_DEPTH = 0.4;
export const DUCK_TIME = 0.5;

/** Bus gain multiplier given seconds since the last cue. */
export function duckGain(sinceCue: number): number {
  return 1 - DUCK_DEPTH * Math.max(0, 1 - sinceCue / DUCK_TIME);
}

export type WaveMix = {
  /** Level of the low swell, 0..1. */
  swell: number;
  /** Level of the bright wake hiss, 0..1. */
  hiss: number;
  /** Level of the surf, the mid wash that crests with each swell, always on, 0..1. */
  surf: number;
  /** Low-pass cutoff for the swell in Hz. */
  cutoff: number;
  /** Seconds per swell; short and shallow inside the dock ring. */
  period: number;
  /** How deep the swell breathes, 0..1. */
  depth: number;
};

/**
 * speedRatio is boat speed over top speed; dockness 0..1 is the dock view; dark 0..1 is night;
 * deepness 0..1 is how far out past the buoys, where the swell breathes deeper and lower and the
 * surf is louder. The period stays put: sliding it while sailing would flutter the swell's phase.
 */
export function waveMix(speedRatio: number, dockness: number, dark: number, deepness = 0): WaveMix {
  const s = Math.min(1, Math.max(0, speedRatio));
  const k = Math.min(1, Math.max(0, dockness));
  const n = Math.min(1, Math.max(0, dark));
  const d = Math.min(1, Math.max(0, deepness));
  return {
    swell: (1 - k * 0.6) * (1 - n * 0.4),
    hiss: s ** 1.5 * 0.8 * (1 - k),
    surf: (1 - k * 0.5) * (1 - n * 0.25) * (1 + d * 0.25),
    cutoff: 700 * (1 - n * 0.35) * (1 - d * 0.25),
    period: 7 - 4 * k,
    depth: 0.6 - 0.3 * k + 0.3 * d,
  };
}

/** Where the swell is in its breath, 0..1, for a time and period. */
export function swellPhase(t: number, period: number): number {
  return 0.5 + 0.5 * Math.sin((Math.PI * 2 * t) / period);
}

/** Wind chimes fade in over the last CHIME_RANGE units to the shore or pier. */
/** The surf's gain at the crest; brown noise is thin up there, so this is above one. */
export const SURF_LEVEL = 1.5;
/** The surf's band sweeps from here up by SURF_SWEEP as a swell crests; all of it under the dolphin whistle. */
export const SURF_BASE = 650;
export const SURF_SWEEP = 450;

export const CHIME_RANGE = 400;

export function chimeLevel(distToShore: number): number {
  return Math.min(1, Math.max(0, 1 - distToShore / CHIME_RANGE));
}

/** F pentatonic, three octaves up, for the chimes. */
export const CHIME_NOTES = [1396.9, 1568, 1760, 2093, 2349.3, 2793.8] as const;

/**
 * The pad's notes per phase: F3, C4, F4, with an A4 at dawn and dusk and two notes at night. Near the mermaids
 * singing, their own chord takes over.
 */
export function padNotes(phase: Phase, mermaids = 0, sirens = 0): number[] {
  const F3 = 174.61;
  const C4 = 261.63;
  const F4 = 349.23;
  const A4 = 440;
  if (sirens > MER_TAKEOVER) return [...SIREN_CHORD];
  if (mermaids > MER_TAKEOVER) return [...MER_CHORD];
  if (phase === 'Night') return [F3, C4];
  if (phase === 'Dawn' || phase === 'Dusk') return [F3, C4, F4, A4];
  return [F3, C4, F4];
}

/** Stereo position for something dx, dy from the boat in world units: screen-x leaning. */
export function panFor(dx: number, dy: number): number {
  return Math.min(1, Math.max(-1, (dx - dy) / 400));
}

/** Seconds until the next gull cry: five to twelve. */
export function nextGullCry(r: () => number): number {
  return 5 + r() * 7;
}

/** Seconds until the next dolphin chirp: four to ten. */
export function nextChirp(r: () => number): number {
  return 4 + r() * 6;
}

/** Dolphins chirp when a pod is within this many units. */
export const CHIRP_RANGE = 350;
/** No chirps this long after the escort whistle; that moment is the whistle's. */
export const CHIRP_HOLD_AFTER_WHISTLE = 2;

/** Whales are heard from this far by day, and this far at night, when the song carries. */
export const WHALE_EARSHOT: readonly [number, number] = [1400, 2300];

export function whaleEarshot(dark: number): number {
  const n = Math.min(1, Math.max(0, dark));
  return WHALE_EARSHOT[0] + (WHALE_EARSHOT[1] - WHALE_EARSHOT[0]) * n;
}

/** How loud a whale this far off is, 0..1: full within a third of earshot, nothing at its edge. */
export function whaleLevel(dist: number, dark: number): number {
  const e = whaleEarshot(dark);
  return Math.min(1, Math.max(0, (e - dist) / (e * (2 / 3))));
}

/** Seconds until the mother's next phrase: fourteen to twenty-six. */
export function nextWhaleSong(r: () => number): number {
  return 14 + r() * 12;
}

/** One slide of a whale's voice: from, to, seconds. */
export type Glide = readonly [from: number, to: number, seconds: number];
/** One partial of a voice: a multiple of the sung pitch, and how loud. */
export type Overtone = readonly [mult: number, amp: number];
export type WhaleVoice = {
  band: readonly [number, number];
  overtones: readonly Overtone[];
  /** How long a glide lasts: floor and spread, seconds. */
  glide: readonly [number, number];
};

/**
 * The mother sings low and long, the calf higher and shorter. The overtones are what a phone
 * speaker can play of a note it cannot; every partial of both stays under the dolphin whistle's
 * band, which starts at 1.4 kHz, and a test holds them to it.
 */
export const MOTHER_VOICE: WhaleVoice = {
  band: [110, 420],
  overtones: [
    [1, 1],
    [2, 0.4],
    [3, 0.12],
  ],
  glide: [1.1, 1.5],
};
export const CALF_VOICE: WhaleVoice = {
  band: [260, 620],
  overtones: [
    [1, 1],
    [2, 0.2],
  ],
  glide: [0.6, 0.8],
};
/** The breath between two glides of a phrase. */
export const GLIDE_GAP = 0.3;

/** A phrase: two to four glides wandering inside the voice's band, each starting near where the last ended. */
export function whalePhrase(r: () => number, voice: WhaleVoice): Glide[] {
  const [lo, hi] = voice.band;
  const n = 2 + Math.floor(r() * 3);
  const out: Glide[] = [];
  let f = lo + r() * (hi - lo);
  for (let i = 0; i < n; i++) {
    const to = lo + r() * (hi - lo);
    out.push([f, to, voice.glide[0] + r() * voice.glide[1]]);
    f = Math.min(hi, Math.max(lo, to * (0.92 + r() * 0.16)));
  }
  return out;
}

export function phraseSeconds(phrase: readonly Glide[]): number {
  return phrase.reduce((s, g) => s + g[2] + GLIDE_GAP, 0);
}

/* ---------- the mermaids, off island 2 ---------- */

/**
 * Their song's four notes, low to high: F4, G4, A4 and C5, in the pad's key. Their shells, when they teach you the
 * song, sing the same four.
 */
export const MER_NOTES: readonly number[] = [349.23, 392, 440, 523.25];
/** The pad while they sing: an F major seventh, F3 A3 C4 E4, dreamier than the sea's own chord. */
export const MER_CHORD: readonly number[] = [174.61, 220, 261.63, 329.63];
/** Their song takes over the pad this near them (their presence, 0..1). */
export const MER_TAKEOVER = 0.3;
/**
 * The sirens' four notes, after midnight on the same rocks: D4, F4, A4 and C sharp 5, a minor key with its sharp
 * leading note, eerie where the mermaids' is sweet. Under the dolphin whistle's band with their octave too.
 */
export const SIREN_NOTES: readonly number[] = [293.66, 349.23, 440, 554.37];
/** The pad while they sing: D3 F3 A3 C sharp 4, the same unsettled chord. */
export const SIREN_CHORD: readonly number[] = [146.83, 174.61, 220, 277.18];
/** Their voice: the sung note and a soft octave, both under the dolphin whistle's band, as the whales' are. */
export const MER_VOICE: readonly Overtone[] = [
  [1, 1],
  [2, 0.18],
];
/** A slow vibrato on every note: this fast, and this wide as a share of the pitch. */
export const MER_VIBRATO: readonly [hz: number, depth: number] = [5.2, 0.012];

/* ---------- songbirds, by island 10's pond ---------- */

/** One note of a song: from this pitch to that, over so long, then a gap. */
export type Chirp = readonly [from: number, to: number, seconds: number, gap: number];

/**
 * A songbird's phrase, by kind: 0 a cardinal's "cheer cheer cheer", clear whistles sliding down; 1 a bluebird's soft
 * warble, up and down; 2 a goldfinch's quick "po-ta-to-chip", rising. r varies it a little each time.
 */
export function songPhrase(kind: number, r: () => number): Chirp[] {
  const lift = 1 + (r() - 0.5) * 0.12;
  if (kind === 0) {
    const n = 3 + Math.floor(r() * 2);
    return Array.from(
      { length: n },
      (_, i) => [3300 * lift, 2200 * lift, 0.15, i === n - 1 ? 0 : 0.07] as const,
    );
  }
  if (kind === 1)
    return [
      [1900 * lift, 2400 * lift, 0.12, 0.04],
      [2400 * lift, 2000 * lift, 0.14, 0.05],
      [2100 * lift, 2600 * lift, 0.16, 0],
    ];
  return [
    [2600 * lift, 2900 * lift, 0.05, 0.05],
    [2800 * lift, 3100 * lift, 0.05, 0.05],
    [3000 * lift, 3300 * lift, 0.05, 0.05],
    [3200 * lift, 3600 * lift, 0.09, 0],
  ];
}

/** Seconds a phrase takes. */
export function songSeconds(phrase: readonly Chirp[]): number {
  return phrase.reduce((s, c) => s + c[2] + c[3], 0);
}

/* ---------- the bus ---------- */

export type PodSound = { dx: number; dy: number; dist: number; escort: boolean };

export type Snapshot = {
  /** Play at all: the trip has started and sound is on. */
  on: boolean;
  /** Game time in seconds. */
  t: number;
  speedRatio: number;
  dockness: number;
  dark: number;
  /** How far out past the buoys, 0..1. */
  deepness?: number;
  /** How strong a storm is where the boat is, 0..1: the swell builds and the pad fades out. */
  storm?: number;
  phase: Phase;
  /** Distance from the boat to the nearest bit of shore or pier. */
  shoreDist: number;
  /** Awake gulls near enough to be heard, as (dx, dy) from the boat. */
  gulls: { dx: number; dy: number }[];
  pods: PodSound[];
  /** The whales from the boat, mother first, then calf. */
  whales: { dx: number; dy: number; dist: number }[];
  /** Seconds since the escort whistle last played. */
  sinceWhistle: number;
  /** How much the mermaids' song fills the sea here, 0..1: their chord takes over the pad. */
  mermaids?: number;
  /** And the sirens', after midnight. */
  sirens?: number;
};

function brownNoise(ctx: AudioContext, seconds: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
  }
  return buf;
}

export class Ambience {
  private readonly ctx: AudioContext;
  private readonly master: GainNode;
  private readonly swellGain: GainNode;
  private readonly swellFilter: BiquadFilterNode;
  private readonly hissGain: GainNode;
  private readonly surfGain: GainNode;
  private readonly surfFilter: BiquadFilterNode;
  private readonly padGain: GainNode;
  private readonly padOscs: OscillatorNode[] = [];
  private padTarget: number[] = [];
  private readonly r: () => number;
  private sinceCue = 10;
  private gullTimer: number;
  private chirpTimer: number;
  private whaleTimer: number;
  private calfDue = 0;
  private readonly whaleBus: GainNode;
  private level = 0;

  constructor(ctx: AudioContext, destination: AudioNode, r: () => number = Math.random) {
    this.ctx = ctx;
    this.r = r;
    this.gullTimer = nextGullCry(r);
    this.chirpTimer = nextChirp(r);
    this.whaleTimer = nextWhaleSong(r);

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(destination);

    // The whales' echo: one shared delay loop, so a song's own nodes can go when it ends.
    this.whaleBus = ctx.createGain();
    this.whaleBus.connect(this.master);
    const echo = ctx.createDelay(1);
    echo.delayTime.value = 0.42;
    const echoBack = ctx.createGain();
    echoBack.gain.value = 0.36;
    this.whaleBus.connect(echo);
    echo.connect(echoBack).connect(echo);
    echo.connect(this.master);

    // Waves: one brown-noise loop through three paths: the low swell, the surf and the wake hiss.
    const noise = ctx.createBufferSource();
    noise.buffer = brownNoise(ctx, 3);
    noise.loop = true;
    this.swellFilter = ctx.createBiquadFilter();
    this.swellFilter.type = 'lowpass';
    this.swellFilter.frequency.value = 700;
    this.swellGain = ctx.createGain();
    this.swellGain.gain.value = 0;
    noise.connect(this.swellFilter).connect(this.swellGain).connect(this.master);
    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'bandpass';
    hissFilter.frequency.value = 1500;
    hissFilter.Q.value = 0.7;
    this.hissGain = ctx.createGain();
    this.hissGain.gain.value = 0;
    noise.connect(hissFilter).connect(this.hissGain).connect(this.master);
    this.surfFilter = ctx.createBiquadFilter();
    this.surfFilter.type = 'bandpass';
    this.surfFilter.frequency.value = SURF_BASE;
    this.surfFilter.Q.value = 0.9;
    // Two lids on the surf in series, so the wash stays under the dolphin whistle's band.
    const surfLid = ctx.createBiquadFilter();
    surfLid.type = 'lowpass';
    surfLid.frequency.value = 1250;
    surfLid.Q.value = 0.7;
    const surfLid2 = ctx.createBiquadFilter();
    surfLid2.type = 'lowpass';
    surfLid2.frequency.value = 1250;
    surfLid2.Q.value = 0.7;
    this.surfGain = ctx.createGain();
    this.surfGain.gain.value = 0;
    noise
      .connect(this.surfFilter)
      .connect(surfLid)
      .connect(surfLid2)
      .connect(this.surfGain)
      .connect(this.master);
    noise.start();

    // The pad: four detuned triangles under a low-pass; notes come from padNotes.
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 800;
    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0;
    padFilter.connect(this.padGain).connect(this.master);
    for (let i = 0; i < 4; i++) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = 174.61;
      o.detune.value = (i - 1.5) * 6;
      const g = ctx.createGain();
      g.gain.value = 0;
      o.connect(g).connect(padFilter);
      o.start();
      this.padOscs.push(o);
      this.padVoiceGains.push(g);
    }
  }

  private readonly padVoiceGains: GainNode[] = [];

  /** Called by the sound module whenever a cue plays. */
  duck(): void {
    this.sinceCue = 0;
  }

  update(dt: number, s: Snapshot): void {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.sinceCue += dt;
    const target = s.on ? 0.22 * duckGain(this.sinceCue) : 0;
    this.level += (target - this.level) * Math.min(1, dt * 4);
    this.master.gain.setTargetAtTime(this.level, now, 0.05);

    // Waves.
    const w = waveMix(s.speedRatio, s.dockness, s.dark, s.deepness);
    const st = Math.max(0, Math.min(1, s.storm ?? 0));
    const breath = 1 - w.depth + w.depth * swellPhase(s.t, w.period);
    this.swellGain.gain.setTargetAtTime(0.4 * w.swell * breath * (1 + 0.7 * st), now, 0.1);
    this.swellFilter.frequency.setTargetAtTime(w.cutoff * (0.8 + 0.4 * breath), now, 0.2);
    this.hissGain.gain.setTargetAtTime(0.35 * w.hiss, now, 0.15);
    const crest = swellPhase(s.t, w.period) ** 2;
    this.surfGain.gain.setTargetAtTime(
      SURF_LEVEL * w.surf * (0.2 + 0.8 * crest) * (1 + 0.4 * st),
      now,
      0.12,
    );
    this.surfFilter.frequency.setTargetAtTime(SURF_BASE + SURF_SWEEP * crest, now, 0.2);

    // The pad: fade voices to the chord for the phase, with a slow chorus.
    const mer = Math.max(0, Math.min(1, Math.max(s.mermaids ?? 0, s.sirens ?? 0)));
    const notes = padNotes(s.phase, s.mermaids ?? 0, s.sirens ?? 0);
    this.padGain.gain.setTargetAtTime(
      0.08 * (1 - s.dark * 0.3) * (1 - st) * (1 + 0.6 * mer),
      now,
      0.5,
    );
    this.padOscs.forEach((o, i) => {
      const f = notes[i];
      const g = this.padVoiceGains[i];
      if (!g) return;
      if (f !== undefined) {
        if (this.padTarget[i] !== f) {
          o.frequency.setTargetAtTime(f, now, 1.5);
          this.padTarget[i] = f;
        }
        g.gain.setTargetAtTime(0.25, now, 1.2);
        o.detune.setTargetAtTime((i - 1.5) * 6 + Math.sin(s.t * 0.37 + i) * 4, now, 0.3);
      } else {
        g.gain.setTargetAtTime(0, now, 1.2);
      }
    });

    if (!s.on) return;

    // Wind chimes near shore: sparse, quiet, panned toward the island.
    const chime = chimeLevel(s.shoreDist);
    if (chime > 0 && this.r() < dt * 0.5 * chime) {
      const note = CHIME_NOTES[Math.floor(this.r() * CHIME_NOTES.length)] ?? 1396.9;
      this.chime(note, 0.05 * chime, (this.r() - 0.5) * 0.8);
    }

    // Gulls: one cry at a time, only from birds that are around and awake.
    this.gullTimer -= dt;
    if (this.gullTimer <= 0) {
      this.gullTimer = nextGullCry(this.r);
      if (s.gulls.length > 0 && s.dark < 0.5 && s.sinceWhistle > CHIRP_HOLD_AFTER_WHISTLE) {
        const g = s.gulls[Math.floor(this.r() * s.gulls.length)];
        if (g) this.gullCry(panFor(g.dx, g.dy), 1 + Math.floor(this.r() * 3));
      }
    }

    // Dolphins: a soft chirp now and then from a pod that is close.
    this.chirpTimer -= dt;
    if (this.chirpTimer <= 0) {
      this.chirpTimer = nextChirp(this.r);
      const near = s.pods.filter((p) => p.dist < CHIRP_RANGE);
      if (near.length > 0 && s.sinceWhistle > CHIRP_HOLD_AFTER_WHISTLE) {
        const p = near[Math.floor(this.r() * near.length)];
        if (p) this.chirp(panFor(p.dx, p.dy), p.escort && this.r() < 0.4);
      }
    }

    // Whales: the mother sings a phrase now and then when she is in earshot, and the calf answers higher.
    if (this.calfDue > 0) {
      this.calfDue -= dt;
      const c = s.whales[1];
      if (this.calfDue <= 0 && c) {
        const lv = whaleLevel(c.dist, s.dark);
        if (lv > 0)
          this.whaleSong(
            whalePhrase(this.r, CALF_VOICE),
            CALF_VOICE,
            panFor(c.dx, c.dy),
            0.09 * lv,
          );
      }
    }
    this.whaleTimer -= dt;
    if (this.whaleTimer <= 0) {
      this.whaleTimer = nextWhaleSong(this.r);
      const m = s.whales[0];
      const lv = m ? whaleLevel(m.dist, s.dark) : 0;
      if (m && lv > 0 && s.sinceWhistle > CHIRP_HOLD_AFTER_WHISTLE) {
        const phrase = whalePhrase(this.r, MOTHER_VOICE);
        this.whaleSong(phrase, MOTHER_VOICE, panFor(m.dx, m.dy), 0.14 * lv);
        this.calfDue = phraseSeconds(phrase) + 0.8 + this.r() * 1.4;
      }
    }
  }

  private voice(pan: number): { g: GainNode; p: StereoPannerNode; t: number } {
    const g = this.ctx.createGain();
    g.gain.value = 0.0001;
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(this.master);
    return { g, p, t: this.ctx.currentTime };
  }

  /**
   * Unplug a call's nodes once the last of its notes has ended. Safari keeps any node still
   * connected, and runs it on every block of sound, for good: gulls every few seconds for an hour
   * add up to thousands of them, enough to weigh down a phone.
   */
  private release(last: OscillatorNode, nodes: readonly AudioNode[]): void {
    last.onended = () => {
      for (const n of nodes) n.disconnect();
    };
  }

  /** A bell: a sine with one bright partial, long decay. */
  private chime(f: number, vol: number, pan: number): void {
    const { g, p, t } = this.voice(pan);
    const made: AudioNode[] = [g, p];
    let last: OscillatorNode | null = null;
    for (const [mult, amp, dur] of [
      [1, 1, 1.8],
      [2.76, 0.35, 0.9],
    ] as const) {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * mult;
      const og = this.ctx.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
      made.push(o, og);
      last ??= o; // the fundamental rings longest
    }
    if (last) this.release(last, made);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
  }

  /** A gull: a triangle sliding 1.1 kHz to 700 Hz with a fast tremolo, one to three syllables. */
  private gullCry(pan: number, syllables: number): void {
    const { g, p, t } = this.voice(pan);
    const made: AudioNode[] = [g, p];
    let last: OscillatorNode | null = null;
    let at = t;
    for (let i = 0; i < syllables; i++) {
      const o = this.ctx.createOscillator();
      made.push(o);
      last = o;
      o.type = 'triangle';
      o.frequency.setValueAtTime(1100, at);
      o.frequency.exponentialRampToValueAtTime(700, at + 0.25);
      const og = this.ctx.createGain();
      og.gain.value = 0.5;
      made.push(og);
      o.connect(og).connect(g);
      o.start(at);
      o.stop(at + 0.28);
      // Tremolo as a few quick steps.
      for (let k = 0; k < 5; k++) og.gain.setValueAtTime(k % 2 ? 0.25 : 0.5, at + k * 0.05);
      at += 0.32;
    }
    if (last) this.release(last, made);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
    g.gain.setValueAtTime(0.05, at - 0.32 + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, at);
  }

  /** A dolphin: the whistle's rising sine, shorter and softer, sometimes twice. */
  private chirp(pan: number, double: boolean): void {
    const { g, p, t } = this.voice(pan);
    const made: AudioNode[] = [g, p];
    const one = (at: number, f: number): OscillatorNode => {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, at);
      o.frequency.exponentialRampToValueAtTime(f * 1.4, at + 0.08);
      o.connect(g);
      o.start(at);
      o.stop(at + 0.1);
      made.push(o);
      return o;
    };
    const first = one(t, 1400);
    this.release(double ? one(t + 0.14, 1600) : first, made);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.035, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (double ? 0.26 : 0.12));
  }

  /** A songbird by the pond sings a phrase: clear sines sliding through its notes, each one shaped on its own. */
  songbird(kind: number, pan: number, vol: number): void {
    if (isAsleep()) return;
    if (vol <= 0) return;
    const { g, p, t } = this.voice(pan);
    g.gain.value = 1;
    const made: AudioNode[] = [g, p];
    let at = t;
    let last: OscillatorNode | null = null;
    for (const [f0, f1, d, gap] of songPhrase(kind, this.r)) {
      const o = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, at);
      o.frequency.exponentialRampToValueAtTime(f1, at + d);
      og.gain.setValueAtTime(0.0001, at);
      og.gain.exponentialRampToValueAtTime(0.03 * vol, at + 0.015);
      og.gain.exponentialRampToValueAtTime(0.0001, at + d);
      o.connect(og).connect(g);
      o.start(at);
      o.stop(at + d + 0.02);
      made.push(o, og);
      last = o;
      at += d + gap;
    }
    if (last) this.release(last, made);
  }

  /**
   * A mermaid sings one of her four notes: a sine and a soft octave with a slow vibrato, swelling in and fading,
   * into the whales' echo, so it carries over the water the way theirs does.
   */
  mermaidNote(note: number, seconds: number, pan: number, vol: number, siren = false): void {
    if (isAsleep()) return;
    if (vol <= 0) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const notes = siren ? SIREN_NOTES : MER_NOTES;
    const f = notes[note] ?? (notes[0] as number);
    const g = ctx.createGain();
    g.gain.value = 0;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(this.whaleBus);
    const lfo = ctx.createOscillator();
    // A siren's vibrato is slower and wider, and her note sags as it ends.
    lfo.frequency.value = siren ? 3.6 : MER_VIBRATO[0];
    const made: AudioNode[] = [g, p, lfo];
    const end = t + seconds + 0.35;
    for (const [mult, amp] of MER_VOICE) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * mult;
      const wob = ctx.createGain();
      wob.gain.value = f * mult * MER_VIBRATO[1] * (siren ? 2.2 : 1);
      lfo.connect(wob).connect(o.frequency);
      if (siren) o.frequency.setTargetAtTime(f * mult * 0.94, t + seconds * 0.6, 0.25);
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(end);
      made.push(o, wob, og);
    }
    lfo.start(t);
    lfo.stop(end);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.08);
    g.gain.setValueAtTime(vol, t + seconds * 0.7);
    g.gain.linearRampToValueAtTime(0, end);
    this.release(lfo, made);
  }

  /** A shell sings back: a bell on one of their four notes, a sine and a soft octave ringing away. */
  shellNote(note: number, vol: number): void {
    if (isAsleep()) return;
    if (vol <= 0) return;
    const f = MER_NOTES[note] ?? (MER_NOTES[0] as number);
    const { g, p, t } = this.voice(0);
    const made: AudioNode[] = [g, p];
    let last: OscillatorNode | null = null;
    for (const [mult, amp, dur] of [
      [1, 1, 1.2],
      [2, 0.3, 0.6],
    ] as const) {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * mult;
      const og = this.ctx.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
      made.push(o, og);
      last ??= o; // the note itself rings longest
    }
    if (last) this.release(last, made);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
  }

  /** A whale: sines gliding through the phrase together, swelling and fading on each glide, into the echo. */
  private whaleSong(phrase: readonly Glide[], voice: WhaleVoice, pan: number, vol: number): void {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.value = 0;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(this.whaleBus);
    const made: AudioNode[] = [g, p];
    const oscs = voice.overtones.map(([mult, amp]) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      made.push(o, og);
      return { o, mult };
    });
    let at = t;
    for (const [from, to, dur] of phrase) {
      for (const { o, mult } of oscs) {
        o.frequency.setValueAtTime(from * mult, at);
        o.frequency.exponentialRampToValueAtTime(to * mult, at + dur);
      }
      // Swell, hold, fall away: linear, because an exponential ramp from nothing is a blip, not a moan.
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vol, at + dur * 0.3);
      g.gain.setValueAtTime(vol, at + dur * 0.6);
      g.gain.linearRampToValueAtTime(0, at + dur);
      at += dur + GLIDE_GAP;
    }
    for (const { o } of oscs) {
      o.start(t);
      o.stop(at);
    }
    // They all stop together: the first to say so unplugs the lot.
    const first = oscs[0];
    if (first) this.release(first.o, made);
  }
}
