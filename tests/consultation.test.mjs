import test from 'node:test';
import assert from 'node:assert/strict';
import { consultationCode, consultationMessage, messengerUrl, telegramContactUrl, DEFAULT_TELEGRAM_CONTACT_URL } from '../web/consultation.js';

const requestId = 'a1b2c3d4-1111-4111-8111-111111111111';

test('the greeting uses chronological months and a matching reference, without answers', () => {
  const text = consultationMessage({ completed: true, chronologicalAgeMonths: 22, requestId });
  assert.equal(text, 'Здравствуйте. Мы прошли тест нашего ребенка 22 месяцев и хотели бы услышать Ваше мнение.\nСпасибо за консультацию\n\nНомер анкеты: A1B2C3D4');
  assert.equal(consultationCode(requestId), 'A1B2C3D4');
  assert.equal(consultationCode('not-an-id'), '');
});

test('incomplete questionnaires and unknown ages never claim a completed test or invent an age', () => {
  for (const options of [{}, { completed: false, chronologicalAgeMonths: 18 }, { completed: true, requestId }, { completed: true, chronologicalAgeMonths: 96, requestId }]) {
    const text = consultationMessage(options);
    assert.doesNotMatch(text, /прошли тест|Номер анкеты|undefined|null|96 месяцев/);
    assert.match(text, /бесплатную консультацию/);
  }
  assert.match(consultationMessage({ chronologicalAgeMonths: 18 }), /18 месяцев/);
});

test('Telegram preserves the draft while Instagram uses only its supported chat URL', () => {
  const text = consultationMessage({ completed: true, chronologicalAgeMonths: 30, requestId });
  const url = new URL(messengerUrl('telegram', text, 'https://t.me/example_center'));
  assert.equal(url.pathname, '/example_center');
  assert.equal(url.searchParams.get('text'), text);
  assert.equal(url.searchParams.has('profile'), false);
  assert.equal(messengerUrl('instagram', text), 'https://ig.me/m/progress.center.tj');
  assert.equal(new URL(messengerUrl('telegram', text)).pathname, '/+992927500555');
});

test('public contact configuration cannot inject redirects, credentials or alternate protocols', () => {
  for (const value of ['javascript:alert(1)', 'https://t.me.evil.test/person', 'https://t.me/share?url=bad', 'https://t.me/login', 'https://user@t.me/center_name', 'https://t.me/center_name#fragment', 'https://t.me/center_name?text=override', 'http://t.me/center_name', 'https://t.me:9000/center_name']) {
    assert.equal(telegramContactUrl(value), DEFAULT_TELEGRAM_CONTACT_URL);
  }
  assert.equal(telegramContactUrl('https://t.me/center_name/'), 'https://t.me/center_name');
  assert.equal(telegramContactUrl('https://t.me/abcd'), 'https://t.me/abcd');
});
