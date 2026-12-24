/**
 * Your game on another device, for the owner's dad: he plays on his phone and
 * wanted to pick the same game up on his laptop. There are no accounts, so the
 * game itself travels: the save, squeezed small, in a link (…/#game=…). Opened,
 * the link asks before it replaces the game on that device. A phone's home-screen
 * app keeps a game of its own, apart from the browser's, and cannot be opened
 * from a link, so the game also takes the link pasted in. What a link carries is a
 * copy, with a save code of its own (linkCopy); the save code (state/cloud.ts) is
 * what carries the same game on.
 */

import { STEPS, type Story, stepsDone } from '../ui/tester';

/** What starts a game in a link, after the #. */
export const GAME_HASH = 'game=';

/** A code that is the save squeezed; one that starts 'j' is the save as it is, for a browser that cannot squeeze. */
const SQUEEZED = 'z';
const PLAIN = 'j';

const canSqueeze = (): boolean => {
  // Asked for by name: some that squeeze (Chrome before 103) do not know this way of it, and say so by throwing.
  try {
    return !!new CompressionStream('deflate-raw') && !!new DecompressionStream('deflate-raw');
  } catch {
    return false;
  }
};

function toB64url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

async function through(bytes: Uint8Array, stream: CompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** Far more than any game comes to (a late one is a few KB). A link is anybody's: a short one can swell to gigabytes. */
const CODE_MAX = 400_000;
const JSON_MAX = 2_000_000;

/** Unsqueezed a piece at a time, and given up on past JSON_MAX, before it fills the phone. */
async function inflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > JSON_MAX) {
      await reader.cancel().catch(() => {});
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** A save (its JSON) as a code for a link. */
export async function packGame(json: string): Promise<string> {
  const bytes = new TextEncoder().encode(json);
  if (canSqueeze()) {
    try {
      return SQUEEZED + toB64url(await through(bytes, new CompressionStream('deflate-raw')));
    } catch {
      // Fall through to the plain code.
    }
  }
  return PLAIN + toB64url(bytes);
}

/**
 * A save as the plain code, made at once: for the last one as the page goes, which has no time to wait while it is
 * squeezed.
 */
export function packPlain(json: string): string {
  return PLAIN + toB64url(new TextEncoder().encode(json));
}

/**
 * A game as a link carries it: a copy, without its save code or when that was last told. The code says whose copy
 * online it is, so with it a friend who opened a link played on under it, and saved over the game it came from. Loaded
 * with no code, the game makes one of its own and tells it. Taken out as a link is made, and again as one is opened,
 * for the links sent before this (2026-12-24). Null if it is not a game, or will not be copied: never the game as it
 * came, with the code still in it.
 */
export function linkCopy(json: string): string | null {
  try {
    const o: unknown = JSON.parse(json);
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const { saveCode: _code, codeTold: _told, ...game } = o as Record<string, unknown>;
    return JSON.stringify(game);
  } catch {
    return null;
  }
}

/** Why a code would not open: not a game at all, or squeezed and this browser cannot unsqueeze it. */
export type Unpacked = { json: string } | { fault: 'bad' | 'old' };

/** A code back to the save's JSON. It is not checked here to be a save; the game reads it as one. */
export async function unpackGame(code: string): Promise<Unpacked> {
  if (code.length > CODE_MAX) return { fault: 'bad' };
  const bytes = fromB64url(code.slice(1));
  if (!bytes?.length) return { fault: 'bad' };
  try {
    if (code[0] === PLAIN) return { json: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
    if (code[0] !== SQUEEZED) return { fault: 'bad' };
    if (!canSqueeze()) return { fault: 'old' };
    const out = await inflate(bytes);
    if (!out) return { fault: 'bad' };
    return { json: new TextDecoder('utf-8', { fatal: true }).decode(out) };
  } catch {
    return { fault: 'bad' };
  }
}

/** The code in anything pasted or opened: a whole link, a bare #game=…, or the code alone; null if none. */
export function gameCode(text: string): string | null {
  const t = text.trim();
  const at = t.indexOf(`#${GAME_HASH}`);
  const code =
    at >= 0
      ? t.slice(at + GAME_HASH.length + 1)
      : t.startsWith(GAME_HASH)
        ? t.slice(GAME_HASH.length)
        : t;
  const c = code.replace(/\s+/g, '');
  return /^[zj][A-Za-z0-9_-]{8,}$/.test(c) ? c : null;
}

/** The link to a game: the page's own address, without its #…, and the code. */
export function gameLink(href: string, code: string): string {
  const at = href.indexOf('#');
  return `${at >= 0 ? href.slice(0, at) : href}#${GAME_HASH}${code}`;
}

/** Whether some JSON is a game's save, near enough to load: an object with its coins. */
export function looksLikeSave(json: string): boolean {
  try {
    const o: unknown = JSON.parse(json);
    return (
      !!o &&
      typeof o === 'object' &&
      !Array.isArray(o) &&
      typeof (o as { coins?: unknown }).coins === 'number'
    );
  } catch {
    return false;
  }
}

/** A game in a few words, to tell two apart: its day, its coins, and the last boss it is past. */
export function gameSummary(d: Story & { day: number; coins: number }): string {
  const n = stepsDone(d);
  const past = n > 0 ? `, past ${STEPS[n - 1]?.short}` : '';
  return `day ${d.day}, ${Math.floor(d.coins).toLocaleString('en-US')} coins${past}`;
}
