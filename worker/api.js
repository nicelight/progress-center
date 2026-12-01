import { VERSION, validateAnswers, summarize, getQuestions } from '../shared/questionnaire.js';

const MAX_BODY_BYTES = 16 * 1024;
const MAX_TELEGRAM_RESPONSE_BYTES = 64 * 1024;
const TELEGRAM_TIMEOUT_MS = 8000;
const MAX_MESSAGE_LENGTH = 3900;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEFAULT_TELEGRAM_CONTACT_URL = 'https://t.me/+992927500555';
const TELEGRAM_CONTACT_PATH = /^\/(?:[A-Za-z][A-Za-z0-9_]{3,31}|\+[1-9][0-9]{6,14})\/?$/;
const TELEGRAM_RESERVED_PATHS = new Set(['addemoji', 'addstickers', 'addlist', 'addtheme', 'addstyle', 'auth', 'boost', 'call', 'confirmphone', 'contact', 'giftcode', 'invoice', 'joinchat', 'login', 'proxy', 'resolve', 'setlanguage', 'share', 'socks', 'web']);

class BodyLimitError extends Error {}

function json(body, status = 200, extraHeaders = {}) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function fail(code, message, status = 400) {
  return json({ ok: false, code, message, retryable: false }, status);
}

function isReady(env) {
  return typeof env?.TELEGRAM_BOT_TOKEN === 'string' && env.TELEGRAM_BOT_TOKEN.trim().length > 0
    && typeof env?.TELEGRAM_CHAT_ID === 'string' && env.TELEGRAM_CHAT_ID.trim().length > 0;
}

function telegramContactUrl(env) {
  if (typeof env?.TELEGRAM_CONTACT_URL !== 'string' || !env.TELEGRAM_CONTACT_URL.trim()) {
    return DEFAULT_TELEGRAM_CONTACT_URL;
  }
  try {
    const url = new URL(env.TELEGRAM_CONTACT_URL.trim());
    const target = url.pathname.replace(/^\/|\/$/g, '');
    if (url.protocol !== 'https:' || url.hostname !== 't.me' || url.port || url.username || url.password
      || url.search || url.hash || !TELEGRAM_CONTACT_PATH.test(url.pathname)
      || TELEGRAM_RESERVED_PATHS.has(target.toLowerCase())) {
      return DEFAULT_TELEGRAM_CONTACT_URL;
    }
    return `https://t.me/${target}`;
  } catch {
    return DEFAULT_TELEGRAM_CONTACT_URL;
  }
}

async function readBoundedJSON(message, limit) {
  const declaredLength = message.headers.get('Content-Length');
  if (declaredLength !== null && Number(declaredLength) > limit) {
    await message.body?.cancel().catch(() => {});
    throw new BodyLimitError();
  }
  if (!message.body) throw new SyntaxError('Empty JSON');
  const reader = message.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let total = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => {});
        throw new BodyLimitError();
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } finally {
    reader.releaseLock();
  }
}

function answerLabel(question, answer) {
  const values = Array.isArray(answer) ? answer : [answer];
  return values.map((value) => question.options.find((option) => option.value === value)?.label ?? 'Не указан').join('; ');
}

/** Bounded plain text; no parent identity or child observations are placed in URLs. */
function notificationText(data, result) {
  const questionLines = getQuestions(data.ageMonths).map((question, index) =>
    `${index + 2}. ${question.title}\nОтвет: ${answerLabel(question, data.answers[question.id])}`,
  );
  const lines = [
    'PROGRESS — заявка на консультацию',
    `Код анкеты: ${data.requestId.slice(0, 8).toUpperCase()}`,
    `Заявка: ${data.requestId}`,
    `Получена: ${new Date().toLocaleString('ru-RU', { timeZone: 'Asia/Dushanbe' })} (Душанбе)`,
    `Выбранный мессенджер: ${data.channel === 'telegram' ? 'Telegram' : 'Instagram'}`,
    'Имя и контакт на сайте не запрашивались. Родитель сам пишет в выбранный чат; код анкеты в приветствии помогает сопоставить обращение.',
    data.correctedAge
      ? `1. Возраст: ${data.chronologicalAgeMonths} мес.; для вопросов: ${data.ageMonths} мес. (скорректированный возраст со слов родителя)`
      : `1. Возраст ребёнка: ${data.ageMonths} полных месяцев`,
    '',
    ...questionLines,
    '',
    'Итог анкеты наблюдений (не диагноз):',
    result.title,
    result.topics.length ? `Темы для обсуждения: ${[...new Set(result.topics.map((item) => item.domain))].join('; ')}.` : '',
    result.unknown.length ? `Нужны наблюдения: ${[...new Set(result.unknown.map((item) => item.domain))].join('; ')}.` : '',
    result.regression ? 'Родитель отметил потерю навыков. Рекомендовано обратиться к педиатру, не дожидаясь консультации центра.' : '',
    'Согласие на передачу возраста и ответов центру через Telegram: получено нажатием кнопки мессенджера.',
    `Версия анкеты: ${VERSION}`,
    'Это обращение, время приёма ещё не согласовано.',
  ].filter((line) => line !== undefined && line !== null);
  const text = lines.join('\n');
  // Do not silently truncate a child's answers. A content change that exceeds
  // the Bot API limit must be corrected before sending any notification.
  if (text.length > MAX_MESSAGE_LENGTH) throw new RangeError('Notification is too long');
  return text;
}

