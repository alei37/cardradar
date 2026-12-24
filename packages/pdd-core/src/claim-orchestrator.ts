/**
 * 领券任务编排器。
 *
 * 纪律（与设计文档 3.2 节一致）：
 * - **串行**：同一时刻只有一个任务在跑，避免同一 Profile 出现并发操作；
 * - **随机间隔**：任务之间等待 `[minIntervalMs, maxIntervalMs]` 内的随机时长；
 * - **单日上限**：达到 `dailyLimit` 后剩余任务标记 `skipped`；
 * - **指数退避**：`retryable` 错误按 `backoffBaseMs * 2^(n-1)` 重新入队；
 * - **立即熔断**：任一任务返回 `NEED_VERIFY`，剩余队列全部 `skipped` 并推送本地通知。
 *
 * 适配器只暴露 `claimCoupon` 与 `notify`，因此本模块无法触达任何支付能力。
 */
import { randomUUID } from 'node:crypto';
import type {
  ClaimQueuePolicy,
  CouponClaimResult,
  CouponClaimTask,
  LocalNotification,
  PddCoreAdapter,
} from './contracts.js';

/** 编排器需要适配器提供的最小能力（比完整 `PddCoreAdapter` 更窄）。 */
export type ClaimAdapter = Pick<PddCoreAdapter, 'claimCoupon' | 'notify'>;

export interface ClaimOrchestratorDeps {
  adapter: ClaimAdapter;
  policy: ClaimQueuePolicy;
  /** 时钟注入（测试用）。 */
  now?: () => Date;
  /** 等待函数注入（测试用，可记录时长而不真的等待）。 */
  sleep?: (ms: number) => Promise<void>;
  /** 随机数注入（测试用），默认 `Math.random`。 */
  random?: () => number;
  /** 今日已执行次数（用于跨进程累计配额）。 */
  todayCount?: number;
  /** 冷却结束后是否自动恢复，默认 `true`。 */
  autoResumeAfterCooldown?: boolean;
}

export interface ClaimRunSummary {
  executed: number;
  claimed: number;
  skipped: number;
  failed: number;
  stoppedBy: 'drained' | 'need_verify' | 'daily_limit' | 'circuit_breaker';
  results: CouponClaimResult[];
}

const DEFAULT_POLICY: ClaimQueuePolicy = {
  dailyLimit: 30,
  minIntervalMs: 8_000,
  maxIntervalMs: 20_000,
  backoffBaseMs: 30_000,
  circuitBreakerThreshold: 3,
  circuitBreakerCooldownMs: 1_800_000,
};

export class ClaimOrchestrator {
  private readonly adapter: ClaimAdapter;
  private readonly policy: ClaimQueuePolicy;
  private readonly now: () => Date;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly random: () => number;
  private readonly autoResume: boolean;

  private readonly tasks: CouponClaimTask[] = [];
  private readonly results: CouponClaimResult[] = [];
  private todayCount: number;
  private consecutiveFailures = 0;
  private cooldownUntil = 0;
  private running = false;
  private stopped = false;
  /** 刚做完退避等待的任务再次入队时，不再叠加一次抖动间隔。 */
  private skipJitterOnce = false;

  constructor(deps: ClaimOrchestratorDeps) {
    this.adapter = deps.adapter;
    this.policy = { ...DEFAULT_POLICY, ...deps.policy };
    this.now = deps.now ?? (() => new Date());
    this.sleep = deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.random = deps.random ?? Math.random;
    this.autoResume = deps.autoResumeAfterCooldown ?? true;
    this.todayCount = deps.todayCount ?? 0;
  }

  get queue(): CouponClaimTask[] {
    return this.tasks.filter((task) => task.status === 'queued');
  }

  get history(): CouponClaimResult[] {
    return [...this.results];
  }

  /** 是否因 `NEED_VERIFY` 熔断而停止。 */
  get halted(): boolean {
    return this.stopped;
  }

  get remainingQuota(): number {
    return Math.max(0, this.policy.dailyLimit - this.todayCount);
  }

  enqueue(task: Omit<CouponClaimTask, 'id' | 'status' | 'attempts'> & { id?: string; attempts?: number }): CouponClaimTask {
    const full: CouponClaimTask = {
      id: task.id ?? randomUUID(),
      couponId: task.couponId,
      entry: task.entry,
      gameSlug: task.gameSlug,
      scheduledAt: task.scheduledAt,
      priority: task.priority,
      attempts: task.attempts ?? 0,
      maxAttempts: task.maxAttempts,
      status: 'queued',
    };
    this.tasks.push(full);
    return full;
  }

  enqueueMany(tasks: Array<Parameters<ClaimOrchestrator['enqueue']>[0]>): CouponClaimTask[] {
    return tasks.map((task) => this.enqueue(task));
  }

  private pickNext(): CouponClaimTask | undefined {
    const queued = this.queue.filter((task) => (task.scheduledAt ? Date.parse(task.scheduledAt) <= this.now().getTime() : true));
    if (queued.length === 0) return undefined;
    return queued.sort((a, b) => a.priority - b.priority || Date.parse(a.scheduledAt || '') - Date.parse(b.scheduledAt || ''))[0];
  }

  private notify(payload: LocalNotification): void {
    void this.adapter.notify(payload).catch(() => undefined);
  }

