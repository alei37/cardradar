/**
 * CardRadar · 拼多多领券核心契约（M2 冻结稿）
 *
 * 本文件只包含**类型与接口**，不含任何实现。它是 `packages/pdd-core`、DSH 插件、
 * 桌面端与 Android 端之间唯一认可的通信契约，任何字段改动必须先改这里，再改文档
 * `docs/architecture/multi-platform-coupon-design.md`。
 *
 * 三条红线在类型层面强制：
 * 1. 无支付：`PddCoreAdapter` / `DshPluginBridge` 不暴露任何下单、支付、加购、兑积分方法，
 *    并通过文件末尾的 `FORBIDDEN_MEMBER` 编译期断言锁定。
 * 2. 无云端登录态：会话、Cookie、Profile 只出现在 `LocalOnly` 命名空间里，
 *    上报结构 `ObservationReport` 中没有任何账号字段。
 * 3. 不绕风控：`SessionState` 一旦进入 `NEED_VERIFY` 只能由用户手动推进，
 *    适配器没有「跳过验证」能力（`AdapterCapability` 中不存在对应项）。
 */

import type { CardType, PriceSource } from '@cardradar/shared';

// ---------------------------------------------------------------------------
// 1. 会话与扫码登录
// ---------------------------------------------------------------------------

/**
 * 扫码登录会话状态机（严格单向流转，见设计文档第 3 章）：
 *
 * `IDLE → QR_READY → SCANNING → LOGGED_IN`
 * `SCANNING|LOGGED_IN → NEED_VERIFY`（人工处理后可回到 `SCANNING`）
 * `QR_READY|SCANNING → EXPIRED`（二维码失效，需重新 `IDLE → QR_READY`）
 */
export type SessionState = 'IDLE' | 'QR_READY' | 'SCANNING' | 'LOGGED_IN' | 'NEED_VERIFY' | 'EXPIRED';

/** 触发 `NEED_VERIFY` 的原因，用于日志与用户提示，不参与业务判断。 */
export type VerifyReason = 'slider' | 'captcha' | 'risk_control' | 'unusual_traffic' | 'unknown';

/** 一次扫码登录会话。只存在于本机内存 / 本机加密存储，禁止上报。 */
export interface QrLoginSession {
  /** 本次登录尝试的本地 id（uuid），与账号无关，可安全写进日志。 */
  sessionId: string;
  state: SessionState;
  /** 二维码图片：data URL 或本机临时文件路径。 */
  qrImage: string;
  /** 二维码生成时间（ISO 8601）。 */
  createdAt: string;
  /** 二维码失效时间（ISO 8601）。 */
  expiresAt: string;
  /** 最近一次状态变更时间。 */
  updatedAt: string;
  /** 脱敏账号标签，例如 `pdd***01`；未登录时为 `null`。 */
  accountLabel: string | null;
  /** 进入 `NEED_VERIFY` 时的原因。 */
  verifyReason: VerifyReason | null;
  /** 面向用户的一句话说明（中文），空字符串表示无需提示。 */
  message: string;
}

// ---------------------------------------------------------------------------
// 2. 优惠券模型
// ---------------------------------------------------------------------------

/**
 * 价格链路中的优惠券类型，顺序即「叠加优先级」：
 *
 * 百亿消费券 → 大促通用券 → 地区消费券 → 每日签到/砸金蛋 → 店铺券 →（支付立减，仅提示）
 */
export type CouponType =
  | 'platform_subsidy'
  | 'promo_general'
  | 'regional'
  | 'checkin'
  | 'egg_smash'
  | 'shop'
  | 'payment_instant';

/** 券的形态：满减（固定金额）或折扣（百分比，可带封顶）。 */
export type CouponDiscountKind = 'fixed_amount' | 'percent';

/** 券的适用范围。`region` 用于地区消费券，`shop` 用于店铺券。 */
export type CouponScope = 'all' | 'category' | 'product' | 'shop' | 'region';

/** 券在用户券包中的状态。 */
export type CouponStatus = 'available' | 'used' | 'expired' | 'pending_claim' | 'claim_failed';

/** 领券入口，与拼多多页面一一对应，便于任务编排与日志归因。 */
export type ClaimEntry =
  | 'brand_subsidy_activity'
  | 'coupon_center'
  | 'checkin_page'
  | 'egg_smash_page'
  | 'monthly_card'
  | 'personal_center';