async function telegramWebhook(request, env) {
  if (request.method !== 'POST') return json({}, 405, { Allow: 'POST' });
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET
    || request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.TELEGRAM_WEBHOOK_SECRET) {
    return json({}, 403);
  }
  let update;
  try {
    update = await readBoundedJSON(request, MAX_BODY_BYTES);
  } catch (error) {
    return json({}, error instanceof BodyLimitError ? 413 : 400);
  }
  const message = update?.message;
  const allowed = (env.TELEGRAM_ALLOWED_USER_IDS || '').split(',').map(id => id.trim());
  if (message?.chat?.type === 'private' && Number.isSafeInteger(message.from?.id)
    && message.from.id === message.chat.id && allowed.includes(String(message.from.id))
    && typeof message.text === 'string') {
    if (env.telegramGuard) {
      if (!Number.isSafeInteger(update.update_id)
        || env.telegramGuard.reserve('reply:' + update.update_id) !== 'reserved') return json({ ok: true });
    }
    return json({
      method: 'sendMessage', chat_id: message.chat.id,
      text: 'Бот центра PROGRESS на связи. Сайт центра: https://progress.natureonzoom.win/',
    });
  }
  return json({ ok: true });
}

export async function handleApi(request, env = {}, _ctx) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return null;
  if (url.pathname === '/api/telegram/webhook') return telegramWebhook(request, env);

  if (url.pathname === '/api/config') {
    if (request.method !== 'GET') {
      return json({ ok: false, code: 'method_not_allowed', message: 'Метод не поддерживается.' }, 405, { Allow: 'GET' });
    }
    return json({ telegramReady: isReady(env), telegramContactUrl: telegramContactUrl(env) });
  }

  if (url.pathname !== '/api/consultations') return fail('not_found', 'Страница не найдена.', 404);
  if (request.method !== 'POST') {
    return json({ ok: false, code: 'method_not_allowed', message: 'Метод не поддерживается.' }, 405, { Allow: 'POST' });
  }

  const origin = request.headers.get('Origin');
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if (origin !== url.origin || (fetchSite !== null && fetchSite !== 'same-origin')) {
    return fail('origin_not_allowed', 'Отправьте заявку со страницы центра.', 403);
  }
  if (request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return fail('unsupported_content_type', 'Не удалось прочитать заявку.', 415);
  }

  let body;
  try {
    body = await readBoundedJSON(request, MAX_BODY_BYTES);
  } catch (error) {
    return error instanceof BodyLimitError
      ? fail('payload_too_large', 'Заявка превышает допустимый размер.', 413)
      : fail('invalid_json', 'Не удалось прочитать заявку. Проверьте заполненные поля.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return fail('invalid_request', 'Не удалось прочитать заявку.');
  }
  if (body.consent !== true) {
    return fail('consent_required', 'Для отправки нужно согласие на передачу данных центру.');
  }
  if (body.website !== undefined && body.website !== '') {
    return fail('invalid_request', 'Не удалось отправить заявку. Свяжитесь с центром в Instagram.');
  }
  if (body.questionnaireVersion !== VERSION) {
    return fail('version_mismatch', 'Анкета обновилась. Обновите страницу и заполните её ещё раз.', 409);
  }
  if (!['instagram', 'telegram'].includes(body.channel)
    || typeof body.requestId !== 'string' || !UUID.test(body.requestId)) {
    return fail('invalid_fields', 'Не удалось подготовить обращение. Обновите страницу и попробуйте ещё раз.');
  }
  let text;
  if (body.stage === 'partial' || body.stage === 'unstarted') {
    const status = body.stage === 'partial' ? 'начата, но не завершена' : 'не начата';
    text = [
      'PROGRESS — переход к консультации',
      'Код обращения: ' + body.requestId.slice(0, 8).toUpperCase(),
      'Анкета: ' + status,
      'Выбранный мессенджер: ' + (body.channel === 'telegram' ? 'Telegram' : 'Instagram'),
    ].join('\n');
  } else {
    if (body.stage !== undefined && body.stage !== 'completed') return fail('invalid_fields', 'Проверьте статус анкеты.');
    if (!Number.isInteger(body.ageMonths) || body.ageMonths < 12 || body.ageMonths > 71) {
      return fail('unsupported_age', 'Эта анкета предназначена для детей от 12 месяцев до 5 лет включительно.');
    }
    const correctedAge = body.correctedAge ?? false;
    const chronologicalAgeMonths = body.chronologicalAgeMonths ?? body.ageMonths;
    if (typeof correctedAge !== 'boolean'
      || !Number.isInteger(chronologicalAgeMonths) || chronologicalAgeMonths < 0 || chronologicalAgeMonths > 215
      || (correctedAge && (chronologicalAgeMonths >= 24 || body.ageMonths > chronologicalAgeMonths))
      || (!correctedAge && chronologicalAgeMonths !== body.ageMonths)) {
      return fail('invalid_age', 'Проверьте возраст ребёнка. Скорректированный возраст используется только до двух лет.');
    }

    try {
      const validation = validateAnswers(body.ageMonths, body.answers);
      if (!validation.valid) return fail('incomplete_answers', 'Ответьте на все вопросы анкеты.');
      const result = summarize(body.ageMonths, body.answers);
      text = notificationText({ ...body, correctedAge, chronologicalAgeMonths }, result);
    } catch {
      return fail('invalid_answers', 'Не удалось подготовить результат. Свяжитесь с центром в Instagram.');
    }
  }

  if (!isReady(env)) {
    return fail('telegram_not_configured', 'Отправка заявки пока не подключена. Напишите центру в Instagram.', 503);
  }

  const guard = env.telegramGuard;
  const key = body.requestId.toLowerCase();
  const sent = () => json({
    ok: true, status: 'sent', requestId: body.requestId,
    referenceCode: body.requestId.slice(0, 8).toUpperCase(),
    message: 'Обращение передано центру.',
  });
  const admission = guard?.reserve(key) ?? 'reserved';
  if (admission === 'sent') return sent();
  if (admission === 'rate_limited') return fail('rate_limited', 'Центр получает много обращений. Напишите напрямую в чате.', 429);
  if (admission !== 'reserved') return fail(admission, 'Уточните получение обращения в чате.', 502);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TELEGRAM_TIMEOUT_MS);
  try {
    const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN.trim()}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      redirect: 'error',
      body: JSON.stringify({
        chat_id: env.TELEGRAM_CHAT_ID.trim(),
        text,
        link_preview_options: { is_disabled: true },
        protect_content: true,
      }),
    });
    if (response.status === 429) guard?.pause(60);
    const telegram = await readBoundedJSON(response, MAX_TELEGRAM_RESPONSE_BYTES);
    if (response.ok && telegram?.ok === true && Number.isInteger(telegram?.result?.message_id)) {
      guard?.finish(key, 'sent');
      return sent();
    }
    if (response.status === 429 || telegram?.error_code === 429) {
      const seconds = telegram?.parameters?.retry_after;
      guard?.pause(Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 60);
    }
    if (telegram?.ok === false) {
      guard?.finish(key, 'delivery_failed');
      return fail('delivery_failed', 'Центр пока не получил заявку через сайт. Напишите в Instagram.', 502);
    }
    return fail('delivery_unknown', 'Не удалось подтвердить доставку. Не отправляйте заявку повторно: уточните её получение в Instagram.', 502);
  } catch {
    // A network failure can happen after Telegram accepted the message.
    // Retrying here could send a duplicate sensitive notification.
    return fail('delivery_unknown', 'Не удалось подтвердить доставку. Не отправляйте заявку повторно: уточните её получение в Instagram.', 502);
  } finally {
    clearTimeout(timeout);
  }
}