  private interval(): number {
    const { minIntervalMs, maxIntervalMs } = this.policy;
    const span = Math.max(0, maxIntervalMs - minIntervalMs);
    return minIntervalMs + Math.round(this.random() * span);
  }

  private backoffDelay(attempt: number): number {
    const base = this.policy.backoffBaseMs * 2 ** Math.max(0, attempt - 1);
    return Math.min(base, 600_000);
  }

  private makeResult(
    task: CouponClaimTask,
    status: CouponClaimResult['status'],
    message: string,
    durationMs: number,
    coupon: CouponClaimResult['coupon'] = null,
  ): CouponClaimResult {
    return {
      taskId: task.id,
      status,
      coupon,
      message,
      durationMs,
      finishedAt: this.now().toISOString(),
    };
  }

  /** 执行队列，直到清空 / 配额用尽 / 熔断。 */
  async run(): Promise<ClaimRunSummary> {
    if (this.running) throw new Error('编排器已在运行');
    this.running = true;
    const summary: ClaimRunSummary = {
      executed: 0,
      claimed: 0,
      skipped: 0,
      failed: 0,
      stoppedBy: 'drained',
      results: [],
    };

    try {
      for (;;) {
        if (this.stopped) {
          summary.stoppedBy = 'need_verify';
          break;
        }
        if (this.cooldownUntil > this.now().getTime()) {
          if (!this.autoResume) {
            summary.stoppedBy = 'circuit_breaker';
            break;
          }
          await this.sleep(this.cooldownUntil - this.now().getTime());
          this.cooldownUntil = 0;
          this.consecutiveFailures = 0;
        }
        if (this.remainingQuota <= 0) {
          summary.stoppedBy = 'daily_limit';
          for (const task of this.queue) {
            task.status = 'skipped';
            const result = this.makeResult(task, 'rate_limited', '已达单日领券上限', 0);
            this.results.push(result);
            summary.results.push(result);
            summary.skipped += 1;
          }
          break;
        }

        const task = this.pickNext();
        if (!task) break;

        if (summary.executed > 0 && !this.skipJitterOnce) {
          await this.sleep(this.interval());
        }
        this.skipJitterOnce = false;

        task.status = 'running';
        task.attempts += 1;
        this.todayCount += 1;
        summary.executed += 1;
        const startedAt = Date.now();

        const outcome = await this.adapter.claimCoupon(task.entry, task.couponId ?? '');
        const duration = Math.max(0, Date.now() - startedAt);

        if (outcome.ok) {
          const value = outcome.value;
          const result = { ...value, durationMs: value.durationMs || duration };
          this.results.push(result);
          summary.results.push(result);

          if (result.status === 'need_verify') {
            const remaining = this.queue.length;
            task.status = 'need_verify';
            summary.stoppedBy = 'need_verify';
            this.haltRemaining('需要人工完成拼多多验证，队列已暂停');
            summary.skipped += remaining;
            break;
          }

          if (result.status === 'claimed') {
            task.status = 'succeeded';
            summary.claimed += 1;
            this.consecutiveFailures = 0;
            continue;
          }

          if (result.status === 'failed' || result.status === 'rate_limited') {
            task.status = 'failed';
            summary.failed += 1;
            this.consecutiveFailures += 1;
            if (this.consecutiveFailures >= this.policy.circuitBreakerThreshold) {
              this.openCircuit();
            }
            continue;
          }

          task.status = 'skipped';
          summary.skipped += 1;
          continue;
        }

        const error = outcome.error;
        if (error.code === 'NEED_VERIFY') {
          const remaining = this.queue.length;
          task.status = 'need_verify';
          summary.stoppedBy = 'need_verify';
          this.haltRemaining(error.message || '需要人工完成拼多多验证，队列已暂停');
          summary.skipped += remaining;
          break;
        }

        const result = this.makeResult(task, 'failed', error.message, duration);
        this.results.push(result);
        summary.results.push(result);

        const willRetry = error.retryable && task.attempts < task.maxAttempts;
        if (willRetry) {
          // 重试中的失败不计入终态统计，也不触发熔断计数。
          task.status = 'queued';
          await this.sleep(this.backoffDelay(task.attempts));
          this.skipJitterOnce = true;
          continue;
        }

        task.status = 'failed';
        summary.failed += 1;
        this.consecutiveFailures += 1;
        if (this.consecutiveFailures >= this.policy.circuitBreakerThreshold) {
          this.openCircuit();
        }
      }
    } finally {
      this.running = false;
    }

    return summary;
  }

  private openCircuit(): void {
    this.cooldownUntil = this.now().getTime() + this.policy.circuitBreakerCooldownMs;
    this.notify({
      level: 'warning',
      title: '领券队列已熔断',
      body: `连续失败 ${this.policy.circuitBreakerThreshold} 次，暂停 ${Math.round(
        this.policy.circuitBreakerCooldownMs / 60_000,
      )} 分钟`,
      refId: null,
    });
  }

  /** 熔断：剩余任务全部标记 skipped，并推送一次通知。 */
  private haltRemaining(message: string): void {
    this.stopped = true;
    for (const task of this.tasks) {
      if (task.status !== 'queued') continue;
      task.status = 'skipped';
    }
    this.notify({ level: 'error', title: '需要人工完成验证', body: message, refId: null });
  }

  /** 用户完成验证后恢复队列。 */
  resume(): void {
    this.stopped = false;
    this.consecutiveFailures = 0;
    this.cooldownUntil = 0;
  }
}
