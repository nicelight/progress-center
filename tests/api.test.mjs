import test from 'node:test';
import assert from 'node:assert/strict';
import { handleApi } from '../worker/api.js';
import { VERSION, getQuestions, validateAnswers } from '../shared/questionnaire.js';

const origin = 'https://progress.example';
const env = { TELEGRAM_BOT_TOKEN: '123456:TEST_TOKEN_NOT_REAL', TELEGRAM_CHAT_ID: '123456789' };
const defaultContactUrl = 'https://t.me/+992927500555';

function answersFor(ageMonths, largest = false) {
  return Object.fromEntries(getQuestions(ageMonths).map((question) => {
    const options = question.options;
    if (question.type === 'multi') {
      const normal = options.filter((option) => !['none', 'unknown'].includes(option.value));
      return [question.id, largest ? normal.map((option) => option.value) : [options.find((option) => option.value === 'none')?.value ?? options[0].value]];
    }
    if (question.id === 'regression') return [question.id, largest ? 'yes' : 'no'];
    if (question.id === 'daily') return [question.id, largest ? 'often' : 'no'];
    return [question.id, largest ? 'emerging' : (options.find((option) => option.value === 'yes')?.value ?? options[0].value)];
  }));
}

function data(overrides = {}) {
  const ageMonths = overrides.ageMonths ?? 30;
  return {
    channel: 'instagram', ageMonths,
    chronologicalAgeMonths: ageMonths, correctedAge: false,
    answers: answersFor(ageMonths), consent: true, questionnaireVersion: VERSION,
    requestId: 'd799101f-5aef-4c42-a1ea-242a789ae747', website: '', ...overrides,
  };
}

function request(body = data(), headers = {}) {
  return new Request(`${origin}/api/consultations`, {
    method: 'POST', headers: { Origin: origin, 'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function spyNoSend(t) {
  return t.mock.method(globalThis, 'fetch', () => { assert.fail('No external call expected'); });
}

test('non-API routes pass through and config exposes no secret', async () => {
  assert.equal(await handleApi(new Request(`${origin}/`), env), null);
  const off = await handleApi(new Request(`${origin}/api/config`), {});
  assert.deepEqual(await off.json(), { telegramReady: false, telegramContactUrl: defaultContactUrl });
  const on = await handleApi(new Request(`${origin}/api/config`), env);
  assert.deepEqual(await on.json(), { telegramReady: true, telegramContactUrl: defaultContactUrl });
  assert.match(on.headers.get('Cache-Control'), /no-store/);
  assert.equal(on.headers.get('Access-Control-Allow-Origin'), null);
});

test('contact config accepts only HTTPS t.me username or phone links without query', async () => {
  for (const [configured, expected] of [
    ['', defaultContactUrl],
    ['https://t.me/Example_center', 'https://t.me/Example_center'],
    [' https://t.me/Example_center/ ', 'https://t.me/Example_center'],
    ['https://t.me/+992927500555', defaultContactUrl],
    ['https://t.me/+1234567890', 'https://t.me/+1234567890'],
    ['http://t.me/Example_center', defaultContactUrl],
    ['https://t.me.evil.example/Example_center', defaultContactUrl],
    ['https://evil.example/Example_center', defaultContactUrl],
    ['https://t.me@evil.example/Example_center', defaultContactUrl],
    ['https://user:secret@t.me/Example_center', defaultContactUrl],
    ['https://t.me:8443/Example_center', defaultContactUrl],
    ['https://t.me/Example_center?text=untrusted', defaultContactUrl],
    ['https://t.me/Example_center#fragment', defaultContactUrl],
    ['https://t.me/share', defaultContactUrl],
    ['https://t.me/joinchat/abcdef', defaultContactUrl],
    ['https://t.me/+notaphone', defaultContactUrl],
    ['https://t.me/%2b1234567890', defaultContactUrl],
    ['javascript:alert(1)', defaultContactUrl],
    ['not a URL', defaultContactUrl],
  ]) {
    const response = await handleApi(new Request(`${origin}/api/config`), { ...env, TELEGRAM_CONTACT_URL: configured });
    assert.equal((await response.json()).telegramContactUrl, expected, configured);
  }
});

test('consent must be explicitly true', async (t) => {
  spyNoSend(t);
  for (const consent of [false, undefined, 'true', 1]) {
    const response = await handleApi(request(data({ consent })), env);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, 'consent_required');
  }
});

test('unconfigured Telegram never reports success or sends', async (t) => {
  spyNoSend(t);
  const response = await handleApi(request(), {});
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, 'telegram_not_configured');
});

test('rejects foreign origin, missing origin, and cross-site metadata', async (t) => {
  spyNoSend(t);
  for (const headers of [
    { Origin: 'https://other.example' },
    { Origin: 'null' },
    { 'Sec-Fetch-Site': 'cross-site' },
    { 'Sec-Fetch-Site': 'same-site' },
  ]) {
    const response = await handleApi(request(data(), headers), env);
    assert.equal(response.status, 403);
  }
  const without = request();
  without.headers.delete('Origin');
  assert.equal((await handleApi(without, env)).status, 403);
});

test('requires JSON and rejects malformed or oversized request', async (t) => {
  spyNoSend(t);
  assert.equal((await handleApi(request('{}', { 'Content-Type': 'text/plain' }), env)).status, 415);
  assert.equal((await handleApi(request('{'), env)).status, 400);
  assert.equal((await handleApi(request(' '.repeat(17 * 1024), { 'Content-Length': '1' }), env)).status, 413);
  assert.equal((await handleApi(request('{}', { 'Content-Length': String(17 * 1024) }), env)).status, 413);
});

test('checks bytes received from a stream independently of Content-Length', async (t) => {
  spyNoSend(t);
  let cancelled = false;
  let chunks = 0;
  const body = new ReadableStream({
    pull(controller) { chunks += 1; controller.enqueue(new Uint8Array(9000)); },
    cancel() { cancelled = true; },
  });
  const req = new Request(`${origin}/api/consultations`, {
    method: 'POST', duplex: 'half', body,
    headers: { Origin: origin, 'Content-Type': 'application/json', 'Content-Length': '1' },
  });
  const response = await handleApi(req, env);
  assert.equal(response.status, 413);
  assert.equal(cancelled, true);
  assert.ok(chunks <= 3);
});

test('rejects stale version, incomplete answers, invalid channels, and honeypot', async (t) => {
  spyNoSend(t);
  for (const [patch, expected] of [
    [{ questionnaireVersion: 'old' }, 'version_mismatch'],
    [{ answers: {} }, 'incomplete_answers'],
    [{ channel: 'telegram\nПоддельный итог' }, 'invalid_fields'],
    [{ channel: 'whatsapp' }, 'invalid_fields'],
    [{ channel: undefined }, 'invalid_fields'],
    [{ website: 'spam' }, 'invalid_request'],
    [{ requestId: '<invalid>' }, 'invalid_fields'],
  ]) {
    const response = await handleApi(request(data(patch)), env);
    assert.equal((await response.json()).code, expected);
  }
});

test('accepts corrected age only with consistent chronological age under two', async (t) => {
  let sentText;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    sentText = JSON.parse(init.body).text;
    return Response.json({ ok: true, result: { message_id: 42 } });
  });
  const accepted = await handleApi(request(data({ ageMonths: 18, chronologicalAgeMonths: 21, correctedAge: true })), env);
  assert.equal(accepted.status, 200);
  assert.match(sentText, /Возраст: 21 мес.; для вопросов: 18 мес./);
  assert.match(sentText, /скорректированный возраст со слов родителя/);
  for (const patch of [
    { ageMonths: 18, chronologicalAgeMonths: 24, correctedAge: true },
    { ageMonths: 18, chronologicalAgeMonths: 17, correctedAge: true },
    { ageMonths: 18, chronologicalAgeMonths: 21, correctedAge: false },
    { correctedAge: 'true' },
  ]) {
    const response = await handleApi(request(data(patch)), env);
    assert.equal((await response.json()).code, 'invalid_age');
  }
});