/** 一张券。金额单位统一为「元」，百分比为 0–100 的数值。 */
export interface CouponItem {
  /** 本地稳定 id：`<type>:<entry>:<hash>`，用于去重与日志关联。 */
  id: string;
  type: CouponType;
  /** 券标题原文（已去掉账号、手机号等个人信息）。 */
  title: string;
  discountKind: CouponDiscountKind;
  /** `fixed_amount` 时为满减金额，单位元。 */
  amount: number | null;
  /** `percent` 时为折扣百分比，例如 12 表示减 12%。 */
  percent: number | null;
  /** 折扣封顶金额，单位元；无封顶为 `null`。 */
  maxDiscount: number | null;
  /** 使用门槛（满 X 元可用），单位元；0 表示无门槛。 */
  threshold: number;
  scope: CouponScope;
  /** `scope=category|product` 时的适用类目 / 商品 id。 */
  scopeRefs: string[];
  /** `scope=region` 时的地区码，例如 `CN-310000`。 */
  regionCode: string | null;
  /** `scope=shop` 时的店铺 id。 */
  shopId: string | null;
  /** 生效 / 失效时间（ISO 8601）。 */
  validFrom: string;
  validTo: string;
  /** 领取时间；`pending_claim` 为 `null`。 */
  claimedAt: string | null;
  status: CouponStatus;
  /** 来源入口，用于「今日领券日志」展示。 */
  sourceEntry: ClaimEntry;
  /** 是否可与同类券叠加（拼多多仅部分券可叠）。 */
  stackable: boolean;
  /** 该券是否需要人工完成验证后才能领取。 */
  requiresVerify: boolean;
}

/** 用户本机券包。存在于本机，不上传；上报前只能取 `CouponItem` 的公开面额字段。 */
export interface UserCouponWallet {
  /** 脱敏账号标签，例如 `pdd***01`。 */
  accountLabel: string;
  /** 本次同步时间（ISO 8601）。 */
  updatedAt: string;
  items: CouponItem[];
  /** 按类型计数，避免各端重复统计。 */
  countsByType: Record<CouponType, number>;
  /** 24 小时内过期的券 id，供面板提醒。 */
  expiringSoonIds: string[];
}

// ---------------------------------------------------------------------------
// 3. 领券任务与结果
// ---------------------------------------------------------------------------

export type ClaimTaskStatus = 'queued' | 'running' | 'succeeded' | 'skipped' | 'failed' | 'need_verify';

/** 一次领券任务。由编排器生成，串行执行。 */
export interface CouponClaimTask {
  /** 任务 id（uuid），可跨端写进日志。 */
  id: string;
  /** 关联的券模板 id；未识别到具体券时为 `null`（按入口盲扫）。 */
  couponId: string | null;
  entry: ClaimEntry;
  /** 可选：本任务服务的心愿单游戏 slug，用于日志归因。 */
  gameSlug: string | null;
  /** 计划执行时间（ISO 8601）。 */
  scheduledAt: string;
  /** 优先级，数字越小越先执行。 */
  priority: number;
  /** 已尝试次数 / 最大尝试次数。 */
  attempts: number;
  maxAttempts: number;
  status: ClaimTaskStatus;
}

/** 领券结果状态。`need_verify` 会触发熔断，不再重试后续任务。 */
export type ClaimResultStatus =
  | 'claimed'
  | 'already_claimed'
  | 'no_coupon_found'
  | 'skipped_threshold'
  | 'rate_limited'
  | 'failed'
  | 'need_verify';

/** 单次领券的执行结果。 */
export interface CouponClaimResult {
  taskId: string;
  status: ClaimResultStatus;
  /** 成功领取时返回标准化后的券。 */
  coupon: CouponItem | null;
  /** 面向用户的一句话结果说明（中文）。 */
  message: string;
  /** 执行耗时（毫秒）。 */
  durationMs: number;
  /** 结束时间（ISO 8601）。 */
  finishedAt: string;
}

/**
 * 领券编排策略：串行、随机间隔、单日上限、指数退避。
 * 所有数值都可由用户在本机设置面板调整，云端不参与。
 */
