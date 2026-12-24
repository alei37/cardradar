import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  ProfileLock,
  ProfileLockHeldError,
  ProfileLockLostError,
  fingerprint,
  withProfileLock,
} from '../../packages/pdd-core/src/index.ts';

function tmpLock(): { dir: string; lockPath: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdd-lock-'));
  return { dir, lockPath: path.join(dir, 'profile.lock') };
}

function writeLock(lockPath: string, patch: Record<string, unknown>): void {
  fs.writeFileSync(
    lockPath,
    JSON.stringify({
      pid: 999_999,
      owner: 'other',
      acquiredAt: new Date(0).toISOString(),
      heartbeatAt: new Date(0).toISOString(),
      token: 'foreign',
      ...patch,
    }),
  );
}

test('second process cannot acquire a lock that is still alive', async () => {
  const { dir, lockPath } = tmpLock();
  try {
    const first = new ProfileLock(lockPath, 'dsh-pdd-web-assistant');
    await first.acquire();

    const second = new ProfileLock(lockPath, 'dsh-cardradar');
    await assert.rejects(() => second.acquire(), ProfileLockHeldError);

    const held = await second.read();
    assert.equal(held?.owner, 'dsh-pdd-web-assistant');
    assert.equal(held?.pid, process.pid);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('stale lock is cleaned up and re-acquired', async () => {
  const { dir, lockPath } = tmpLock();
  try {
    // 心跳早已过期 + pid 不存在 → 判定为陈旧锁
    writeLock(lockPath, { pid: 999_999, heartbeatAt: new Date(Date.now() - 10 * 60_000).toISOString() });

    const lock = new ProfileLock(lockPath, 'desktop-sidecar', { staleMs: 90_000 });
    const info = await lock.acquire();
    assert.equal(info.owner, 'desktop-sidecar');

    const current = await lock.read();
    assert.equal(current?.owner, 'desktop-sidecar');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('release only removes the lock it owns', async () => {
  const { dir, lockPath } = tmpLock();
  try {
    const lock = new ProfileLock(lockPath, 'cli');
    await lock.acquire();

    // 另一个进程抢走了锁（token 不同）
    writeLock(lockPath, { owner: 'other', token: 'foreign-token' });
    const released = await lock.release();
    assert.equal(released, false);
    assert.ok(fs.existsSync(lockPath), '别人的锁不应该被删除');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('withProfileLock releases on success and on failure', async () => {
  const { dir, lockPath } = tmpLock();
  try {
    const value = await withProfileLock(lockPath, 'dsh-cardradar', async () => 42);
    assert.equal(value, 42);
    assert.equal(fs.existsSync(lockPath), false);

    await assert.rejects(
      withProfileLock(lockPath, 'dsh-cardradar', async () => {
        throw new Error('boom');
      }),
    );
    assert.equal(fs.existsSync(lockPath), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('renew refreshes heartbeat and fails after the lock is stolen', async () => {
  const { dir, lockPath } = tmpLock();
  try {
    const lock = new ProfileLock(lockPath, 'cli');
    const first = await lock.acquire();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const renewed = await lock.renew();
    assert.notEqual(renewed.heartbeatAt, first.heartbeatAt);

    writeLock(lockPath, { owner: 'other', token: 'foreign-token' });
    await assert.rejects(() => lock.renew(), ProfileLockLostError);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fingerprint is stable and short', () => {
  assert.equal(fingerprint('/home/user/.cardradar/profile').length, 16);
  assert.equal(fingerprint('same'), fingerprint('same'));
  assert.notEqual(fingerprint('a'), fingerprint('b'));
});
