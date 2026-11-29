import { afterEach, describe, expect, it, vi } from 'vitest';
import { cues, NoteGate, SAME_MAX, SAME_WINDOW, setMuted, unlock } from '../../src/audio/sfx';

/**
 * Fifty enemies hit in one frame ask for the same notes fifty times over at the same instant (New Dimensions); piled-up
 * audio is what gave the old grey screen. The same note starts at most SAME_MAX times within SAME_WINDOW; one hit
 * sounds as it always did.
 */
describe('the same note, many times at once', () => {
  it('starts three times within 50 ms, and no more until the window has passed', () => {
    expect(SAME_MAX).toBe(3);
    expect(SAME_WINDOW).toBe(0.05);
    const g = new NoteGate();
    expect([1, 2, 3, 4, 5].map(() => g.allow('a', 10))).toEqual([true, true, true, false, false]);
    // Another note is counted on its own.
    expect(g.allow('b', 10)).toBe(true);
    // Still inside the window of the first three.
    expect(g.allow('a', 10.049)).toBe(false);
    // Past it, three more.
    expect([1, 2, 3, 4].map(() => g.allow('a', 10.05))).toEqual([true, true, true, false]);
  });
  it('lets a steady run through: a hit every 20 ms never waits', () => {
    const g = new NoteGate();
    for (let i = 0; i < 200; i++) expect(g.allow('a', i * 0.02)).toBe(true);
  });
  it('starts afresh when the clock goes back (a new audio context)', () => {
    const g = new NoteGate();
    for (let i = 0; i < 5; i++) g.allow('a', 500);
    expect(g.allow('a', 0)).toBe(true);
  });
  it('forgets notes long past, however many different ones have played', () => {
    const g = new NoteGate();
    for (let i = 0; i < 5000; i++) expect(g.allow(`n${i}`, i)).toBe(true);
    expect(g.allow('n0', 5000)).toBe(true);
  });
});

class Param {
  setValueAtTime(): void {}
  exponentialRampToValueAtTime(): void {}
}
class FakeContext {
  static last: FakeContext | null = null;
  currentTime = 0;
  state = 'running';
  destination = {};
  oscs = 0;
  constructor() {
    FakeContext.last = this;
  }
  resume(): void {}
  createGain() {
    return { gain: new Param(), connect() {}, disconnect() {} };
  }
  createOscillator() {
    this.oscs++;
    return {
      type: 'sine',
      frequency: new Param(),
      connect() {},
      disconnect() {},
      start() {},
      stop() {},
      onended: null,
    };
  }
}

afterEach(() => vi.unstubAllGlobals());

describe('a cue played by fifty at once', () => {
  it('one hit plays every note of its cue; fifty in a frame play each note three times; the next moment, again', () => {
    vi.stubGlobal('window', { AudioContext: FakeContext });
    vi.stubGlobal('AudioContext', FakeContext);
    unlock();
    setMuted(false);
    const ctx = FakeContext.last as FakeContext;
    ctx.currentTime = 100;
    // One hit: spearHit's two notes, the gong's six, whole.
    cues.spearHit();
    expect(ctx.oscs).toBe(2);
    ctx.currentTime = 101;
    ctx.oscs = 0;
    cues.gong();
    expect(ctx.oscs).toBe(6);
    // Fifty in one frame: each of its two notes three times, not fifty.
    ctx.currentTime = 102;
    ctx.oscs = 0;
    for (let i = 0; i < 50; i++) cues.spearHit();
    expect(ctx.oscs).toBe(2 * SAME_MAX);
    // A different sound in the same frame is not held back by them.
    cues.whump();
    expect(ctx.oscs).toBe(2 * SAME_MAX + 3);
    // And the next hit, a moment later, sounds whole.
    ctx.currentTime = 102 + SAME_WINDOW + 0.001;
    ctx.oscs = 0;
    cues.spearHit();
    expect(ctx.oscs).toBe(2);
  });
});
