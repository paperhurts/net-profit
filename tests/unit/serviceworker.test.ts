import { describe, expect, it } from 'vitest';
import sw from '../../public/sw.js?raw';

const SITE = 'https://game.example/';

/** public/sw.js with a pretend network and cache: what it answers when the browser opens an address. */
async function opened(path: string, net: () => Promise<Response>, keep: Record<string, string>) {
  const on: Record<string, (e: unknown) => void> = {};
  const self = {
    registration: { scope: SITE },
    location: new URL(`${SITE}sw.js`),
    addEventListener: (k: string, f: (e: unknown) => void) => {
      on[k] = f;
    },
  };
  const match = async (u: string) => (u in keep ? new Response(keep[u]) : undefined);
  const caches = {
    match,
    open: async () => ({ match, put: async () => {}, keys: async () => [] }),
  };
  new Function('self', 'caches', 'fetch', sw)(self, caches, net);
  let said: Promise<Response> | null = null;
  on.fetch?.({
    request: { url: SITE + path, method: 'GET', mode: 'navigate', cache: 'default' },
    respondWith: (r: Promise<Response>) => {
      said = r;
    },
    waitUntil: () => {},
  });
  const res = (await said) as Response | null;
  return { status: res?.status, text: await res?.text() };
}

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
});
