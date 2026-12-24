import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shade } from '../../src/core/color';
import { shiftHearts } from '../../src/data/druid';
import { isScanKind, SCANS } from '../../src/data/scans';
import { OldOne, SLAM_R } from '../../src/entities/oldone';
import { HEAL_DELAY, Pal } from '../../src/entities/pals';
import { EEL_FIND, EEL_HP, TarEel } from '../../src/entities/tareel';
import { BEAST_FLEE, TAR_SPEC, type TarFolk, TarFolks } from '../../src/entities/tarfolk';
import { UNDEAD } from '../../src/entities/undead';
import { setWalkLand } from '../../src/entities/walker';
import { bindKeys, type KeyLike } from '../../src/input/keys';
import { skiDrop } from '../../src/render/slalom';
import { setTextScale } from '../../src/render/textscale';
import { keepInTar, onTarIsle, shoreR, TAR_ISLE, tarIsleZ } from '../../src/world/tarisle';
import { atBerth, keepOnTar, TAR_BERTH, TAR_SEA } from '../../src/world/tarsea';
import { baseWorld } from './helpers/world';

/** Found by the sweep of December 2026: sound, taps and keys, and the last of the fights. */
describe('the sound, asleep', () => {
  /** An audio engine that falls asleep and wakes when told to, a moment after it is asked, as a real one does. */
  class Slow {
    state = 'running';
    currentTime = 0;
    made = 0;
    destination = {};
    private want: string | null = null;
    private heard: (() => void) | null = null;
    addEventListener(_t: string, f: () => void): void {
      this.heard = f;
    }
    async suspend(): Promise<void> {
      this.want = 'suspended';
    }
    async resume(): Promise<void> {
      this.want = 'running';
    }
    settle(): void {
      while (this.want) {
        this.state = this.want;
        this.want = null;
        this.heard?.();
      }
    }
    createOscillator(): never {
      this.made++;
      throw new Error('no sound here');
    }
  }
  const fresh = async () => {
    const all: Slow[] = [];
    const Made = class extends Slow {
      constructor() {
        super();
        all.push(this);
      }
    };
    vi.resetModules();
    vi.stubGlobal('window', { AudioContext: Made });
    vi.stubGlobal('AudioContext', Made);
    const sfx = await import('../../src/audio/sfx');
    sfx.unlock();
    return { sfx, ac: all[0] as Slow };
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('saves nothing up while it is asleep, to burst out at once when it wakes', async () => {
    const { sfx, ac } = await fresh();
    sfx.quietWhileUnfocused(true);
    ac.settle();
    expect(sfx.isAsleep()).toBe(true);
    for (let i = 0; i < 40; i++) sfx.tone(440 + i);
    expect(ac.made).toBe(0);
    sfx.quietWhileUnfocused(false);
    ac.settle();
    expect(sfx.isAsleep()).toBe(false);
    sfx.tone(440);
    expect(ac.made).toBe(1);
  });

  it('left again while it is still waking, it does not play on; back while it is still falling asleep, it wakes', async () => {
    const { sfx, ac } = await fresh();
    sfx.quietWhileHidden(true);
    ac.settle();
    sfx.quietWhileHidden(false);
    sfx.quietWhileHidden(true);
    ac.settle();
    expect(ac.state).toBe('suspended');
    sfx.quietWhileHidden(false);
    ac.settle();
    expect(ac.state).toBe('running');
    sfx.quietWhileHidden(true);
    sfx.quietWhileHidden(false);
    ac.settle();
    expect(ac.state).toBe('running');
  });

  it("a tap wakes it from Safari's interrupted", async () => {
    const { sfx, ac } = await fresh();
    ac.state = 'interrupted';
    sfx.unlock();
    ac.settle();
    expect(ac.state).toBe('running');
  });
});

describe('keys and colours', () => {
  it('leaves the arrows to a card that is up over the game', () => {
    const on: Record<string, (e: KeyLike) => void> = {};
    const keys = new Set<string>();
    let up = true;
    bindKeys(
      {
        addEventListener: (t, f) => {
          on[t] = f;
        },
      },
      keys as never,
      () => {},
      () => up,
    );
    let stopped = 0;
    const press = { key: 'ArrowUp', preventDefault: () => stopped++ };
    on.keydown?.(press);
    expect([keys.size, stopped]).toEqual([0, 0]);
    up = false;
    on.keydown?.(press);
    expect([keys.size, stopped]).toEqual([1, 1]);
    // Let go with a card up, it is let go.
    up = true;
    on.keyup?.(press);
    expect(keys.size).toBe(0);
  });

  it('shades a colour that has been shaded already', () => {
    expect(shade(shade('#9C6A34', 0.72), 0.8)).toBe('rgb(89,60,29)');
  });
});

describe('the last of the fights', () => {
  it('a Druid cannot mend by turning into something small and back', () => {
    // Bear on his last heart, the owl, and the bear again.
    let s = { hearts: 1, owed: 0 };
    s = shiftHearts(s.hearts, 10, 6, s.owed);
    expect(s.hearts).toBe(1);
    s = shiftHearts(s.hearts, 6, 10, s.owed);
    expect(s.hearts).toBe(1);
    for (let base = 3; base <= 10; base++)
      for (const a of [base, base + 3, Math.max(2, base - 1), base + 1])
        for (const b of [base, base + 3, Math.max(2, base - 1), base + 1])
          for (let h = 1; h <= a; h++) {
            const there = shiftHearts(h, a, b, 0);
            expect(there.hearts).toBeGreaterThanOrEqual(1);
            expect(there.hearts).toBeLessThanOrEqual(b);
            expect(shiftHearts(there.hearts, b, a, there.owed).hearts).toBeLessThanOrEqual(h);
          }
  });

  it('the cat keeps a heal that mended nobody, and sees to you before a companion', () => {
    const cat = new Pal('cat');
    cat.free = true;
    const w = baseWorld({ figure: { x: 0, y: 0, vx: 0, vy: 0 } });
    cat.update(1 / 60, w);
    const had = cat.heals;
    const wait = () => {
      for (let t = 0; t < HEAL_DELAY + 0.1; t += 1 / 60) cat.update(1 / 60, w);
    };
    cat.onHeal = () => false;
    cat.noticeHurt();
    wait();
    expect(cat.heals).toBe(had);
    let you = 0;
    cat.onHeal = () => ++you;
    cat.onHealPal = () => true;
    cat.tuna = true;
    cat.noticePalHurt({});
    cat.noticeHurt();
    wait();
    expect(you).toBe(1);
    expect(cat.heals).toBe(had - 1);
  });

  it('a companion who is not yours after all does not stand there for good', () => {
    const bones = new Pal('bones');
    bones.free = true;
    const w = baseWorld({ figure: { x: 0, y: 0, vx: 0, vy: 0 } });
    bones.update(1 / 60, w);
    expect(bones.shown).toBe(true);
    bones.free = false;
    bones.update(1 / 60, w);
    expect(bones.shown).toBe(false);
  });

  it("the Old One's hand tells the game where it lands, whoever is under it", () => {
    const o = new OldOne({ x: 0, y: 0, r: 58 });
    o.rise();
    o.fight();
    const at: number[][] = [];
    o.onSlam = (x, y, r) => at.push([x, y, r]);
    let hit = 0;
    o.onHit = () => hit++;
    let x = 120;
    for (let t = 0; t < 12; t += 1 / 60) {
      if (o.slam) x = o.slam.x > 0 ? -160 : 160;
      o.update(1 / 60, baseWorld({ figure: { x, y: 0, vx: 0, vy: 0 } }));
    }
    expect(at.length).toBeGreaterThan(1);
    expect(at[0]?.[2]).toBe(SLAM_R);
    expect(hit).toBe(0);
  });

  it('the scanner knows every one of the undead', () => {
    for (const k of Object.keys(UNDEAD)) {
      expect(isScanKind(k), k).toBe(true);
      expect(SCANS[k as keyof typeof SCANS].beat.length).toBeGreaterThan(20);
    }
  });
});

describe('the tar', () => {
  beforeEach(() => setWalkLand({ on: onTarIsle, z: tarIsleZ }));
  afterEach(() => setWalkLand(null));

  it('a tar beast that has got away is a fight that is over', () => {
    const g = new TarFolks([{ kind: 'beast', at: [TAR_ISLE.x - 200, TAR_ISLE.y] }]);
    g.here = true;
    const q = g.list[0] as TarFolk;
    q.state = 'flee';
    q.hp = TAR_SPEC.beast.hp * BEAST_FLEE;
    const w = baseWorld({ figure: { x: TAR_ISLE.x + 260, y: TAR_ISLE.y, vx: 0, vy: 0 } });
    for (let t = 0; t < 1; t += 1 / 60) g.update(1 / 60, w);
    expect(g.roused).toBe(false);
  });

  it('the eel keeps off the rock and in the tar, its back with it', () => {
    const on = (p: { x: number; y: number }) =>
      p.y <= TAR_SEA.y1 &&
      p.y >= TAR_SEA.y0 &&
      Math.hypot(p.x - TAR_ISLE.x, p.y - TAR_ISLE.y) >
        shoreR(Math.atan2(p.y - TAR_ISLE.y, p.x - TAR_ISLE.x));
    for (const at of [
      { x: TAR_ISLE.x - TAR_ISLE.r - 80, y: TAR_ISLE.y },
      { x: TAR_ISLE.x, y: TAR_ISLE.y - TAR_ISLE.r - 90 },
      { x: TAR_ISLE.x + 1500, y: TAR_SEA.y1 - 60 },
    ]) {
      const e = new TarEel();
      e.on = true;
      e.water = keepInTar;
      let up = 0;
      for (let t = 0; t < EEL_FIND + 14; t += 1 / 60) {
        e.step(1 / 60, { ...at, h: 0 }, false);
        if (e.state === 'away') continue;
        up++;
        expect(on(e)).toBe(true);
        expect(e.trail.every(on)).toBe(true);
      }
      expect(up).toBeGreaterThan(300);
      expect(e.hp).toBe(EEL_HP);
    }
  });

  it('the chemistry boat goes round the tar dock jetty, and still ties up at its end', () => {
    const b = { x: TAR_BERTH.x - 150, y: TAR_BERTH.y + 100, v: 200 };
    for (let i = 0; i < 200; i++) {
      b.x += 3;
      keepOnTar(b);
      expect(Math.abs(b.x - TAR_BERTH.x)).toBeGreaterThanOrEqual(29);
    }
    expect(b.x).toBeLessThan(TAR_BERTH.x);
    const c = { x: TAR_BERTH.x, y: TAR_BERTH.y - 20, v: 0 };
    keepOnTar(c);
    expect(c).toEqual({ x: TAR_BERTH.x, y: TAR_BERTH.y - 20, v: 0 });
    expect(atBerth(c)).toBe(true);
  });
});

describe('the ski run with bigger words', () => {
  afterEach(() => setTextScale(1));
  it('never drops the skier off the bottom of a phone on its side', () => {
    for (const k of [1.25, 1.5]) {
      setTextScale(k);
      for (const [W, H, top] of [
        [780, 390, 150],
        [1280, 720, 160],
        [390, 780, 225],
      ] as const) {
        const feet = H * 0.27 + skiDrop(H, top, W) + 0.72 * Math.min(W, H);
        expect(feet).toBeLessThan(H);
      }
    }
  });
});
