import { STATIC } from './static.generated.js';

const decoded = new Map<string, Uint8Array>();
function body(path: string): Uint8Array {
  let b = decoded.get(path);
  if (!b) {
    b = Uint8Array.from(atob(STATIC[path]!.b64), (ch) => ch.charCodeAt(0));
    decoded.set(path, b);
  }
  return b;
}

/** Serves the embedded PWA; unknown paths fall back to index.html (SPA). */
export function serveStatic(req: Request): Response {
  const url = new URL(req.url);
  let path = url.pathname;
  if (!STATIC[path]) path = '/index.html';
  const file = STATIC[path];
  if (!file) return new Response('Not found', { status: 404 });
  const immutable = path.startsWith('/assets/');
  return new Response(body(path), {
    headers: {
      'content-type': file.type,
      'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      ...(path === '/index.html'
        ? {
            'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
            'permissions-policy': 'camera=(), microphone=(), geolocation=()',
          }
        : {}),
    },
  });
}
