import { defineConfig } from 'vitest/config';

/**
 * What the published page may run and reach: its own script, its own guide, the online saves, and the font. The game is
 * built of a good deal of HTML from saves, and a save can come from anyone's link; if a hole ever opens there, no script
 * runs through it. In the build only, since the dev server works by injecting scripts of its own.
 */
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data:",
  // The online saves (src/state/cloud.ts), the check for a new version, and what the service worker keeps.
  "connect-src 'self' https://pbswebsavanetmieodsf.supabase.co https://fonts.googleapis.com https://fonts.gstatic.com",
  "frame-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export default defineConfig({
  // Relative asset URLs, so one build works at net-profit.paperhurts.dev, under
  // `vite preview`, and at the old paperhurts.dev/net-profit/ path while it redirects.
  base: './',
  plugins: [
    {
      name: 'content-policy',
      apply: 'build',
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY },
          injectTo: 'head-prepend',
        },
      ],
    },
  ],
  // Other projects on this machine own 5173 (Reader dev), 4173 (Reader prod) and
  // more via server-start. Net Profit takes 4830 for dev and 4831 for preview and the
  // smoke test, strictly, so a busy port fails loudly instead of drifting.
  // Phones reach the dev server over Tailscale by name (minerva.neko-panga.ts.net).
  // Vite blocks unknown hostnames against DNS rebinding, so allow the tailnet.
  server: { port: 4830, strictPort: true, allowedHosts: ['.ts.net'] },
  preview: { port: 4831, strictPort: true },
  build: { target: 'es2022' },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    // Several play a whole fight hundreds of times over. A second or two alone, but past Vitest's own 5 s limit on a busy
    // machine, where a different one failed each time (2026-12-24).
    testTimeout: 30_000,
    // Phase 1 brings the first pure modules and their tests.
    passWithNoTests: true,
  },
});
