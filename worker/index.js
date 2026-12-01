import { matchesETag } from '../shared/http-cache.js';
import { handleApi } from './api.js';
import { ASSETS } from './assets.js';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com https://*.chatgpt.site",
};

export default {
  async fetch(request, env = {}, ctx) {
    try {
      const apiResponse = await handleApi(request, env, ctx);
      if (apiResponse) {
        for (const [key, value] of Object.entries(SECURITY_HEADERS)) apiResponse.headers.set(key, value);
        return apiResponse;
      }
      const url = new URL(request.url);
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405, headers: { ...SECURITY_HEADERS, Allow: 'GET, HEAD' } });
      const path = url.pathname === '/' ? '/index.html' : url.pathname;
      const asset = ASSETS[path];
      if (!asset) return new Response('Страница не найдена', { status: 404, headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' } });
      const immutable = !path.endsWith('.html') && url.searchParams.get('v') === asset.version;
      const headers = {
        ...SECURITY_HEADERS,
        'Content-Type': asset.type, 'Content-Language': 'ru', ETag: asset.etag,
        'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'public, no-cache',
      };
      if (matchesETag(request.headers.get('If-None-Match'), asset.etag)) {
        return new Response(null, { status: 304, headers });
      }
      if (request.method === 'HEAD') return new Response(null, { headers });
      const body = asset.encoding === 'base64' ? Uint8Array.from(atob(asset.data), c => c.charCodeAt(0)) : asset.data;
      return new Response(body, { headers });
    } catch {
      return Response.json({ ok: false, code: 'server_error', message: 'Не удалось выполнить запрос. Напишите центру в Instagram.' }, { status: 500, headers: { ...SECURITY_HEADERS, 'Cache-Control': 'no-store' } });
    }
  },
};