export interface ClaimQueuePolicy {
  /** 单日最多发起多少次领券动作。 */
  dailyLimit: number;
  /** 两次任务之间的最小 / 最大间隔（毫秒），实际值在区间内随机。 */
  minIntervalMs: number;
  maxIntervalMs: number;
  /** 失败后的指数退避基数（毫秒），第 n 次重试等待 `base * 2^(n-1)`。 */
  backoffBaseMs: number;
  /** 触发熔断的连续失败次数。 */
  circuitBreakerThreshold: number;
  /** 熔断冷却时间（毫秒），冷却结束后才允许恢复队列。 */
  circuitBreakerCooldownMs: number;
}

// ---------------------------------------------------------------------------
// 4. 个性化价格预估
// ---------------------------------------------------------------------------

/** 公开百亿补贴价：来自云端观测，全员一致，不含任何个人券。 */
export interface PriceBaseline {
  /** 券前标价，单位元；缺失为 `null`。 */
  listPrice: number | null;
  /** 百亿补贴价（券后、未叠个人券），单位元；缺失为 `null`。 */
  subsidyPrice: number | null;
  /** 云端观测时间（ISO 8601）。 */
  observedAt: string;
  /** 云端观测来源页，例如 `brand_subsidy_activity`。 */
  source: string;
  /** 变体标识（地区 + 版本 + 卡带形态），与云端 `VariantOption.key` 对齐。 */
  variantKey: string | null;
}

/** 一张实际参与计算的券及其命中说明。 */
export interface AppliedCoupon {
  couponId: string;
  type: CouponType;
  title: string;
  /** 实际抵扣金额（元）。 */
  discount: number;
  /** 券门槛（元）。 */
  threshold: number;
  /** 是否满足门槛（保留明细，便于解释为什么没凑到）。 */
  thresholdSatisfied: boolean;
  /** 命中说明（中文），例如「满 200 减 20，已满足」。 */
  reason: string;
}

export type EstimateBlockedReason =
  | 'no_baseline_price'
  | 'wallet_not_synced'
  | 'session_need_verify'
  | 'no_eligible_coupon';

/**
 * 个人叠券预估价：只在本机计算，**不上报**。
 *
 * 与云端 `GamePriceSummary` 的关系：`PriceBaseline` 来自云端公开数据，
 * `estimatedFinalPrice` 是「本机券包 + 公开补贴价」的一次性推算，属于千人千面口径，
 * 因此必须通过 `isPersonalized` 与 `disclaimer` 在 UI 上明确标注。
 */
export interface PersonalizedPriceEstimate {
  /** 云端游戏 id。 */
  gameId: string;
  slug: string;
  title: string;
  baseline: PriceBaseline;
  /** 计算时券包快照的指纹（`updatedAt` + 券 id 排序后的哈希），用于判断是否过期。 */
  walletFingerprint: string;
  /** 参与计算的券（按抵扣金额倒序）。 */
  applied: AppliedCoupon[];
  /** 预估到手价（元），保留两位小数；无法计算时为 `null`。 */
  estimatedFinalPrice: number | null;
  /** 相比 `subsidyPrice` 省下的金额（元）。 */
  estimatedSavings: number;
  /** 是否千人千面口径（只要 `applied.length > 0` 或绑定了个人券包即为 `true`）。 */
  isPersonalized: boolean;
  /** 无法计算或被降级时的原因。 */
  blockedReason: EstimateBlockedReason | null;
  /** 必须随价格一起展示的免责声明（中文）。 */
  disclaimer: string;
  /** 计算时间（ISO 8601）。 */
  computedAt: string;
}

// ---------------------------------------------------------------------------
// 5. 脱敏上报
// ---------------------------------------------------------------------------

/**
 * 上报给云端的单条报价。字段与 `POST /api/ingest/observations` 的 Zod schema 对齐，
 * 但**刻意不含**账号、Cookie、Profile 路径等任何可识别字段。
 */
export interface ObservationReport {
  goodsId: string;
  gameId?: string;
  title: string;
  shopName?: string;
  url?: string;
  imageUrl?: string;
  listPrice: number | null;
  finalPrice: number | null;
  subsidy: boolean;
  verifiedSubsidy: boolean;
  couponText?: string;
  /** 采集来源，沿用 `@cardradar/shared` 的 `PriceSource`，避免两端漂移。 */
  source: PriceSource;
  observedAt: string;
  region?: string;
  edition?: string;
  /** 卡带形态，沿用 `@cardradar/shared` 的 `CardType`。 */
  cardType?: CardType;
}

