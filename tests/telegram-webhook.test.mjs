import test from 'node:test';
import assert from 'node:assert/strict';
import { handleApi } from '../worker/api.js';

test('Telegram replies require a verified webhook and a listed private user', async () => {
  const env = { TELEGRAM_BOT_TOKEN: 'test', TELEGRAM_WEBHOOK_SECRET: 'secret', TELEGRAM_ALLOWED_USER_IDS: '12, 34' };
  const call = (from, chat, secret = 'secret', settings = env) => handleApi(new Request('https://example.test/api/telegram/webhook', {
    method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': secret },
    body: JSON.stringify({ message: { from: { id: from }, chat, text: '/start' } }),
  }), settings);
  const user = { id: 34, type: 'private' };
  assert.equal((await call(34, user, 'bad')).status, 403);
  assert.equal((await call(34, user, 'secret', {})).status, 403);
  for (const [id, chat] of [[34, { id: -6, type: 'group' }], [12, user], [45, { id: 45, type: 'private' }]]) {
    assert.deepEqual(await (await call(id, chat)).json(), { ok: true });
  }
  assert.deepEqual(await (await call(34, user, 'secret', { ...env, TELEGRAM_ALLOWED_USER_IDS: '' })).json(), { ok: true });
  const reply = await (await call(34, user)).json();
  assert.equal(reply.method, 'sendMessage');
  assert.equal(reply.chat_id, 34);
});