test('sends anonymous plain-text questions and server result with channel and matching reference', async (t) => {
  let captured;
  const mock = t.mock.method(globalThis, 'fetch', async (url, init) => {
    captured = { url, init, body: JSON.parse(init.body) };
    return Response.json({ ok: true, result: { message_id: 42 } });
  });
  const input = data({ channel: 'telegram', name: '<b>Анна</b>', contact: 'PERSONAL_CONTACT_SHOULD_NOT_SEND', result: 'КЛИЕНТСКИЙ ДИАГНОЗ', summaryText: 'FAKE' });
  const response = await handleApi(request(input), env);
  const result = await response.json();
  assert.equal(result.ok, true);
  assert.equal(result.status, 'sent');
  assert.equal(result.referenceCode, 'D799101F');
  assert.equal(mock.mock.calls.length, 1);
  assert.equal(captured.url, 'https://api.telegram.org/bot123456:TEST_TOKEN_NOT_REAL/sendMessage');
  assert.equal(captured.body.parse_mode, undefined);
  assert.equal(captured.body.protect_content, true);
  assert.equal(captured.body.link_preview_options.is_disabled, true);
  assert.match(captured.body.text, /Код анкеты: D799101F/);
  assert.match(captured.body.text, /d799101f-5aef-4c42-a1ea-242a789ae747/);
  assert.match(captured.body.text, /Выбранный мессенджер: Telegram/);
  assert.match(captured.body.text, /Имя и контакт на сайте не запрашивались/);
  assert.doesNotMatch(captured.body.text, /КЛИЕНТСКИЙ ДИАГНОЗ|FAKE|<b>Анна|PERSONAL_CONTACT/);
  assert.doesNotMatch(captured.url, /ageMonths|d799101f|Родитель|Ответ/);
  for (const question of getQuestions(input.ageMonths)) assert.ok(captured.body.text.includes(question.title));
  assert.ok(captured.body.text.length <= 3900);
});

