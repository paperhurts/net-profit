/**
 * The game's sounds: raw Web Audio oscillators, moved verbatim from the
 * prototype script and given names. Every cue's numbers are locked to the
 * legacy file by tests/unit/sfx.test.ts, because the cues are part of the
 * game's character and must not drift: the driftwood blip and the dolphin
 * whistle have fans. New sound (music, ambience) is a separate layer.
 */

export type Wave = 'sine' | 'square' | 'sawtooth' | 'triangle';

/** One scheduled oscillator: frequency, seconds, wave, volume, pitch slide, delay. */
export type Note = [f: number, d: number, type: Wave, vol: number, slide: number, delay: number];

let ac: AudioContext | null = null;
let muted = false;
/** The game is out of sight (quietWhileHidden): nothing wakes the sound until it is back. */
let away = false;

/**
 * Put to sleep by the game (out of sight, or a phone's browser out of focus). Nothing is played meanwhile: the engine's
 * clock stands still, so everything asked for was saved up for one instant and burst out together on waking.
 */
let asleep = false;
export const isAsleep = (): boolean => asleep;

function sleep(): void {
  asleep = true;
  if (ac?.state === 'running') void ac.suspend();
}
function wake(): void {
  asleep = false;
  if (ac && ac.state !== 'running' && ac.state !== 'closed') void ac.resume();
}
/** Falling asleep and waking take a moment, and the page can be hidden or shown again within it: put right after. */
function settle(): void {
  try {
    if (away && ac?.state === 'running') sleep();
    else if (!away && !asleep && ac?.state === 'suspended') wake();
  } catch {
    // As in quietWhileHidden.
  }
}

/** Create the context on the first user gesture and wake it if the browser slept it, or Safari interrupted it. */
export function unlock(): void {
  if (!ac) {
    try {
      const w = window as unknown as { webkitAudioContext?: typeof AudioContext };
      ac = new (window.AudioContext || w.webkitAudioContext || AudioContext)();
      ac.addEventListener?.('statechange', settle);
    } catch {
      // No audio on this device; the game is fine without it.
    }
  }
  if (!away) wake();
}

/**
 * Hidden, the game goes quiet (the owner, 2026-11-13: on her Android phone the sound played on with Chrome in the
 * background). The frames stop when the page is hidden, but the ambience's loops and any note already scheduled run
 * on in the audio context, so it is put to sleep while hidden and woken when the page shows again (a tap wakes it too,
 * through unlock, should the browser want one). While it is away nothing else wakes it (2026-11-14: it came back for
 * a friend of hers), and coming back wakes it from Safari's "interrupted" as well as from asleep.
 */
export function quietWhileHidden(hidden: boolean): void {
  away = hidden;
  if (!ac) return;
  try {
    if (hidden) sleep();
    else wake();
  } catch {
    // An engine that cannot sleep or wake: the next tap's unlock tries again.
  }
}

/**
 * On a phone, the browser no longer in front (it lost focus) puts the sound to sleep too: an app's own little browser,
 * the kind a link opens inside a chat, may never say the page is hidden. Unlike hidden this holds nothing asleep, so a
 * tap always wakes it, in case a browser is slow to say it has focus again; back in front, it wakes unless hidden.
 */
export function quietWhileUnfocused(blurred: boolean): void {
  if (!ac) return;
  try {
    if (blurred) sleep();
    else if (!away) wake();
  } catch {
    // As above.
  }
}

export function setMuted(m: boolean): void {
  muted = m;
}

export function isMuted(): boolean {
  return muted;
}

/** The context, once unlock() has created it; the ambience bus hangs off it. */
export function getContext(): AudioContext | null {
  return ac;
}

let onCue: (() => void) | null = null;

/** Called every time a cue actually plays, so ambience can duck under it. */
export function setCueListener(fn: (() => void) | null): void {
  onCue = fn;
}

