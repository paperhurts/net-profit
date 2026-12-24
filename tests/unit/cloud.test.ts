import { describe, expect, it } from 'vitest';
import {
  aheadBy,
  type Cloud,
  furtherOn,
  getGame,
  makeCode,
  makeDevice,
  PLAYED_MAX,
  putGame,
  readCode,
  readOnline,
  WORDS,
} from '../../src/state/cloud';
import { type Bounds, parseSave, serializeSave } from '../../src/state/save';

const at: Cloud = { url: 'https://x.supabase.co', key: 'sb_publishable_abc' };
type Call = { url: string; init: RequestInit };
const none = { earned: 0, played: 0 };
const here = { device: '0123456789abcdef', seen: null };
const answer = (body: unknown, status = 200) => {
  const calls: Call[] = [];
  const f = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  };
  return { calls, f };
};

describe('save codes', () => {
  it('are made of 256 short words, each easy to type', () => {
    expect(WORDS).toHaveLength(256);
    expect(new Set(WORDS).size).toBe(256);
    for (const w of WORDS) expect(w).toMatch(/^[a-z]{3,7}$/);
  });

  it('are four of them, one for each random byte', () => {
    expect(makeCode([0, 1, 2, 255])).toBe(`${WORDS[0]}-${WORDS[1]}-${WORDS[2]}-${WORDS[255]}`);
    expect(makeCode([256 + 3, 0, 0, 0]).split('-')[0]).toBe(WORDS[3]);
  });

  it('are read however they are typed, and only if they are four of the words', () => {
    expect(readCode('Otter Maple  reef, COVE')).toBe('otter-maple-reef-cove');
    expect(readCode(' otter-maple-reef-cove\n')).toBe('otter-maple-reef-cove');
    expect(readCode('otter maple reef')).toBeNull();
    expect(readCode('otter maple reef cove sun')).toBeNull();
    expect(readCode('otter maple reef zzzz')).toBeNull();
    expect(readCode('https://example.com/#game=zAbc')).toBeNull();
  });
});