test('all ages and longest multiselect answers fit one complete notification', async (t) => {
  const lengths = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    lengths.push(JSON.parse(init.body).text.length);
    return Response.json({ ok: true, result: { message_id: 42 } });
  });
  for (let ageMonths = 12; ageMonths <= 71; ageMonths += 1) {
    const answers = answersFor(ageMonths, true);
    assert.equal(validateAnswers(ageMonths, answers).valid, true, `Valid fixture for ${ageMonths}`);
    const response = await handleApi(request(data({ ageMonths, answers })), env);
    assert.equal(response.status, 200, `Complete notification fits for ${ageMonths}: ${await response.text()}`);
  }
  assert.equal(lengths.length, 60);
  assert.ok(Math.max(...lengths) <= 3900);
});

test('ordinary fixture has no regression while explicit regression is highlighted', async (t) => {
  const notifications = [];
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    notifications.push(JSON.parse(init.body).text);
    return Response.json({ ok: true, result: { message_id: 42 } });
  });
  const ordinary = data();
  assert.equal(ordinary.answers.regression, 'no');
  assert.equal((await handleApi(request(ordinary), env)).status, 200);
  assert.equal((await handleApi(request(data({ answers: { ...ordinary.answers, regression: 'yes' } })), env)).status, 200);
  assert.doesNotMatch(notifications[0], /Родитель отметил потерю навыков/);
  assert.match(notifications[1], /Родитель отметил потерю навыков/);
});

test('Telegram refusal produces no success and is not retried', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: false, description: 'Secret internal response' }, { status: 403 }));
  const response = await handleApi(request(), env);
  const body = await response.json();
  assert.equal(response.status, 502);
  assert.equal(body.code, 'delivery_failed');
  assert.equal(body.retryable, false);
  assert.doesNotMatch(JSON.stringify(body), /Secret|TEST_TOKEN/);
  assert.equal(mock.mock.calls.length, 1);
});

test('transport failure and abort have uncertain delivery, never automatic retries', async (t) => {
  for (const error of [new Error('token-containing network detail'), new DOMException('Timeout', 'AbortError')]) {
    const mock = t.mock.method(globalThis, 'fetch', async () => { throw error; });
    const response = await handleApi(request(), env);
    const body = await response.json();
    assert.equal(body.code, 'delivery_unknown');
    assert.equal(body.retryable, false);
    assert.equal(mock.mock.calls.length, 1);
    assert.doesNotMatch(JSON.stringify(body), /token-containing/);
    mock.mock.restore();
  }
});

test('eight-second deadline aborts a pending Telegram request', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let markStarted;
  const started = new Promise((resolve) => { markStarted = resolve; });
  const mock = t.mock.method(globalThis, 'fetch', (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new DOMException('Timeout', 'AbortError')), { once: true });
    markStarted();
  }));
  const pending = handleApi(request(), env);
  await started;
  t.mock.timers.tick(8000);
  const response = await pending;
  assert.equal((await response.json()).code, 'delivery_unknown');
  assert.equal(mock.mock.calls.length, 1);
});

test('invalid Telegram success shape is not treated as delivery confirmation', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true, result: {} }));
  const response = await handleApi(request(), env);
  assert.equal((await response.json()).code, 'delivery_unknown');
});

test('unfinished questionnaires send only a fixed contact notice', async (t) => {
  const messages = [];
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    messages.push(JSON.parse(init.body));
    return Response.json({ ok: true, result: { message_id: 1 } });
  });
  for (const stage of ['unstarted', 'partial']) {
    const response = await handleApi(request(data({ stage, answers: { note: 'PRIVATE' } })), env);
    assert.equal(response.status, 200);
  }
  assert.match(messages[0].text, /Анкета: не начата/);
  assert.match(messages[1].text, /Анкета: начата, но не завершена/);
  for (const message of messages) {
    assert.equal(message.chat_id, env.TELEGRAM_CHAT_ID);
    assert.doesNotMatch(message.text, /PRIVATE|Возраст|Ответ:/);
  }
});

test('Telegram cooldown prevents further API calls and duplicate UUIDs are held', async (t) => {
  const { openTelegramGuard } = await import('../scripts/telegram-guard.mjs');
  const guard = openTelegramGuard(':memory:');
  t.after(() => guard.close());
  const settings = { ...env, telegramGuard: guard };
  t.mock.timers.enable({ apis: ['Date'], now: 1000000 });
  const send = t.mock.method(globalThis, 'fetch', async () => Response.json({
    ok: false, error_code: 429, parameters: { retry_after: 120 },
  }, { status: 429 }));
  const post = (requestId) => handleApi(request(data({ requestId, stage: 'partial' })), settings);
  const first = crypto.randomUUID();
  assert.equal((await post(first)).status, 502);
  t.mock.timers.tick(61_000);
  assert.equal((await post(crypto.randomUUID())).status, 429);
  t.mock.timers.tick(60_000);
  assert.equal((await post(first.toUpperCase())).status, 502);
  assert.equal(send.mock.calls.length, 1);
  await post(crypto.randomUUID());
  assert.equal(send.mock.calls.length, 2);
});
