import { createServer } from 'node:http';
import app from '../dist/server/index.js';

import { openTelegramGuard } from './telegram-guard.mjs';

const env = { ...process.env, telegramGuard: openTelegramGuard(process.env.STATE_DIRECTORY + '/telegram.sqlite') };
const origin = 'https://progress.natureonzoom.win';
const attempts = new Map();
const windowMs = 60_000;
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of attempts) {
    if (entry.until <= now) attempts.delete(key);
  }
}, windowMs).unref();

function exceededLimit(req) {
  // Caddy resets this header to the address of the connecting client.
  const key = req.headers['x-progress-client'] || req.socket.remoteAddress;
  const now = Date.now();
  let entry = attempts.get(key);
  if (!entry || entry.until <= now) {
    if (!entry && attempts.size >= 10_000) return true;
    entry = { count: 0, until: now + windowMs };
    attempts.set(key, entry);
  }
  return ++entry.count > 10;
}

const server = createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, async (req, res) => {
  try {
    if (!req.url.startsWith('/') || req.url.startsWith('//')) {
      res.writeHead(400).end();
      return;
    }
    const url = new URL(origin + req.url);
    if (req.method === 'POST' && url.pathname === '/api/consultations' && exceededLimit(req)) {
      res.writeHead(429, { 'Retry-After': '60', 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, code: 'rate_limited', message: 'Слишком много обращений. Попробуйте через минуту.' }));
      return;
    }
    const options = { method: req.method, headers: req.headers };
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      options.body = req;
      options.duplex = 'half';
    }
    const response = await app.fetch(new Request(url, options), env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    if (!res.headersSent) res.writeHead(400, { 'Cache-Control': 'no-store' });
    res.end();
  }
});
server.listen(Number(process.env.PORT || 18148), process.env.BIND_ADDRESS || '127.0.0.1');
