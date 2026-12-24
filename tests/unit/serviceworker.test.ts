import { describe, expect, it } from 'vitest';
import sw from '../../public/sw.js?raw';

const SITE = 'https://game.example/';

/** public/sw.js with a pretend network and cache: what it answers when the browser opens an address, or a page asks for one. */
async function opened(path: string, net: () => Promise<Response>, keep: Record<string, string>) {
  const on: Record<string, (e: unknown) => void> = {};
  const self = {
    registration: { scope: SITE },
    location: new URL(`${SITE}sw.js`),
    addEventListener: (k: string, f: (e: unknown) => void) => {
      on[k] = f;
    },
  };
  const match = async (u: string | { url: string }) => {
    const url = typeof u === 'string' ? u : u.url;
    return url in keep ? new Response(keep[url]) : undefined;
  };
  const caches = {
    match,
    open: async () => ({ match, put: async () => {}, keys: async () => [] }),
  };
  new Function('self', 'caches', 'fetch', sw)(self, caches, net);
  let said: Promise<Response> | null = null;
  on.fetch?.({
    request: {
      url: new URL(path, SITE).href,
      method: 'GET',
      mode: path.startsWith('https:') ? 'no-cors' : 'navigate',
      cache: 'default',
    },
    respondWith: (r: Promise<Response>) => {
      said = r;
    },
    waitUntil: () => {},
  });
  const res = (await said) as Response | null;
  return { status: res?.status, text: await res?.text() };
}

/**
 * What public/sw.js has in the cache once a new version of it is installed over an old game: some of it out of reach, or
 * still the old one at the host.
 */
async function updated(kept: string[], lost: string[] = [], stale: string[] = []) {
  const on: Record<string, (e: unknown) => void> = {};
  const self = {
    registration: { scope: SITE },
    location: new URL(`${SITE}sw.js`),
    skipWaiting: () => {},
    addEventListener: (k: string, f: (e: unknown) => void) => {
      on[k] = f;
    },
  };
  const net = async (url: string) => {
    if (lost.some((end) => url.endsWith(end))) throw new TypeError('no signal');
    if (stale.includes(url)) return new Response(OLD);
    return new Response(url === SITE ? '<script src="./assets/new.js"></script>' : 'new');
  };
  const has = new Map(kept.map((url) => [url, OLD]));
  const cache = {
    match: async (url: string) => (has.has(url) ? new Response(has.get(url)) : undefined),
    put: async (url: string, res: Response) => {
      has.set(url, await res.text());
    },
    addAll: async (urls: string[]) => {
      await Promise.all(urls.map(net));
      for (const url of urls) has.set(url, 'new');
    },
    keys: async () => [...has.keys()].map((url) => ({ url })),
    delete: async (r: { url: string }) => has.delete(r.url),
  };
  new Function('self', 'caches', 'fetch', sw)(self, { open: async () => cache }, net);
  let done: Promise<unknown> = Promise.resolve();
  on.install?.({
    waitUntil: (p: Promise<unknown>) => {
      done = p;
    },
  });
  await done;
  return Object.fromEntries(
    [...has].map(([url, v]) => [url.replace(SITE, './'), v === OLD ? 'old' : 'new']),
  );
}

/** Anything of the game from when its font came from Google. */
const OLD =
  '<link href="https://fonts.googleapis.com/css2?family=Grandstander"><script src="./assets/old.js"></script>';

describe('the installed game, a new version put out', () => {
  // As it was when the font came from Google.
  const theirs = [
    'https://fonts.googleapis.com/css2?family=Grandstander:wght@500;700;800&display=swap',
    'https://fonts.gstatic.com/s/grandstander/v20/latin.woff2',
  ];
  const before = [SITE, `${SITE}assets/old.js`, `${SITE}guide.html`, ...theirs];
  const page = { './': 'new', './assets/new.js': 'new' };
  const guide = { './guide.html': 'new' };
  const font = {
    './fonts/grandstander.css': 'new',
    './fonts/grandstander-latin.woff2': 'new',
  };
  const google = Object.fromEntries(theirs.map((url) => [url, 'old']));

  it('keeps the page, its script, its guide and its font, and lets go of the font from elsewhere', async () => {
    expect(await updated(before)).toEqual({ ...page, ...guide, ...font });
    expect(await updated([])).toEqual({ ...page, ...guide, ...font });
  });

  it('with the signal lost part way, keeps what came, and the old lettering while an old page needs it', async () => {
    expect(await updated(before, ['new.js'])).toEqual({
      './': 'old',
      './assets/old.js': 'old',
      ...guide,
      ...font,
      ...google,
    });
    expect(await updated(before, ['guide.html'])).toEqual({
      ...page,
      './guide.html': 'old',
      ...font,
      ...google,
    });
    // The font itself lost: no page needs the old one, and the new one comes with the next opening.
    expect(await updated(before, ['.woff2'])).toEqual({ ...page, ...guide });
  });

  it('keeps the old lettering while the host still hands out the old page, just after a release', async () => {
    expect(await updated(before, [], [SITE])).toEqual({
      './': 'old',
      './assets/old.js': 'old',
      ...guide,
      ...font,
      ...google,
    });
  });
});

describe('the installed game, opened', () => {
  const keep = { [SITE]: 'the kept game', [`${SITE}guide.html`]: 'the kept guide' };
  const says = (status: number) => async () => new Response('from the host', { status });

  it('plays what it kept when the host answers with an error, and the guide likewise', async () => {
    for (const status of [500, 502, 503, 404])
      expect(await opened('', says(status), keep)).toEqual({ status: 200, text: 'the kept game' });
    expect((await opened('guide.html', says(503), keep)).text).toBe('the kept guide');
  });

  it('shows the host its own way with nothing kept, and a page that is not there is not there', async () => {
    expect(await opened('', says(503), {})).toEqual({ status: 503, text: 'from the host' });
    expect((await opened('nowhere.html', says(404), keep)).status).toBe(404);
  });

  it('takes a good page from the host, and what it kept with no signal', async () => {
    expect((await opened('', says(200), keep)).text).toBe('from the host');
    const none = async () => {
      throw new TypeError('no signal');
    };
    expect((await opened('', none, keep)).text).toBe('the kept game');
  });

  it('letters an old game, its update cut short, from what it kept of the font, and asks Google for none of it', async () => {
    const asked: string[] = [];
    const net = async () => {
      asked.push('Google');
      return new Response('from Google');
    };
    const font = 'https://fonts.gstatic.com/s/grandstander/v20/latin.woff2';
    expect((await opened(font, net, { ...keep, [font]: 'the kept font' })).text).toBe(
      'the kept font',
    );
    expect(asked).toEqual([]);
    expect((await opened(font, net, keep)).text).toBe('from Google');
  });
});