/** 一次上报批次的信封，便于本地重试与去重。 */
export interface ObservationBatch {
  /** 本机生成的批次 id（uuid）。 */
  batchId: string;
  /** 首次生成时间（ISO 8601）。 */
  createdAt: string;
  /** 采集端版本，例如 `dsh-cardradar@0.1.0`，用于服务端排查，不含机器指纹。 */
  producer: string;
  observations: ObservationReport[];
}

// ---------------------------------------------------------------------------
// 6. 运行时适配器
// ---------------------------------------------------------------------------

/**
 * 适配器能力清单。**没有** `payment` / `checkout` / `cart` / `points_redeem`，
 * 这是类型层面对「不下单、不支付」的强制约束。
 */
export type AdapterCapability =
  | 'qr_login'
  | 'coupon_wallet_read'
  | 'coupon_claim'
  | 'activity_page_read'
  | 'desktop_notification'
  | 'local_profile_lock';

/** 本机通知（桌面通知 / DSH 通知），不经过云端。 */
export interface LocalNotification {
  level: 'info' | 'success' | 'warning' | 'error';
  title: string;
  body: string;
  /** 可选：关联的会话或任务 id，用于点击跳转。 */
  refId: string | null;
}

/** 适配器统一返回值，避免各端抛出风格不一致的异常。 */
export type AdapterResult<T> = { ok: true; value: T } | { ok: false; error: AdapterError };

export interface AdapterError {
  code:
    | 'NOT_LOGGED_IN'
    | 'NEED_VERIFY'
    | 'PROFILE_LOCKED'
    | 'PAGE_SHAPE_CHANGED'
    | 'RATE_LIMITED'
    | 'NETWORK'
    | 'UNSUPPORTED'
    | 'INTERNAL';
  message: string;
  /** 是否值得重试（由编排器读取，决定是否退避）。 */
  retryable: boolean;
}

/**
 * 跨端运行时适配器：桌面无头浏览器、DSH 插件的浏览器会话、或本地 CLI 都实现这一份接口。
 *
 * 实现者必须遵守：
 * - 所有读写都在**本机**完成，Profile 目录带文件锁；
 * - 页面结构变化时返回 `PAGE_SHAPE_CHANGED`，不要静默返回空数据；
 * - 检测到滑块 / 验证码立刻把会话切到 `NEED_VERIFY`，禁止任何自动提交。
 */
export interface PddCoreAdapter {
  /** 适配器标识，例如 `desktop-chromium` / `dsh-webview`。 */
  readonly id: string;
  /** 支持的能力集合，编排器据此裁剪任务。 */
  readonly capabilities: ReadonlySet<AdapterCapability>;

  /** 启动扫码登录：返回二维码与首次会话快照。 */
  startQrLogin(): Promise<AdapterResult<QrLoginSession>>;
  /** 轮询登录状态（由调用方按 1.5–3 秒间隔调度）。 */
  pollQrLogin(sessionId: string): Promise<AdapterResult<QrLoginSession>>;
  /** 读取当前会话快照，不触发任何页面跳转。 */
  getSessionSnapshot(): Promise<AdapterResult<QrLoginSession>>;
  /** 退出登录并清理本机会话（不删除历史券包）。 */
  logout(): Promise<AdapterResult<void>>;

  /** 打开领券入口并读取可领券列表（只读，不点领取）。 */
  readCouponEntry(entry: ClaimEntry): Promise<AdapterResult<CouponItem[]>>;
  /** 领取指定券；实现内部必须复用同一浏览器上下文，避免并发 Profile 冲突。 */
  claimCoupon(entry: ClaimEntry, couponId: string): Promise<AdapterResult<CouponClaimResult>>;
  /** 同步整包券包（去重后的可用券）。 */
  readCouponWallet(): Promise<AdapterResult<UserCouponWallet>>;

  /** 读取某个商品当前的公开价格（券前 / 补贴价），用于补充观测。 */
  readActivityPrice(goodsId: string): Promise<AdapterResult<PriceBaseline>>;

