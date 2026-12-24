import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  DSH_BRIDGE_IS_PAYMENT_FREE,
  PDD_CORE_ADAPTER_IS_PAYMENT_FREE,
} from '../packages/pdd-core/src/index.ts';

const CONTRACTS = path.resolve(import.meta.dirname, '../packages/pdd-core/src/contracts.ts');

/** 类型层已用 `NoForbiddenMembers` 拦截；这里再从源码层面兜底一次，防止有人绕过类型。 */
const FORBIDDEN = [
  'checkout',
  'submitOrder',
  'createOrder',
  'addToCart',
  'pay',
  'requestPayment',
  'invokePayment',
  'redeemPoints',
  'uploadCookie',
  'exportCookies',
  'bypassVerify',
  'skipCaptcha',
];

function interfaceBody(source: string, name: string): string {
  const start = source.indexOf(`export interface ${name} {`);
  assert.notEqual(start, -1, `${name} 不存在`);
  const end = source.indexOf('\n}', start);
  assert.notEqual(end, -1, `${name} 未闭合`);
  return source.slice(start, end);
}

test('adapter and bridge expose no payment capability', () => {
  assert.equal(PDD_CORE_ADAPTER_IS_PAYMENT_FREE, true);
  assert.equal(DSH_BRIDGE_IS_PAYMENT_FREE, true);

  const source = fs.readFileSync(CONTRACTS, 'utf8');
  for (const name of ['PddCoreAdapter', 'DshPluginBridge']) {
    const body = interfaceBody(source, name);
    for (const forbidden of FORBIDDEN) {
      assert.doesNotMatch(body, new RegExp(`\\b${forbidden}\\b`), `${name} 不应出现 ${forbidden}`);
    }
  }
});

test('observation report carries no account identity fields', () => {
  const source = fs.readFileSync(CONTRACTS, 'utf8');
  const body = interfaceBody(source, 'ObservationReport');
  const identity = /(cookie|token|session|account|phone|profile|deviceId)/i;
  for (const line of body.split('\n')) {
    const field = line.match(/^\s{2}(\w+)\??:/);
    if (!field) continue;
    assert.doesNotMatch(field[1], identity, `观察上报不应包含 ${field[1]}`);
  }
});

test('session state machine covers the mandated states', () => {
  const source = fs.readFileSync(CONTRACTS, 'utf8');
  const match = source.match(/export type SessionState =([^;]+);/);
  assert.ok(match);
  for (const state of ['IDLE', 'QR_READY', 'SCANNING', 'LOGGED_IN', 'NEED_VERIFY', 'EXPIRED']) {
    assert.ok(match[1].includes(`'${state}'`), `缺少状态 ${state}`);
  }
});
