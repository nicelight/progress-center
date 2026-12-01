import { createHash } from 'node:crypto';
import { matchesETag } from '../shared/http-cache.js';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname, sep } from 'node:path';
import { handleApi } from '../worker/api.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const webroot = resolve(root, 'web');
const argv = process.argv.slice(2), portArgument = argv.indexOf('--port');
const port = Number(process.env.PORT || (portArgument >= 0 ? argv[portArgument + 1] : 3000));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
async function readQAPayload(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16 * 1024) return null;
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return null; }
}
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    // Development-only visible QA surfaces. Never included in the deployed Worker.
    if (url.pathname === '/__qa/mobile') {
      const width = Math.min(800, Math.max(320, Number(url.searchParams.get('width')) || 390));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(`<!doctype html><html lang="ru"><meta charset="utf-8"><title>Проверка мобильной версии · PROGRESS</title><style>body{margin:0;background:#dfe5eb;display:grid;place-content:center;min-height:100vh;font:14px sans-serif;color:#304d6d}p{margin:8px;text-align:center}iframe{width:${width}px;height:830px;border:0;background:white;box-shadow:0 5px 40px #20394c22;border-radius:16px}</style><p>Мобильный макет · ${width} px</p><iframe src="/" title="Мобильный сайт PROGRESS"></iframe></html>`); return;
    }
    if (url.pathname === '/__qa/chat') {
      const channel = url.searchParams.get('channel') === 'telegram' ? 'Telegram' : 'Instagram';
      const text = (url.searchParams.get('text') || '').slice(0, 4000);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Проверка перехода в ${channel}</title><style>body{max-width:640px;margin:60px auto;padding:24px;font:18px/1.6 sans-serif;color:#304d6d;background:#f4f7fa}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:white;padding:24px;border-radius:16px;font:inherit}small{display:block}a{color:inherit}</style><h1>Переход в ${channel}</h1><p>Локальная проверка: настоящий чат центра не открывался, сообщения не отправлялись.</p><pre>${escapeHTML(text)}</pre><small>Это проверка подготовленного приветствия и короткого кода анкеты.</small><p><a href="/__qa/consultation">Вернуться к проверке сайта</a></p></html>`); return;
    }
    const referrer = new URL(req.headers.referer || 'http://localhost');
    const localConsultationQA = referrer.pathname === '/__qa/consultation';
    const scenario = referrer.searchParams.get('scenario');
    if (localConsultationQA && url.pathname === '/api/config') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ telegramReady: scenario !== 'notconfigured', telegramContactUrl: 'https://t.me/+992927500555' })); return;
    }
    if (localConsultationQA && url.pathname === '/api/consultations' && req.method === 'POST') {
      // These fixtures simulate transport outcomes only. They never call handleApi
      // with credentials or perform an outbound fetch, even for the "sent" fixture.
      const payload = await readQAPayload(req);
      const uncertain = scenario === 'unknown';
      const notConfigured = scenario === 'notconfigured';
      const requestId = typeof payload?.requestId === 'string' ? payload.requestId : '';
      const status = !payload ? 400 : uncertain ? 502 : notConfigured ? 503 : 200;
      const body = !payload
        ? { ok: false, code: 'invalid_json', message: 'Некорректная локальная фикстура.', retryable: false }
        : uncertain
          ? { ok: false, code: 'delivery_unknown', message: 'Локальная проверка неизвестной доставки.', retryable: false }
          : notConfigured
            ? { ok: false, code: 'telegram_not_configured', message: 'Локальная проверка: уведомления не подключены.', retryable: false }
            : { ok: true, status: 'sent', requestId, referenceCode: requestId.slice(0, 8).toUpperCase(), message: 'Локальная проверка успешного ответа. Сообщение не отправлялось.' };
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body)); return;
    }
    if (url.pathname.startsWith('/api/')) {
      const request = new Request(url, { method: req.method, headers: req.headers, ...(req.method === 'GET' || req.method === 'HEAD' ? {} : { body: req, duplex: 'half' }) });
      const response = await handleApi(request, {}, {});
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer())); return;
    }
    const filename = url.pathname === '/questionnaire.js' ? resolve(root, 'shared/questionnaire.js') : resolve(webroot, '.' + decodeURIComponent(url.pathname === '/' || url.pathname === '/__qa/consultation' ? '/index.html' : url.pathname));
    if (filename !== resolve(root, 'shared/questionnaire.js') && !filename.startsWith(webroot + sep)) { res.writeHead(403); res.end(); return; }
    if (!(await stat(filename)).isFile()) { res.writeHead(404); res.end(); return; }
    const buffer = await readFile(filename);
    const body = url.pathname === '/__qa/consultation' ? buffer.toString().replace('</body>', '<div style="position:fixed;bottom:0;left:0;z-index:99;background:#fff0cd;color:#684e22;padding:6px 12px;font:12px sans-serif">Локальная проверка. Чат центра не открывается. Сообщения не отправляются.</div></body>') : buffer;
    const isQA = url.pathname.startsWith('/__qa/');
    const etag = 'W/"' + createHash('sha256').update(body).digest('hex').slice(0, 32) + '"';
    const headers = { 'Content-Type': types[extname(filename)] || 'application/octet-stream', 'Cache-Control': isQA ? 'no-store' : 'no-cache', ETag: etag };
    if (!isQA && ['GET', 'HEAD'].includes(req.method) && matchesETag(req.headers['if-none-match'], etag)) {
      res.writeHead(304, headers).end(); return;
    }
    res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(404); res.end('Not found'); }
});
server.listen(port, '0.0.0.0', () => console.log(`Local: http://0.0.0.0:${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