  /** 本机通知，用于 `NEED_VERIFY` 或领券结果。 */
  notify(payload: LocalNotification): Promise<AdapterResult<void>>;
  /** 释放浏览器 / 文件锁。 */
  dispose(): Promise<void>;
}

// ---------------------------------------------------------------------------
// 7. DSH 宿主桥
// ---------------------------------------------------------------------------

/** DSH 面板需要的只读快照，宿主据此渲染插件面板。 */
export interface DshPanelSnapshot {
  session: QrLoginSession;
  wallet: UserCouponWallet | null;
  /** 最近 N 条领券日志（新→旧）。 */
  recentClaims: CouponClaimResult[];
  /** 队列中待执行 / 执行中的任务。 */
  queue: CouponClaimTask[];
  /** 今日已执行任务数，用于展示配额。 */
  todayCount: number;
  /** 下一次计划执行时间（ISO 8601），无计划为 `null`。 */
  nextRunAt: string | null;
}

/** DSH 主题，插件面板必须自适应。 */
export type DshThemeMode = 'light' | 'dark';

/** 定时任务声明，交给 DSH 宿主的调度器执行。 */
export interface DshScheduleSpec {
  id: string;
  /** cron 表达式（5 段），例如 `0 0,6,12,18 * * *` 表示每天 0/6/12/18 点。 */
  cron: string;
  /** 任务说明（中文），展示在 DSH 自动化面板。 */
  label: string;
  enabled: boolean;
}

/** 发往 DSH 宿主的事件类型。 */
export type DshEventType =
  | 'session_changed'
  | 'wallet_updated'
  | 'claim_finished'
  | 'need_verify'
  | 'queue_updated'
  | 'notification';

export interface DshEvent<T = unknown> {
  type: DshEventType;
  /** 事件产生时间（ISO 8601）。 */
  at: string;
  payload: T;
}

/**
 * DSH 插件宿主通信契约。插件只通过这些方法跟宿主交互，不直接碰宿主内部状态。
 */
export interface DshPluginBridge {
  /** 读取宿主主题，面板据此在浅色 / 深色下自适应。 */
  getTheme(): Promise<DshThemeMode>;
  /** 订阅主题变化，返回取消订阅函数。 */
  onThemeChange(listener: (mode: DshThemeMode) => void): () => void;

  /** 注册 / 取消定时任务（领券、券包同步）。 */
  registerSchedule(spec: DshScheduleSpec): Promise<void>;
  unregisterSchedule(id: string): Promise<void>;
  /** 立即触发一次调度（用户点「立即执行」）。 */
  triggerSchedule(id: string): Promise<void>;

  /** 推送面板快照，宿主负责渲染与滚动位置保持。 */
  publishSnapshot(snapshot: DshPanelSnapshot): Promise<void>;
  /** 推送事件流（日志行、验证提醒）。 */
  publishEvent(event: DshEvent): Promise<void>;

  /** DSH 通知中心提示。 */
  notify(payload: LocalNotification): Promise<void>;

  /** 复用 `dsh-pdd-web-assistant` 的本地登录态（同一 Profile + 文件锁）。 */
  attachExistingProfile(): Promise<AdapterResult<void>>;
  /** 查询 Profile 是否被其它进程占用。 */
  isProfileBusy(): Promise<boolean>;
}

// ---------------------------------------------------------------------------
// 8. 编译期红线断言
// ---------------------------------------------------------------------------

/** 任何适配器 / 桥接器都不允许出现的能力名。 */
export type ForbiddenMember =
  | 'checkout'
  | 'submitOrder'
  | 'createOrder'
  | 'addToCart'
  | 'pay'
  | 'requestPayment'
  | 'invokePayment'
  | 'redeemPoints'
  | 'uploadCookie'
  | 'exportCookies'
  | 'bypassVerify'
  | 'skipCaptcha';

/** 若 `T` 出现禁用成员，则解析为 `never`，赋值 `true` 会直接编译失败。 */
export type NoForbiddenMembers<T> = Extract<keyof T, ForbiddenMember> extends never ? true : never;

export const PDD_CORE_ADAPTER_IS_PAYMENT_FREE: NoForbiddenMembers<PddCoreAdapter> = true;
export const DSH_BRIDGE_IS_PAYMENT_FREE: NoForbiddenMembers<DshPluginBridge> = true;
