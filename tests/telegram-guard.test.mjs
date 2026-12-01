import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openTelegramGuard } from '../scripts/telegram-guard.mjs';

test('global pacing, minute and hour limits and deduplication survive restart', () => {
  const dir = mkdtempSync(join(tmpdir(), 'progress-limit-'));
  const path = join(dir, 'ledger');
  let guard = openTelegramGuard(path);
  try {
    for (let minute = 0; minute < 6; minute++) {
      for (let second = 0; second < 10; second++) {
        const now = minute * 60_000 + second * 1000;
        const id = String(now);
        assert.equal(guard.reserve(id, now), 'reserved');
        guard.finish(id, 'sent');
        assert.equal(guard.reserve(id, now), 'sent');
        assert.equal(guard.reserve('burst', now + 1), 'rate_limited');
      }
      assert.equal(guard.reserve('extra', minute * 60_000 + 20_000), 'rate_limited');
    }
    guard.close();
    guard = openTelegramGuard(path);
    assert.equal(guard.reserve('0', 360_000), 'sent');
    assert.equal(guard.reserve('hour', 360_000), 'rate_limited');
    assert.equal(guard.reserve('next', 3_600_000), 'reserved');
    assert.equal(guard.reserve('0', 86_400_001), 'reserved');
  } finally {
    guard.close();
    rmSync(dir, { recursive: true });
  }
});