/**
 * Fifty enemies can be hit in one frame (New Dimensions, the kid's "50 max"), and every hit asks for the same notes at
 * the same instant: 29 oscillators were counted starting in a single frame. Piled-up audio is what gave the old grey
 * screen, and thirty copies of one note are no louder to the ear than three, only harsher. So the same note (all six
 * of its numbers alike, its delay too, so each note of a cue is counted on its own) starts at most SAME_MAX times
 * within SAME_WINDOW seconds; the rest are dropped. One hit, or three at once, sound as they always did.
 */
export const SAME_MAX = 3;
export const SAME_WINDOW = 0.05;

/** Counts a note's recent starts by the audio clock, and says whether one more may start now. */
export class NoteGate {
  private readonly starts = new Map<string, number[]>();
  allow(key: string, now: number): boolean {
    let at = this.starts.get(key);
    if (!at) {
      // Cues whose pitch climbs (a fish, a sale) make keys without end: the stale ones go.
      if (this.starts.size >= 256)
        for (const [k, v] of this.starts)
          if (!(now - (v[v.length - 1] ?? 0) < SAME_WINDOW)) this.starts.delete(k);
      at = [];
      this.starts.set(key, at);
    }
    // A clock that has gone backwards is a new audio context: nothing from the old one counts.
    while (at.length && !(now - (at[0] as number) < SAME_WINDOW && now >= (at[0] as number)))
      at.shift();
    if (at.length >= SAME_MAX) return false;
    at.push(now);
    return true;
  }
  clear(): void {
    this.starts.clear();
  }
}
const gate = new NoteGate();

function play(f: number, d: number, type: Wave, vol: number, slide: number, delay: number): void {
  if (!ac || muted || asleep) return;
  if (!gate.allow(`${f}|${d}|${type}|${vol}|${slide}|${delay}`, ac.currentTime)) return;
  onCue?.();
  try {
    const t = ac.currentTime + delay;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f * slide), t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g);
    g.connect(ac.destination);
    // Unplugged once it has played: Safari keeps a node that is still connected, and runs it, for good.
    o.onended = () => {
      o.disconnect();
      g.disconnect();
    };
    o.start(t);
    o.stop(t + d + 0.03);
  } catch {
    // A note that fails to schedule is not worth interrupting a frame for.
  }
}

let out: (...note: Note) => void = play;

/** Route notes somewhere else, for tests; null restores playback. */
export function captureNotes(fn: ((...note: Note) => void) | null): void {
  out = fn ?? play;
}

/** Play one note with the prototype's defaults. */
export function tone(
  f: number,
  d = 0.12,
  type: Wave = 'sine',
  vol = 0.1,
  slide = 0,
  delay = 0,
): void {
  out(f, d, type, vol, slide, delay);
}

