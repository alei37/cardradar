/**
 * 扫码登录会话状态机。
 *
 * 唯一合法流转（与设计文档第 3 章一致）：
 *
 * ```
 * IDLE → QR_READY → SCANNING → LOGGED_IN
 * QR_READY | SCANNING → EXPIRED
 * SCANNING | LOGGED_IN → NEED_VERIFY
 * NEED_VERIFY → SCANNING（用户手动完成验证）
 * NEED_VERIFY → IDLE（用户放弃）
 * LOGGED_IN → IDLE（logout）
 * ```
 *
 * 其他任何跃迁都会抛 `IllegalSessionTransitionError`，绝不静默覆盖状态。
 * 进入 `NEED_VERIFY` 或 `EXPIRED` 时，通过 `onNotify` 与订阅者推送标准 `LocalNotification`。
 */
import { randomUUID } from 'node:crypto';
import type { LocalNotification, QrLoginSession, SessionState, VerifyReason } from './contracts.js';

export type SessionListener = (session: QrLoginSession) => void;

export interface SessionMachineOptions {
  /** 时钟注入（测试用）。 */
  now?: () => Date;
  /** 二维码有效期，默认 120 秒。 */
  qrTtlMs?: number;
  /** 进入 NEED_VERIFY / EXPIRED 时的本地通知回调。 */
  onNotify?: (notification: LocalNotification) => void;
  /** 初始账号标签（已在登录态时可传入）。 */
  accountLabel?: string | null;
}

export class IllegalSessionTransitionError extends Error {
  readonly from: SessionState;
  readonly to: SessionState;

  constructor(from: SessionState, to: SessionState) {
    super(`非法会话状态跃迁：${from} → ${to}`);
    this.name = 'IllegalSessionTransitionError';
    this.from = from;
    this.to = to;
  }
}

/** 允许的跃迁表。 */
const TRANSITIONS: Record<SessionState, SessionState[]> = {
  IDLE: ['QR_READY'],
  QR_READY: ['SCANNING', 'EXPIRED', 'IDLE'],
  SCANNING: ['LOGGED_IN', 'NEED_VERIFY', 'EXPIRED', 'IDLE'],
  LOGGED_IN: ['NEED_VERIFY', 'IDLE'],
  NEED_VERIFY: ['SCANNING', 'IDLE'],
  EXPIRED: ['QR_READY', 'IDLE'],
};

const VERIFY_MESSAGES: Record<VerifyReason, string> = {
  slider: '拼多多要求滑块验证，请在浏览器中手动完成',
  captcha: '拼多多要求输入验证码，请手动完成',
  risk_control: '触发了拼多多风控校验，请手动完成验证后继续',
  unusual_traffic: '检测到异常流量校验，请手动完成验证',
  unknown: '需要人工完成拼多多安全验证',
};

export class SessionMachine {
  private readonly now: () => Date;
  private readonly qrTtlMs: number;
  private readonly onNotify?: (notification: LocalNotification) => void;
  private readonly listeners = new Set<SessionListener>();
  private session: QrLoginSession;

  constructor(options: SessionMachineOptions = {}) {
    this.now = options.now ?? (() => new Date());
    this.qrTtlMs = options.qrTtlMs ?? 120_000;
    this.onNotify = options.onNotify;
    const at = this.now().toISOString();
    this.session = {
      sessionId: randomUUID(),
      state: 'IDLE',
      qrImage: '',
      createdAt: at,
      expiresAt: at,
      updatedAt: at,
      accountLabel: options.accountLabel ?? null,
      verifyReason: null,
      message: '',
    };
  }

  /** 当前快照（只读副本）。 */
  get snapshot(): QrLoginSession {
    return { ...this.session };
  }

  get state(): SessionState {
    return this.session.state;
  }

  canTransition(to: SessionState): boolean {
    return TRANSITIONS[this.session.state].includes(to);
  }

  subscribe(listener: SessionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private transition(to: SessionState, patch: Partial<QrLoginSession> = {}): QrLoginSession {
    if (!this.canTransition(to)) throw new IllegalSessionTransitionError(this.session.state, to);
    const at = this.now().toISOString();
    this.session = { ...this.session, ...patch, state: to, updatedAt: at };
    const snapshot = this.snapshot;
    for (const listener of this.listeners) listener(snapshot);
    return snapshot;
  }

  /** `IDLE|EXPIRED → QR_READY`：生成新二维码，重置过期时间。 */
  start(qrImage = ''): QrLoginSession {
    if (this.session.state === 'IDLE' || this.session.state === 'EXPIRED') {
      const at = this.now();
      return this.transition('QR_READY', {
        sessionId: randomUUID(),
        qrImage,
        createdAt: at.toISOString(),
        expiresAt: new Date(at.getTime() + this.qrTtlMs).toISOString(),
        verifyReason: null,
        accountLabel: null,
        message: '请使用拼多多 App 扫码登录',
      });
    }
    throw new IllegalSessionTransitionError(this.session.state, 'QR_READY');
  }

  /** `QR_READY → SCANNING`：用户已扫码。 */
  markScanned(): QrLoginSession {
    return this.transition('SCANNING', { message: '已扫码，等待手机确认' });
  }

  /** `SCANNING → LOGGED_IN`：手机确认完成。 */
  markLoggedIn(accountLabel: string): QrLoginSession {
    if (!accountLabel.trim()) throw new Error('accountLabel 不能为空');
    return this.transition('LOGGED_IN', { accountLabel, verifyReason: null, message: '登录成功' });
  }

  /**
   * `SCANNING|LOGGED_IN → NEED_VERIFY`：遇到滑块 / 验证码。
   * 进入后必须由用户手动调用 `resolveVerify()` 才能恢复。
   */
  markNeedVerify(reason: VerifyReason = 'unknown'): QrLoginSession {
    const message = VERIFY_MESSAGES[reason];
    const snapshot = this.transition('NEED_VERIFY', { verifyReason: reason, message });
    this.onNotify?.({
      level: 'warning',
      title: '需要人工完成拼多多验证',
      body: message,
      refId: snapshot.sessionId,
    });
    return snapshot;
  }

  /** `NEED_VERIFY → SCANNING`：用户已完成验证，回到扫码后的等待态。 */
  resolveVerify(): QrLoginSession {
    return this.transition('SCANNING', { verifyReason: null, message: '验证已完成，恢复会话' });
  }

  /** `QR_READY|SCANNING → EXPIRED`：二维码失效。 */
  markExpired(): QrLoginSession {
    const snapshot = this.transition('EXPIRED', { message: '二维码已失效，请重新生成' });
    this.onNotify?.({
      level: 'warning',
      title: '登录二维码已过期',
      body: snapshot.message,
      refId: snapshot.sessionId,
    });
    return snapshot;
  }

  /** 任意状态 → `IDLE`（登出 / 放弃）。 */
  reset(): QrLoginSession {
    return this.transition('IDLE', {
      accountLabel: null,
      verifyReason: null,
      qrImage: '',
      message: '',
    });
  }

  /** 到期检查；返回是否本次被判定为过期。 */
  checkExpiry(): boolean {
    if (this.session.state !== 'QR_READY' && this.session.state !== 'SCANNING') return false;
    if (this.now().getTime() < Date.parse(this.session.expiresAt)) return false;
    this.markExpired();
    return true;
  }
}
