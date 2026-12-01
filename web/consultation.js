// Messenger links contain only a short greeting, age and an opaque reference.
// Developmental answers are sent separately to the same-origin API after consent.
export const INSTAGRAM_CHAT_URL = 'https://ig.me/m/progress.center.tj';
export const DEFAULT_TELEGRAM_CONTACT_URL = 'https://t.me/+992927500555';

export function consultationCode(requestId) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId || '')
    ? requestId.slice(0, 8).toUpperCase() : '';
}

export function consultationMessage({ completed = false, chronologicalAgeMonths = null, requestId = null } = {}) {
  const knownAge = Number.isInteger(chronologicalAgeMonths) && chronologicalAgeMonths >= 0 && chronologicalAgeMonths < 96;
  const code = consultationCode(requestId);
  if (completed && knownAge && code) {
    return `Здравствуйте. Мы прошли тест нашего ребенка ${chronologicalAgeMonths} месяцев и хотели бы услышать Ваше мнение.\nСпасибо за консультацию\n\nНомер анкеты: ${code}`;
  }
  const age = knownAge ? ` Нашему ребенку ${chronologicalAgeMonths} месяцев.` : '';
  return `Здравствуйте. Хотели бы получить бесплатную консультацию по развитию ребенка.${age}\nСпасибо за консультацию`;
}

export function telegramContactUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== 't.me' || url.port || url.username || url.password || url.search || url.hash) return DEFAULT_TELEGRAM_CONTACT_URL;
    if (!/^\/(?:[A-Za-z][A-Za-z0-9_]{3,31}|\+[1-9][0-9]{6,14})\/?$/.test(url.pathname)) return DEFAULT_TELEGRAM_CONTACT_URL;
    const reserved = new Set(['addemoji', 'addstickers', 'addlist', 'addtheme', 'addstyle', 'auth', 'boost', 'call', 'confirmphone', 'contact', 'giftcode', 'invoice', 'joinchat', 'login', 'proxy', 'resolve', 'setlanguage', 'share', 'socks', 'web']);
    if (reserved.has(url.pathname.replaceAll('/', '').toLowerCase())) return DEFAULT_TELEGRAM_CONTACT_URL;
    return url.origin + url.pathname.replace(/\/$/, '');
  } catch { return DEFAULT_TELEGRAM_CONTACT_URL; }
}

export function messengerUrl(channel, message, telegramBase = DEFAULT_TELEGRAM_CONTACT_URL) {
  if (channel === 'instagram') return INSTAGRAM_CHAT_URL;
  if (channel !== 'telegram') throw new TypeError('Unsupported messenger');
  const url = new URL(telegramContactUrl(telegramBase));
  url.searchParams.set('text', message);
  return url.href;
}