describe('the game online', () => {
  it('is put there by the save function, under its code, with how far it has been played', async () => {
    const { calls, f } = answer({
      saved: true,
      earned: 1200,
      played: 5,
      at: '2026-10-16T16:00:00Z',
    });
    const far = { earned: 1200.7, played: 3_600_000.4 };
    const r = await putGame('otter-maple-reef-cove', 'zGAME', far, here, { cloud: at, f });
    expect(calls[0]?.init.keepalive).toBe(false);
    expect(r).toEqual({ saved: true, earned: 1200, played: 5 });
    const c = calls[0] as Call;
    expect(c.url).toBe('https://x.supabase.co/rest/v1/rpc/np_save_game');
    expect(c.init.method).toBe('POST');
    expect(JSON.parse(String(c.init.body))).toEqual({
      p_code: 'otter-maple-reef-cove',
      p_game: 'zGAME',
      p_earned: 1200,
      p_played: 3_600_000,
      p_device: '0123456789abcdef',
    });
    const h = c.init.headers as Record<string, string>;
    expect(h.apikey).toBe('sb_publishable_abc');
    // A publishable key goes as the key alone; a legacy one as a token too.
    expect(h.authorization).toBeUndefined();
    const legacy = answer({ saved: true, earned: 1 });
    await putGame('otter-maple-reef-cove', 'zGAME', none, here, {
      cloud: { ...at, key: 'eyJabc' },
      f: legacy.f,
    });
    const lc = legacy.calls[0] as Call;
    expect((lc.init.headers as Record<string, string>).authorization).toBe('Bearer eyJabc');
  });

  it('outlives the page when it is asked to, as the page goes', async () => {
    const { calls, f } = answer({ saved: true, earned: 0, played: 0 });
    await putGame('otter-maple-reef-cove', 'jGAME', none, here, { cloud: at, f, keepalive: true });
    expect(calls[0]?.init.keepalive).toBe(true);
  });

  it('goes nowhere from a browser a program is driving, unless a test says otherwise', async () => {
    const g = globalThis as { __npCloudOff?: boolean };
    const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const { calls, f } = answer({ saved: true, earned: 0, played: 0 });
    const put = () => putGame('otter-maple-reef-cove', 'z', none, here, { cloud: at, f });
    try {
      Object.defineProperty(globalThis, 'navigator', {
        value: { webdriver: true },
        configurable: true,
      });
      expect(await put()).toBe('down');
      expect(calls).toHaveLength(0);
      g.__npCloudOff = false;
      expect(await put()).toMatchObject({ saved: true });
    } finally {
      delete g.__npCloudOff;
      if (was) Object.defineProperty(globalThis, 'navigator', was);
      else delete (globalThis as { navigator?: unknown }).navigator;
    }
    expect(await put()).toMatchObject({ saved: true });
  });

  it('says when it was refused, because the game there has been played further', async () => {
    const { f } = answer({ saved: false, earned: 9000 });
    expect(await putGame('otter-maple-reef-cove', 'zOLD', none, here, { cloud: at, f })).toEqual({
      saved: false,
      earned: 9000,
      played: 0,
    });
  });

  it('says how far on the game online was when this device last knew of it', async () => {
    const { calls, f } = answer({ saved: true, earned: 1, played: 2 });
    const seen = { earned: 7, played: 8 };
    await putGame(
      'otter-maple-reef-cove',
      'zGAME',
      { earned: 9, played: PLAYED_MAX * 2 },
      { ...here, seen },
      { cloud: at, f },
    );
    expect(JSON.parse(String(calls[0]?.init.body))).toMatchObject({
      p_played: PLAYED_MAX,
      p_seen_earned: 7,
      p_seen_played: 8,
    });
  });

  it('is fetched by its code, or is not there', async () => {
    const there = { game: 'zGAME', earned: 9000, played: 60, device: 'abcdefgh' };
    const got = answer({ ...there, at: '2026-10-16T16:00:00Z' });
    expect(await getGame('otter-maple-reef-cove', { cloud: at, f: got.f })).toEqual({
      ...there,
      at: '2026-10-16T16:00:00Z',
    });
    // From before games said more.
    const old = answer({ game: 'zGAME', earned: 9000, at: '', device: null });
    expect(await getGame('otter-maple-reef-cove', { cloud: at, f: old.f })).toEqual({
      ...there,
      played: 0,
      device: '',
      at: '',
    });
    expect(got.calls[0]?.url).toBe('https://x.supabase.co/rest/v1/rpc/np_load_game');
    expect(await getGame('otter-maple-reef-cove', { cloud: at, f: answer(null).f })).toBeNull();
  });

  it('never throws: unreached, asleep, refused by the server, or with no address, it is down', async () => {
    const thrown = async () => {
      throw new TypeError('offline');
    };
    expect(await putGame('otter-maple-reef-cove', 'z', none, here, { cloud: at, f: thrown })).toBe(
      'down',
    );
    expect(await getGame('otter-maple-reef-cove', { cloud: at, f: thrown })).toBe('down');
    // A paused project answers 540.
    const asleep = answer({ message: 'paused' }, 540);
    expect(
      await putGame('otter-maple-reef-cove', 'z', none, here, { cloud: at, f: asleep.f }),
    ).toBe('down');
    const nowhere = answer({});
    expect(
      await getGame('otter-maple-reef-cove', { cloud: { url: '', key: '' }, f: nowhere.f }),
    ).toBe('down');
    expect(nowhere.calls).toHaveLength(0);
  });
});

const bounds: Bounds = {
  maxLevel: 5,
  paints: 10,
  stages: 5,
  species: 12,
  worldSize: 4800,
  deep: 9000,
  holdCaps: [10, 20, 30, 40, 50, 60],
};

