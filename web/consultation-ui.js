import { VERSION } from '/questionnaire.js';
import { consultationMessage, messengerUrl, telegramContactUrl, DEFAULT_TELEGRAM_CONTACT_URL } from './consultation.js';

/** A single, explicit messenger click opens the chat and requests delivery.
 * Opening a chat, copying a draft and delivering a summary are separate events.
 */
export function setupConsultation(getState) {
  const links = [...document.querySelectorAll('[data-consultation]')];
  const status = document.querySelector('#consultation-status');
  const consent = document.querySelector('#consultation-consent');
  const fallback = document.querySelector('#consultation-fallback');
  const profileFallback = document.querySelector('#instagram-profile-fallback');
  const localQA = location.pathname === '/__qa/consultation';
  let contactUrl = DEFAULT_TELEGRAM_CONTACT_URL;
  let activeChannel = null;
  let clipboardStatus = 'idle';
  let activeMessage = '';
  let stage = null;
  const completeConsent = consent.textContent;

  function message() {
    const state = getState();
    // "8 and older" is not an exact age; never turn it into an invented 96 months.
    const age = state.years === '8' ? null : state.chronologicalAgeMonths;
    const current = state.result ? 'completed' : state.started || state.chronologicalAgeMonths !== null ? 'partial' : 'unstarted';
    if (stage !== current || !state.requestId) {
      stage = current;
      state.requestId = crypto.randomUUID();
      state.submission = 'idle';
    }
    return consultationMessage({ completed: Boolean(state.result), chronologicalAgeMonths: age, requestId: state.requestId });
  }

  function refresh() {
    const draft = message();
    consent.hidden = false;
    consent.textContent = getState().result ? completeConsent : 'При нажатии центр получит уведомление о переходе и увидит, начата ли анкета. Ответы из незавершённой анкеты останутся в этой вкладке.';
    for (const link of links) {
      const channel = link.dataset.consultation;
      link.setAttribute('aria-describedby', 'consultation-hint consultation-consent');
      // This route exists only in the local dev server. The deployed Worker returns 404.
      link.href = localQA
        ? `/__qa/chat?${new URLSearchParams({ channel, text: draft })}`
        : messengerUrl(channel, draft, contactUrl);
    }
  }

  function renderStatus() {
    if (!activeChannel) { status.hidden = true; return; }
    const parts = [];
    if (activeChannel === 'instagram') {
      if (clipboardStatus === 'copied') parts.push('Сообщение скопировано. Вставьте его в Instagram и отправьте.');
      if (clipboardStatus === 'failed') parts.push('Браузер не разрешил копирование. Текст сообщения доступен ниже.');
      if (clipboardStatus === 'copying') parts.push('Готовим текст сообщения для Instagram…');
    } else parts.push('Черновик подготовлен. Проверьте сообщение в Telegram и нажмите «Отправить».');
    const submission = getState().submission;
    if (getState().result) {
      if (submission === 'sending') parts.push('Передаём сводку центру…');
      if (submission === 'sent') parts.push('Сводка доставлена центру. Номер анкеты уже добавлен в сообщение.');
      if (submission === 'unknown') parts.push('Не удалось подтвердить доставку сводки. Возможно, центр уже получил её. Уточните получение по номеру анкеты в чате.');
      if (submission === 'unconfigured') parts.push('Автоматическая передача сводки пока недоступна. Обсудите свои наблюдения с центром в чате.');
      if (submission === 'failed') parts.push('Сводка не доставлена. Обсудите результат с центром в чате.');
    } else if (['unconfigured', 'unknown', 'failed'].includes(submission)) {
      parts.push('Получение уведомления центром не подтверждено. Вы можете написать напрямую в чате.');
    }
    status.textContent = parts.join(' ');
    status.hidden = !parts.length;
  }

  function showCopyFallback(draft) {
    fallback.replaceChildren();
    const label = document.createElement('label');
    label.className = 'consultation-manual-label';
    label.htmlFor = 'consultation-message';
    label.textContent = 'Выделите и скопируйте сообщение:';
    const area = document.createElement('textarea');
    area.id = 'consultation-message';
    area.className = 'copy-manual';
    area.readOnly = true;
    area.rows = 6;
    area.value = draft;
    area.addEventListener('focus', () => area.select());
    fallback.append(label, area);
    fallback.hidden = false;
  }

  function copyInstagramMessage(draft) {
    clipboardStatus = 'copying';
    fallback.hidden = true;
    let operation;
    try { operation = navigator.clipboard.writeText(draft); }
    catch { operation = Promise.reject(new Error('Clipboard unavailable')); }
    operation.then(() => {
      if (activeChannel !== 'instagram' || activeMessage !== draft) return;
      clipboardStatus = 'copied'; renderStatus();
    }).catch(() => {
      if (activeChannel !== 'instagram' || activeMessage !== draft) return;
      clipboardStatus = 'failed'; showCopyFallback(draft); renderStatus();
    });
  }

  async function sendSummary(channel) {
    const state = getState();
    if (['sending', 'sent', 'unknown'].includes(state.submission)) return;
    const requestId = state.requestId;
    const payload = { channel, stage, consent: true, questionnaireVersion: VERSION, requestId, website: '' };
    if (state.result) Object.assign(payload, {
      ageMonths: state.ageMonths, chronologicalAgeMonths: state.chronologicalAgeMonths,
      correctedAge: state.correctedAge, answers: structuredClone(state.answers),
    });
    state.submission = 'sending';
    renderStatus();
    try {
      const response = await fetch('/api/consultations', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload), keepalive: true, signal: AbortSignal.timeout?.(14000)
      });
      const data = await response.json();
      // A response to a previous questionnaire must not affect a restarted one.
      if (getState().requestId !== requestId) return;
      if (response.ok && data.ok === true && data.status === 'sent' && data.requestId === requestId) state.submission = 'sent';
      else if (data.code === 'telegram_not_configured') state.submission = 'unconfigured';
      else if (data.code === 'delivery_unknown') state.submission = 'unknown';
      else if (response.ok || response.status >= 500 && data.code !== 'delivery_failed') state.submission = 'unknown';
      else state.submission = 'failed';
    } catch {
      if (getState().requestId !== requestId) return;
      state.submission = 'unknown';
    }
    renderStatus();
  }

  for (const link of links) link.addEventListener('click', () => {
    activeChannel = link.dataset.consultation;
    activeMessage = message();
    refresh();
    profileFallback.hidden = activeChannel !== 'instagram';
    if (activeChannel === 'instagram') copyInstagramMessage(activeMessage);
    else fallback.hidden = true;
    // Keep the native anchor action in this user gesture: no async popup blocker race.
    void sendSummary(activeChannel);
    renderStatus();
  });

  function reset() {
    activeChannel = null; activeMessage = ''; clipboardStatus = 'idle';
    status.textContent = ''; status.hidden = true;
    fallback.replaceChildren(); fallback.hidden = true; profileFallback.hidden = true;
    refresh();
  }

  // Public routing only; this request contains no questionnaire answers.
  fetch('/api/config', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout?.(6000) })
    .then(response => response.ok ? response.json() : Promise.reject(new Error('Configuration unavailable')))
    .then(config => { contactUrl = telegramContactUrl(config.telegramContactUrl); refresh(); })
    .catch(() => { /* The published center phone remains the fallback contact. */ });
  refresh();
  return { refresh, reset };
}
