import assert from 'node:assert/strict';
import test from 'node:test';
import {
  IllegalSessionTransitionError,
  SessionMachine,
  type LocalNotification,
} from '../../packages/pdd-core/src/index.ts';

function machine(options: { onNotify?: (n: LocalNotification) => void } = {}) {
  let current = new Date('2026-12-24T08:00:00.000Z');
  const sm = new SessionMachine({
    now: () => current,
    qrTtlMs: 120_000,
    onNotify: options.onNotify,
  });
  return {
    sm,
    advance(ms: number) {
      current = new Date(current.getTime() + ms);
    },
  };
}

test('happy path: IDLE → QR_READY → SCANNING → LOGGED_IN', () => {
  const { sm } = machine();
  assert.equal(sm.state, 'IDLE');

  const qr = sm.start('data:image/png;base64,abc');
  assert.equal(qr.state, 'QR_READY');
  assert.ok(qr.qrImage.startsWith('data:image'));

  const scanning = sm.markScanned();
  assert.equal(scanning.state, 'SCANNING');

  const loggedIn = sm.markLoggedIn('pdd***01');
  assert.equal(loggedIn.state, 'LOGGED_IN');
  assert.equal(loggedIn.accountLabel, 'pdd***01');
});

test('illegal transitions throw and keep the previous state', () => {
  const { sm } = machine();
  assert.throws(() => sm.markScanned(), IllegalSessionTransitionError);
  assert.equal(sm.state, 'IDLE');

  sm.start();
  assert.throws(() => sm.markLoggedIn('pdd***01'), IllegalSessionTransitionError);
  assert.equal(sm.state, 'QR_READY');

  sm.markScanned();
  sm.markLoggedIn('pdd***01');
  assert.throws(() => sm.start(), IllegalSessionTransitionError);
  assert.equal(sm.state, 'LOGGED_IN');

  try {
    sm.start();
  } catch (error) {
    const err = error as IllegalSessionTransitionError;
    assert.equal(err.from, 'LOGGED_IN');
    assert.equal(err.to, 'QR_READY');
  }
});

test('NEED_VERIFY emits a warning notification and blocks claiming', () => {
  const notifications: LocalNotification[] = [];
  const { sm } = machine({ onNotify: (n) => notifications.push(n) });
  sm.start();
  sm.markScanned();
  const session = sm.markNeedVerify('slider');

  assert.equal(session.state, 'NEED_VERIFY');
  assert.equal(session.verifyReason, 'slider');
  assert.match(session.message, /滑块/);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0]?.level, 'warning');
  assert.equal(notifications[0]?.refId, session.sessionId);

  const resumed = sm.resolveVerify();
  assert.equal(resumed.state, 'SCANNING');
  assert.equal(resumed.verifyReason, null);
});

test('QR expiry is detected by the injected clock and notified once', () => {
  const notifications: LocalNotification[] = [];
  const { sm, advance } = machine({ onNotify: (n) => notifications.push(n) });
  sm.start();
  assert.equal(sm.checkExpiry(), false);

  advance(121_000);
  assert.equal(sm.checkExpiry(), true);
  assert.equal(sm.state, 'EXPIRED');
  assert.equal(notifications[0]?.title, '登录二维码已过期');
  assert.equal(sm.checkExpiry(), false);
});

test('subscribers receive every transition and can unsubscribe', () => {
  const { sm } = machine();
  const seen: string[] = [];
  const unsubscribe = sm.subscribe((session) => seen.push(session.state));
  sm.start();
  sm.markScanned();
  unsubscribe();
  sm.markLoggedIn('pdd***01');
  assert.deepEqual(seen, ['QR_READY', 'SCANNING']);
});