describe('what a device knows of the game online', () => {
  it('is kept for the one code, and is nothing for another, or if it is not what was kept', () => {
    const k = { code: 'otter-maple-reef-cove', ...here, seen: { earned: 5, played: 6 } };
    expect(readOnline(JSON.stringify(k), k.code)).toEqual(k);
    expect(readOnline(JSON.stringify({ ...k, seen: null }), k.code)?.seen).toBeNull();
    expect(readOnline(JSON.stringify({ ...k, seen: { earned: 'x' } }), k.code)?.seen).toBeNull();
    expect(readOnline(JSON.stringify(k), 'seal-pine-moon-kite')).toBeNull();
    for (const bad of [null, '', '{', '7', '[]', JSON.stringify({ ...k, device: 'NO' })])
      expect(readOnline(bad, k.code)).toBeNull();
  });

  it('has a word for the device, of the letters the online saves take', () => {
    expect(makeDevice([0, 1, 2, 253, 254, 255, 16, 17])).toBe('000102fdfeff1011');
    expect(makeDevice([])).toMatch(/^[a-z0-9]{8,32}$/);
  });
});

describe('which of two games is further on', () => {
  const H = 3_600_000;
  it('is the one that has earned more, and of two that have earned the same, the one longer in hand', () => {
    const phone = { earned: 100, played: 2 * H };
    expect(furtherOn(phone, { earned: 100, played: H })).toBe(true);
    expect(furtherOn({ earned: 100, played: H }, phone)).toBe(false);
    expect(furtherOn(phone, phone)).toBe(false);
    expect(furtherOn({ earned: 101, played: 0 }, phone)).toBe(true);
    expect(furtherOn({ earned: 99, played: 9 * H }, phone)).toBe(false);
  });

  it('is said in words, for two that look alike', () => {
    const b = { earned: 100, played: H };
    expect(aheadBy({ earned: 105, played: 0 }, b)).toBe('with more sold');
    expect(aheadBy({ earned: 100, played: H + 4000 }, b)).toBe('played a minute longer');
    expect(aheadBy({ earned: 100, played: H + 12 * 60_000 }, b)).toBe('played 12 minutes longer');
    expect(aheadBy({ earned: 100, played: 4 * H }, b)).toBe('played 3 hours longer');
  });

  it('is kept in the save, past what a whole number of 32 bits holds, and never a number that is not one', () => {
    const read = (played: unknown) =>
      parseSave(JSON.stringify({ coins: 5, played }), bounds).played;
    for (const n of [0, 1, 3e9, PLAYED_MAX]) {
      expect(read(n)).toBe(n);
      const s = parseSave(JSON.stringify({ coins: 5, played: n }), bounds);
      expect(parseSave(serializeSave(s), bounds).played).toBe(n);
    }
    expect(read(1234.9)).toBe(1234);
    expect(read(1e300)).toBe(PLAYED_MAX);
    for (const bad of [-1, 'x', null, {}, true]) expect(read(bad)).toBe(0);
  });

  it('is told from the days sailed in a save from before it was kept, the later one further on', () => {
    const old = (day: number, clock: number) =>
      parseSave(JSON.stringify({ coins: 5, day, trip: { x: 0, y: 0, h: 0, clock } }), bounds)
        .played;
    expect(old(1, 0)).toBe(0);
    expect(old(3, 0.5)).toBe(2.5 * 300_000);
    expect(old(3, 0.6)).toBeGreaterThan(old(3, 0.5));
    expect(old(4, 0.1)).toBeGreaterThan(old(3, 0.9));
    expect(parseSave(null, bounds).played).toBe(0);
    expect(parseSave(JSON.stringify({ coins: 5, day: 2e9 }), bounds).played).toBe(PLAYED_MAX);
  });
});

describe('the save code in the save', () => {
  it('is none in an old save, and kept once made, with when it was last shown', () => {
    const s = parseSave(JSON.stringify({ coins: 5 }), bounds);
    expect(s.saveCode).toBe('');
    expect(s.codeTold).toBe(0);
    s.saveCode = 'otter-maple-reef-cove';
    s.codeTold = 1_790_000_000_000;
    const t = parseSave(serializeSave(s), bounds);
    expect(t.saveCode).toBe('otter-maple-reef-cove');
    expect(t.codeTold).toBe(1_790_000_000_000);
  });

  it('is dropped if it is not a code', () => {
    for (const bad of ['otter', 'Otter-Maple-Reef-Cove', 'otter-maple-reef-zzzz', 7])
      expect(parseSave(JSON.stringify({ coins: 5, saveCode: bad }), bounds).saveCode).toBe('');
  });
});