/** Every cue in the game, by what happened. */
export const cues = {
  /** A setting or paint chosen. */
  click(): void {
    tone(700, 0.08, 'triangle', 0.08);
  },
  /** Cannot afford it, or the palace has not unlocked it. */
  denied(): void {
    tone(180, 0.12, 'square', 0.05);
  },
  /** The sound toggle itself. */
  toggleSound(): void {
    tone(660, 0.08, 'triangle', 0.08);
  },
  /** Cast off from the intro. */
  castOff(): void {
    tone(392, 0.12, 'triangle', 0.1);
    tone(587, 0.2, 'triangle', 0.1, 0, 0.1);
  },
  /** An upgrade bought. */
  upgrade(): void {
    tone(523, 0.1, 'triangle', 0.1);
    tone(659, 0.1, 'triangle', 0.1, 0, 0.08);
    tone(784, 0.16, 'triangle', 0.1, 0, 0.16);
  },
  /** The boat grew a tier. */
  tierUp(): void {
    tone(392, 0.12, 'triangle', 0.1, 0, 0.25);
    tone(523, 0.12, 'triangle', 0.1, 0, 0.35);
    tone(784, 0.3, 'triangle', 0.1, 0, 0.45);
  },
  /** A palace stage built. */
  build(): void {
    [523, 659, 784, 1047].forEach((f, i) => {
      tone(f, 0.16, 'triangle', 0.1, 0, i * 0.11);
    });
  },
  /** A fish in the net; pitch climbs with the combo and the species. */
  fish(combo: number, sp: number): void {
    tone(500 + combo * 34 + sp * 60, 0.08, 'sine', 0.07);
  },
  holdFull(): void {
    tone(330, 0.18, 'triangle', 0.1);
    tone(262, 0.25, 'triangle', 0.1, 0, 0.15);
  },
  /** One fish sold at the dock; pitch climbs through the sale. */
  sale(saleN: number, sp: number): void {
    tone(620 + Math.min(saleN, 30) * 16 + sp * 40, 0.07, 'triangle', 0.07);
  },
  orderFilled(): void {
    tone(659, 0.1, 'triangle', 0.1, 0, 0.1);
    tone(880, 0.1, 'triangle', 0.1, 0, 0.2);
    tone(1319, 0.3, 'triangle', 0.1, 0, 0.3);
  },
  /** The whole hold sold. */
  sold(): void {
    tone(880, 0.1, 'triangle', 0.1);
    tone(1175, 0.22, 'triangle', 0.1, 0, 0.09);
  },
  pirateChase(): void {
    tone(196, 0.2, 'sawtooth', 0.06);
    tone(185, 0.3, 'sawtooth', 0.06, 0, 0.2);
  },
  pirateSteal(): void {
    tone(220, 0.35, 'sawtooth', 0.09, 0.4);
    tone(110, 0.4, 'square', 0.06, 0.5, 0.1);
  },
  sharkWarning(): void {
    tone(150, 0.25, 'sawtooth', 0.05);
    tone(140, 0.25, 'sawtooth', 0.05, 0, 0.3);
  },
  sharkCaught(): void {
    tone(330, 0.12, 'triangle', 0.1);
    tone(494, 0.12, 'triangle', 0.1, 0, 0.1);
    tone(740, 0.25, 'triangle', 0.1, 0, 0.2);
  },
  netTorn(): void {
    tone(200, 0.3, 'sawtooth', 0.08, 0.35);
  },
  salvage(): void {
    tone(784, 0.09, 'triangle', 0.09);
    tone(1047, 0.16, 'triangle', 0.09, 0, 0.08);
  },
  /** Dawn, dusk or night arriving. */
  phaseChange(): void {
    tone(660, 0.2, 'sine', 0.06);
    tone(990, 0.35, 'sine', 0.05, 0, 0.18);
  },
  rareCaught(): void {
    [784, 988, 1175, 1568].forEach((f, i) => {
      tone(f, 0.18, 'triangle', 0.1, 0, i * 0.09);
    });
  },
  /** The leviathan passing close. */
  leviathan(): void {
    tone(55, 1.4, 'sine', 0.14);
    tone(41, 1.8, 'sine', 0.12, 0, 0.3);
  },
  /** Driftwood picked up. The kid's favourite; do not touch. */
  driftwood(): void {
    tone(233, 0.07, 'square', 0.05);
    tone(349, 0.1, 'square', 0.05, 0, 0.07);
  },
  /** Dolphins joining as escort. The whistle; also do not touch. */
  dolphins(): void {
    tone(1400, 0.09, 'sine', 0.05, 1.5);
    tone(1800, 0.12, 'sine', 0.05, 1.3, 0.1);
  },
  /** Pushed back at the edge of the boat's range. */
  rangeEdge(): void {
    tone(160, 0.2, 'triangle', 0.06);
  },
  /** The net has scooped its first jellyfish: a soft, wobbly squelch. */
  jellies(): void {
    tone(300, 0.18, 'sine', 0.06, 0.7);
    tone(220, 0.22, 'sine', 0.06, 0.8, 0.12);
  },
  /** The jellyfish shaken out at the dock: three quick shakes. */
  jelliesOut(): void {
    tone(520, 0.05, 'triangle', 0.05);
    tone(440, 0.05, 'triangle', 0.05, 1, 0.07);
    tone(360, 0.07, 'triangle', 0.05, 1, 0.14);
  },
  /** The cast: the whirr of line going out, and the plop. */
  cast(): void {
    tone(520, 0.1, 'sine', 0.05, 1.9);
    tone(880, 0.08, 'sine', 0.04, 0.5, 0.14);
  },
  /** The snook shakes its head and the reel ticks: it runs next, so ease off. */
  headShake(): void {
    tone(660, 0.04, 'square', 0.04);
    tone(660, 0.04, 'square', 0.04, 1, 0.09);
    tone(620, 0.05, 'square', 0.04, 1, 0.18);
  },
  /** Fish on. */
  strike(): void {
    tone(740, 0.07, 'square', 0.06);
    tone(988, 0.14, 'square', 0.06, 1, 0.08);
  },
  /** The line parts, or finds the piling. */
  lineSnap(): void {
    tone(900, 0.05, 'square', 0.07, 0.4);
    tone(180, 0.24, 'triangle', 0.07, 0.6, 0.05);
  },
  /** A snook on the deck: two notes for a short, the whole run for one worth keeping. */
  snookLanded(keeper: boolean): void {
    const notes = keeper ? [523, 659, 784, 1047, 1319] : [523, 784];
    notes.forEach((f, i) => {
      tone(f, 0.16, 'triangle', 0.07, 1, i * 0.1);
    });
  },
  /** The leviathan rising at the buoys: a growl, with an octave on top so a phone can hear it. */
  leviathanRise(): void {
    tone(98, 0.9, 'sawtooth', 0.05, 0.7);
    tone(196, 0.7, 'triangle', 0.06, 0.75, 0.05);
    tone(55, 1.2, 'sine', 0.1, 0, 0.1);
  },
  /** The Cthuluviathan snoring in its sunken city: a slow low saw in and out, with the octave on top. */
  snore(): void {
    tone(92, 1.1, 'sawtooth', 0.035, 1.25);
    tone(184, 1.1, 'triangle', 0.04, 1.25);
  },
  /** The Cthuluviathan waking: a bellow that drops, an octave above it, and a high cry. */
  cthuluWake(): void {
    tone(78, 1.4, 'sawtooth', 0.06, 0.6);
    tone(156, 1.1, 'square', 0.035, 0.65, 0.08);
    tone(330, 0.6, 'triangle', 0.05, 1.6, 0.35);
  },
  /** A tentacle bursting out of the water. */
  tentacle(): void {
    tone(260, 0.18, 'sine', 0.06, 0.45);
    tone(520, 0.12, 'triangle', 0.04, 0.5, 0.02);
  },
  /** The anglerfish's jaws opening under the boat: a rising creak, an octave above it. */
  anglerOpen(): void {
    tone(110, 1, 'sawtooth', 0.045, 1.9);
    tone(220, 1, 'triangle', 0.05, 1.9);
  },
  /** The jaws closing: a sharp clack and a thump. */
  anglerSnap(): void {
    tone(760, 0.06, 'square', 0.06, 0.3);
    tone(150, 0.28, 'sawtooth', 0.07, 0.5, 0.03);
  },
  /** A manta coming down: a low whump, with an octave on top for speakers that cannot play the bottom. */
  whump(): void {
    tone(110, 0.32, 'sine', 0.12, 0.45);
    tone(220, 0.2, 'triangle', 0.05, 0.5);
    tone(70, 0.4, 'triangle', 0.07, 0.6, 0.03);
  },
  /** The gulper starts hunting: a low rising groan with a whine over it. */
  gulperHunt(): void {
    tone(70, 1, 'sawtooth', 0.05, 1.5);
    tone(140, 0.9, 'triangle', 0.05, 1.5, 0.05);
    tone(660, 0.5, 'sine', 0.025, 1.4, 0.3);
  },
  /** Swallowed: a deep falling gulp. */
  gulp(): void {
    tone(220, 0.5, 'sine', 0.12, 0.3);
    tone(110, 0.6, 'triangle', 0.08, 0.4, 0.05);
  },
  /** Spat out: a wet pop and a splash. */
  spit(): void {
    tone(180, 0.12, 'square', 0.05, 2.2);
    tone(900, 0.25, 'triangle', 0.04, 0.5, 0.08);
  },
  /** A spear thrown: a quick whoosh. */
  spearThrow(): void {
    tone(500, 0.12, 'triangle', 0.04, 0.5);
  },
  /** A spear finds its fish: a splash and a bright note. */
  spearHit(): void {
    tone(300, 0.1, 'square', 0.04, 0.6);
    tone(988, 0.15, 'triangle', 0.06, 1, 0.06);
  },
  /** A hop between the boat and the pier: a knock on wood. */
  hop(): void {
    tone(240, 0.07, 'triangle', 0.07, 0.7);
    tone(480, 0.04, 'sine', 0.03, 0.8);
  },
  /** The dog patted: a happy rising yip. */
  yip(): void {
    tone(700, 0.06, 'triangle', 0.05, 1.25);
    tone(900, 0.09, 'triangle', 0.05, 1.2, 0.08);
  },
  /** A fish in the aquarium takes a flake: a tiny high blip. */
  nibble(): void {
    tone(1250, 0.04, 'sine', 0.035, 1.3);
  },
  /** Food dropped in the aquarium: a soft plip. */
  plip(): void {
    tone(880, 0.06, 'sine', 0.04, 0.7);
  },
  /** A sea turtle comes alongside: two soft bubbling notes, rising. */
  turtle(): void {
    tone(392, 0.16, 'sine', 0.05, 1.15);
    tone(523, 0.22, 'sine', 0.05, 1.1, 0.14);
  },
  /** A sword meets a spear and turns it: a high metal clang that rings. */
  clang(): void {
    tone(1320, 0.08, 'square', 0.05, 0.9);
    tone(1760, 0.3, 'triangle', 0.04, 0.98, 0.02);
  },
  /** The Mage's Slow Time (data/mage.ts): a grandfather clock lands and GONGS, then bounces twice, a deep bell ringing out. */
  gong(): void {
    tone(98, 1.6, 'sine', 0.12, 0.99);
    tone(196, 1.2, 'triangle', 0.05, 0.995);
    tone(294, 0.9, 'sine', 0.035, 1, 0.01);
    tone(523, 0.5, 'sine', 0.02, 0.98, 0.02);
    tone(110, 0.5, 'sine', 0.06, 0.99, 0.35);
    tone(123, 0.3, 'sine', 0.035, 0.99, 0.6);
  },
  /** The Healer's Shooting Stars (data/healer.ts): a quick bright twinkle. */
  twinkle(): void {
    tone(1568, 0.08, 'triangle', 0.035, 1.2);
    tone(2093, 0.12, 'sine', 0.025, 1.1, 0.04);
  },
  /** Her Moonbeams: pew pew, a falling silver zap. */
  pew(): void {
    tone(1400, 0.1, 'square', 0.025, 0.4);
  },
  /** Her Sunshine: a warm rising chord that blooms. */
  sunburst(): void {
    tone(392, 0.9, 'triangle', 0.06, 1.5);
    tone(523, 0.8, 'sine', 0.05, 1.5, 0.05);
    tone(659, 0.7, 'sine', 0.04, 1.5, 0.1);
    tone(784, 0.6, 'sine', 0.03, 1.5, 0.15);
  },
  /** The Druid's forest ball and Call of the Forest (data/druid.ts): a leafy rustle. */
  rustle(): void {
    tone(260, 0.16, 'sawtooth', 0.02, 0.6);
    tone(340, 0.14, 'triangle', 0.03, 0.7, 0.05);
  },
  /** His Ground Golem coming up out of the floor: a low stony rumble. */
  rumble(): void {
    tone(70, 0.6, 'sawtooth', 0.06, 0.7);
    tone(55, 0.7, 'triangle', 0.07, 0.8, 0.12);
  },
  /** The Druid turning into the owl: hoo-hoo. */
  owlHoot(): void {
    tone(440, 0.16, 'sine', 0.05, 0.92);
    tone(392, 0.28, 'sine', 0.05, 0.88, 0.22);
  },
  /** Into the griffon, and the owl's and the griffon's swoops: a high screech. */
  screech(): void {
    tone(1700, 0.22, 'sawtooth', 0.02, 0.6);
  },
  /** Into the bear, and his Maul: a low growl. */
  growl(): void {
    tone(110, 0.45, 'sawtooth', 0.045, 0.8);
    tone(85, 0.5, 'square', 0.025, 0.9, 0.05);
  },
  /** Polymorphed into a sheep: a wobbly little baa. */
  baa(): void {
    tone(330, 0.12, 'sawtooth', 0.03, 0.9);
    tone(300, 0.22, 'sawtooth', 0.035, 0.85, 0.1);
  },
  /** Pulled through a portal: a falling, then rising, whoosh. */
  portal(): void {
    tone(600, 0.35, 'sawtooth', 0.04, 0.3);
    tone(180, 0.5, 'sine', 0.06, 3, 0.3);
  },
  /** The warlock's staff: a soft bright shimmer, rising. */
  zap(): void {
    tone(880, 0.1, 'sine', 0.03, 1.5);
    tone(1320, 0.12, 'triangle', 0.02, 1.3, 0.05);
  },
  /** The Skeleton Shark King's fin: two low notes a half step apart, the oldest warning in the sea. */
  jaws(): void {
    tone(82, 0.32, 'sawtooth', 0.06, 1);
    tone(87, 0.32, 'sawtooth', 0.06, 1, 0.36);
  },
  /** The meteor serpent's head lights up over its ring: a whistle falling like a shooting star, with a rumble under it. */
  meteorDive(): void {
    tone(1400, 1.5, 'sine', 0.04, 0.25);
    tone(700, 1.5, 'triangle', 0.035, 0.25, 0.05);
    tone(60, 0.5, 'sawtooth', 0.07, 0.6, 1.5);
  },
  /** The Reaper's fan shows: a long hiss like a blade drawn, rising, over a low swell. */
  reaperSwing(): void {
    tone(300, 1, 'sawtooth', 0.025, 3);
    tone(55, 1.1, 'triangle', 0.08, 1.4);
  },
  /** The Reaper rears up out of the water: a deep, rough roar. */
  reaperRoar(): void {
    tone(70, 0.7, 'sawtooth', 0.09, 0.7);
    tone(105, 0.6, 'square', 0.04, 0.6, 0.05);
  },
  /** The Reaper's egg cracking: a sharp little tick. */
  eggCrack(): void {
    tone(1700, 0.03, 'square', 0.03, 0.6);
    tone(850, 0.05, 'triangle', 0.03, 0.7, 0.03);
  },
  /** The baby Reaper's roar: his father's, high and small. */
  babyRoar(): void {
    tone(380, 0.32, 'sawtooth', 0.05, 0.72);
    tone(560, 0.26, 'square', 0.02, 0.76, 0.04);
  },
  /** The coast guard called: a siren, high and low twice over. */
  siren(): void {
    for (let i = 0; i < 4; i++) tone(i % 2 ? 620 : 880, 0.26, 'triangle', 0.04, 1, i * 0.28);
  },
  /** The dog on the pier, barking at the horizon: two short yaps. */
  bark(): void {
    tone(520, 0.06, 'square', 0.05, 1.3);
    tone(430, 0.08, 'square', 0.05, 1.25, 0.11);
  },
  /** Parrots burst out of a palm: two rough squawks. */
  squawk(): void {
    tone(900, 0.09, 'sawtooth', 0.025, 0.7);
    tone(1150, 0.08, 'sawtooth', 0.02, 0.75, 0.12);
  },
  /** A rude word bleeped out of Jacks Parrow's mouth: the censor's flat tone, this long after now. */
  bleep(delay = 0): void {
    tone(1000, 0.24, 'sine', 0.045, 1, delay);
  },
  /** Bun-San vanishes in a puff of smoke: a soft hiss, falling, and a little pop. */
  poof(): void {
    tone(1800, 0.22, 'sawtooth', 0.01, 0.35);
    tone(260, 0.12, 'triangle', 0.05, 0.5, 0.02);
  },
  /** A crow at island 10's birdfeeder: a harsh caw, twice, sliding down. */
  caw(): void {
    tone(620, 0.16, 'sawtooth', 0.03, 0.72);
    tone(700, 0.14, 'square', 0.008, 0.7);
    tone(600, 0.18, 'sawtooth', 0.03, 0.7, 0.24);
  },
  /** A crow's question answered right: three bright notes up. */
  rightAnswer(): void {
    tone(660, 0.1, 'triangle', 0.05);
    tone(830, 0.1, 'triangle', 0.05, 1, 0.1);
    tone(990, 0.18, 'triangle', 0.05, 1, 0.2);
  },
  /** A bison on island 10's prairie, tapped: a low, breathy snort. */
  snort(): void {
    tone(130, 0.16, 'sawtooth', 0.045, 0.6);
    tone(105, 0.2, 'sawtooth', 0.035, 0.7, 0.14);
  },
  /** A gator surging out of its pool on island 10: a heavy splash, a slap and a spray. */
  splash(): void {
    tone(160, 0.22, 'sawtooth', 0.05, 0.4);
    tone(1200, 0.3, 'triangle', 0.03, 0.35, 0.04);
    tone(90, 0.3, 'sine', 0.08, 0.6, 0.02);
  },
  /** A gator opening its jaws wide: a low, rough hiss, rising. */
  hiss(): void {
    tone(2400, 0.6, 'sawtooth', 0.012, 1.3);
    tone(3100, 0.5, 'square', 0.006, 1.2, 0.05);
    tone(80, 0.5, 'sawtooth', 0.04, 1.2);
  },
  /** A frog in island 10's swamp croaking to itself nearby: soft and low, two notes. */
  croak(): void {
    tone(190, 0.09, 'square', 0.012, 0.8);
    tone(170, 0.11, 'square', 0.012, 0.75, 0.13);
  },
  /** A frog tapped: a loud, bright ribbit. */
  ribbit(): void {
    tone(330, 0.07, 'square', 0.03, 1.4);
    tone(420, 0.09, 'square', 0.03, 1.3, 0.1);
  },
  /** A swamp panther tapped: a low, rolling growl that rises and falls. */
  rowr(): void {
    tone(140, 0.45, 'sawtooth', 0.04, 1.4);
    tone(280, 0.35, 'triangle', 0.025, 0.7, 0.15);
  },
  /** A bear cub tapped: a tiny, high growl. */
  grr(): void {
    tone(260, 0.22, 'sawtooth', 0.03, 0.85);
    tone(390, 0.18, 'square', 0.012, 0.9, 0.02);
  },
  /** A tiny deer tapped: a short, high bleat. */
  bleat(): void {
    tone(900, 0.16, 'triangle', 0.045, 0.8);
    tone(1100, 0.1, 'sine', 0.02, 0.85, 0.02);
  },
  /** A fainting goat: a startled, wobbling bleat that cuts off, and a soft thud as it goes over. */
  faint(): void {
    for (let i = 0; i < 3; i++) tone(760 - i * 70, 0.07, 'sawtooth', 0.022, 0.9, i * 0.075);
    tone(90, 0.12, 'sine', 0.06, 0.6, 0.3);
  },
  /** The swamp monster roaring: deep, wobbling and long. */
  blargh(): void {
    tone(65, 1.1, 'sawtooth', 0.09, 0.8);
    tone(98, 0.9, 'square', 0.035, 0.75, 0.08);
    tone(196, 0.7, 'triangle', 0.04, 0.6, 0.12);
  },
  /** Bug spray: a short hissing psssht. */
  spray(): void {
    tone(3600, 0.32, 'sawtooth', 0.014, 0.85);
    tone(4700, 0.28, 'square', 0.007, 0.9, 0.02);
  },
  /** The giant spider dropping down his thread: quick skittering ticks. */
  skitter(): void {
    for (let i = 0; i < 5; i++) tone(1300 + (i % 2) * 400, 0.025, 'square', 0.02, 1, i * 0.06);
  },
  /** The giant spider sprayed: a thin, high shriek, falling. */
  shriek(): void {
    tone(1800, 0.35, 'sawtooth', 0.03, 0.5);
    tone(2400, 0.25, 'triangle', 0.02, 0.55, 0.03);
  },
  /** A gorilla beating its chest: hollow thumps, quicker and quicker, and a hoot over them. */
  hoot(): void {
    for (let i = 0; i < 6; i++) tone(95, 0.07, 'sine', 0.11, 0.8, i * (0.13 - i * 0.012));
    tone(330, 0.5, 'triangle', 0.03, 1.5, 0.05);
  },
  /** A gorilla rearing up for a slam: a deep roar. */
  gorillaRoar(): void {
    tone(85, 0.8, 'sawtooth', 0.07, 0.75);
    tone(170, 0.6, 'square', 0.025, 0.8, 0.05);
  },
  /** A leggy muffin, poked or just sprouted: a tiny squeak. */
  squeak(): void {
    tone(1500, 0.05, 'square', 0.025, 1.35);
    tone(1900, 0.06, 'sine', 0.03, 0.8, 0.06);
  },
  /** The drone lifts off: its rotors spinning up, a rising buzz. */
  droneUp(): void {
    tone(140, 0.5, 'sawtooth', 0.025, 2.2);
    tone(280, 0.45, 'square', 0.015, 1.8, 0.1);
  },
  /** Through a ring: a bright two-note chime. */
  ring(): void {
    tone(1047, 0.08, 'triangle', 0.06);
    tone(1568, 0.14, 'triangle', 0.06, 1, 0.07);
  },
  /** The drone turns for home, its battery low: its buzz winding down. */
  droneHome(): void {
    tone(320, 0.5, 'sawtooth', 0.022, 0.45);
  },
  /** A fish muffin eaten: two crunchy munches and a happy note. */
  nom(): void {
    tone(220, 0.05, 'square', 0.035, 0.7);
    tone(200, 0.05, 'square', 0.035, 0.7, 0.11);
    tone(660, 0.14, 'triangle', 0.05, 1.2, 0.24);
  },
  /**
   * The muffin man says a line of his loop, in a sing-song: up at the end of a question, and down, proudly, for
   * "I AM the muffin man."
   */
  muffinMan(line: number): void {
    const tune = MUFFIN_TUNES[line % MUFFIN_TUNES.length] ?? [];
    tune.forEach((f, i) => {
      const last = i === tune.length - 1;
      tone(
        f,
        last ? 0.16 : 0.09,
        'triangle',
        0.06,
        last ? (line % 3 === 1 ? 0.88 : 1.12) : 0,
        i * 0.1,
      );
    });
  },
};

/** The muffin man's three lines, as notes. */
const MUFFIN_TUNES: readonly (readonly number[])[] = [
  [392, 392, 440, 523],
  [330, 294, 262],
  [392, 440, 587],
];

export type Cue = keyof typeof cues;
