# M2 架构设计：多端领券引擎与客户端（冻结稿）

> 目标读者：准备动手写 `packages/pdd-core`、DSH 插件、桌面端与 Android 端的工程师。
> 契约源文件：`packages/pdd-core/src/contracts.ts`。**本文出现的所有接口名、字段名都必须与它逐字一致**；
> 需要改动时先改契约，再改本文，最后才写实现。

三条不可协商的红线（第 5 章给出可执行的审计手段）：

1. **没有支付能力**：任何端、任何层都不存在加购、提交订单、唤起支付、自动兑换积分的方法。
2. **登录态不出本机**：Cookie / Profile 只留在用户机器上，云端只接收脱敏报价 `ObservationReport`。
3. **不绕风控**：一旦出现滑块或安全验证，会话立刻进入 `NEED_VERIFY`，等用户手动处理。

---

## 1. 拼多多百亿补贴优惠券体系建模

### 1.1 价格链路

一次真实成交的价格是这样一层层叠出来的（自上而下依次收紧）：

```
商品标价 listPrice
  └─ 百亿补贴价 subsidyPrice        ← 云端公开口径（App/网页活动页展示价）
       └─ 平台券
            ├─ 百亿消费券 platform_subsidy   （品牌/品类消费券，通常满减）
            ├─ 大促通用券 promo_general      （大促期间的平台通用券）
            ├─ 地区消费券 regional           （按收货地区发放，scope=region）
            ├─ 每日签到 checkin              （小额无门槛）
            └─ 砸金蛋 egg_smash              （小额无门槛 / 满减小额）
       └─ 店铺券 shop                     （scope=shop，仅该店可用）
            └─ 支付立减 payment_instant    ← 仅提示金额，绝不代为操作
```

对应到 `CouponItem`：

| 链路层级 | `CouponItem.type` | 典型 `scope` | 典型 `ClaimEntry` | 领取方式 | 可否叠加 |
| --- | --- | --- | --- | --- | --- |
| 百亿消费券 | `platform_subsidy` | `category` / `all` | `brand_subsidy_activity` | 活动页点领 | 与其他平台券互斥 |
| 大促通用券 | `promo_general` | `all` | `coupon_center` | 领券中心 | 通常不与百亿券叠 |
| 地区消费券 | `regional` | `region` | `coupon_center` | 领券中心 | 按 `regionCode` 独立 |
| 签到券 | `checkin` | `all` | `checkin_page` | 每日签到 | 可与店铺券叠 |
| 砸金蛋 | `egg_smash` | `all` | `egg_smash_page` | 每日一次 | 可与店铺券叠 |
| 店铺券 | `shop` | `shop` | `personal_center` | 店铺页领 | 与平台券叠 |
| 支付立减 | `payment_instant` | `all` | `personal_center` | **只读展示** | 不参与计算 |

`CouponItem` 用 `discountKind` 区分两种形态：

- `fixed_amount`：`amount` 为满减金额（元），`percent` 为 `null`；
- `percent`：`percent` 为折扣百分比（0–100），`amount` 为 `null`，`maxDiscount` 为封顶金额。

门槛统一放 `threshold`（元，0 表示无门槛）；时间统一 `validFrom` / `validTo`（ISO 8601）；
领取状态用 `status`（`available` / `used` / `expired` / `pending_claim` / `claim_failed`）；
`requiresVerify` 表示该券需要用户先完成一次人机验证才能领，编排器遇到它会降级为「提示用户手动领取」。

券包由 `UserCouponWallet` 承载：

```ts
interface UserCouponWallet {
  accountLabel: string;            // 脱敏账号标签，如 pdd***01
  updatedAt: string;               // 本次同步时间
  items: CouponItem[];
  countsByType: Record<CouponType, number>;
  expiringSoonIds: string[];       // 24 小时内过期
}
```

### 1.2 「千人千面」的口径拆分

拼多多给每个人展示的券不同，导致同一个商品在不同手机上「到手价」不一样。CardRadar 用两套口径彻底分开：

| 口径 | 载体类型 | 数据来源 | 是否上云 | 是否需要登录 | 展示要求 |
| --- | --- | --- | --- | --- | --- |
| **公开百亿补贴价**（全员一致） | `PriceBaseline` | 云端采集的活动页 / 商品页 | 是（`ObservationReport`） | 否 | 直接展示，可与他人对比 |
| **本地个人叠券预估价**（千人千面） | `PersonalizedPriceEstimate` | 本机 `UserCouponWallet` + `PriceBaseline` | 否 | 是 | 必须带 `isPersonalized=true` 与 `disclaimer` |

`PriceBaseline` 的三个价格字段含义固定：

- `listPrice`：券前标价，可能为 `null`（活动页只显示补贴价时）；
- `subsidyPrice`：百亿补贴价，**不含任何个人券**，是叠券计算的基数；
- `variantKey`：与云端 `VariantOption.key`（`region|edition|cardType`）对齐，保证港版实体卡和钥匙卡不会被混算。

`PersonalizedPriceEstimate` 的计算规则（实现时必须逐条覆盖单测）：

1. `baseline.subsidyPrice == null` → `blockedReason = 'no_baseline_price'`，`estimatedFinalPrice = null`。
2. `wallet` 未同步（`updatedAt` 为空）→ `blockedReason = 'wallet_not_synced'`。
3. 会话处于 `NEED_VERIFY` → `blockedReason = 'session_need_verify'`，避免用过期的券包算价。
4. 候选券 = `status === 'available'` 且 `validFrom ≤ now ≤ validTo` 且 `threshold ≤ baseline.subsidyPrice`；
   过滤后为空 → `blockedReason = 'no_eligible_coupon'`。
5. 排序：先按类型优先级（`platform_subsidy` → `promo_general` → `regional` → `checkin` / `egg_smash` → `shop`），
   同类型按抵扣金额倒序；`stackable === false` 的类型最多命中一张。
6. 计算：`fixed_amount` 直接减 `amount`；`percent` 减 `min(subsidyPrice * percent / 100, maxDiscount)`。
7. `estimatedFinalPrice = round2(max(subsidyPrice - Σ discount, 0.01))`；`estimatedSavings = round2(subsidyPrice - estimatedFinalPrice)`。
8. 只要 `applied.length > 0` 或绑定了个人券包，`isPersonalized = true`；`disclaimer` 固定为：
   「此价格按你本机券包估算，实际以拼多多结算页为准；CardRadar 不代下单、不代支付。」
9. `walletFingerprint = hash(wallet.updatedAt + sorted(couponId))`，前端拿它判断是否过期重算。

`applied` 里每条 `AppliedCoupon` 都要写清 `thresholdSatisfied` 与中文 `reason`，
这样用户能看懂「为什么差 12 块没凑到满 200」。

---

## 2. Monorepo 目录与分层架构

### 2.1 目录树（M2 完成态）

```
cardradar/
├─ apps/
│  ├─ server/                 # 现有 Hono + node:sqlite（云端）
│  ├─ web/                    # 现有公开网页（云端只读）
│  ├─ dsh-plugin/             # NEW dsh-cardradar：Linux 首选形态
│  │  ├─ src/index.ts         # 插件入口：lifecycle + schedules
│  │  ├─ src/bridge.ts        # DshPluginBridge 实现（宿主通信）
│  │  ├─ src/panel/           # 面板视图（日志 / 券包 / 心愿单 / 3D 跳转）
│  │  └─ src/theme.css        # 浅色/暗色变量
│  ├─ desktop/                # NEW Windows / Linux 独立端
│  │  ├─ sidecar/             # Node 进程：pdd-core + 本地 HTTP
│  │  └─ shell/               # 外壳（M2.3 用 Tauri 包装）
│  └─ android/                # NEW PWA / Capacitor
│     ├─ app/                 # 查价 + 3D 卡带柜 + 降价推送
│     └─ helper/              # 可选、独立解耦的无障碍辅助模块
├─ packages/
│  ├─ shared/                 # 现有：类型与价格工具
│  ├─ catalog/                # 现有：目录扩容
│  └─ pdd-core/               # 跨端核心（不含 UI、不含浏览器依赖）
│     ├─ src/contracts.ts         # 冻结契约
│     ├─ src/profile-lock.ts      # 跨端 Profile 文件锁（M2.1 已实现）
│     ├─ src/session-machine.ts   # 扫码登录状态机（M2.1 已实现）
│     ├─ src/claim-orchestrator.ts# 领券编排 + 熔断（M2.1 已实现）
│     ├─ src/estimator.ts         # 叠券预估纯函数（M2.1 已实现）
│     ├─ src/reporter.ts          # 脱敏批次构造与上报（M2.1 已实现）
│     ├─ src/wallet/              # 券包页面解析（M2.2，需适配器）
│     └─ src/adapters/            # 各端适配器（desktop / dsh / cli，M2.2）
├─ tools/                     # 现有采集脚本
└─ docs/
   ├─ architecture/multi-platform-coupon-design.md   # 本文
   └─ catalog-expansion.md
```

### 2.2 `packages/pdd-core`：分层与职责边界

| 层 | 目录 | 负责 | **禁止** |
| --- | --- | --- | --- |
| 契约 | `src/contracts.ts` | 全部类型与接口 | 出现实现代码 |
| 文件锁 | `src/profile-lock.ts` | `ProfileLock`：原子抢锁、心跳续租、陈旧锁自愈 | 读写 Profile 内容 |
| 会话 | `src/session-machine.ts` | `SessionMachine`：`SessionState` 流转、二维码生命周期 | 触碰商品页、提订单 |
| 券包 | `src/wallet/`（M2.2） | 页面文本 → `CouponItem` 标准化、去重 | 保存原始 HTML、保存 Cookie |
| 预估 | `src/estimator.ts` | `UserCouponWallet` × `PriceBaseline` → `PersonalizedPriceEstimate` | 发起网络请求 |
| 编排 | `src/claim-orchestrator.ts` | `CouponClaimTask` 队列、退避、熔断 | 直接操作页面（必须经 `PddCoreAdapter`） |
| 上报 | `src/reporter.ts` | `ObservationBatch` 组包、白名单脱敏、重试 | 读取账号信息 |
| 适配 | `src/adapters/`（M2.2） | 实现 `PddCoreAdapter` | 导出任何支付语义方法 |

`pdd-core` 本身不依赖浏览器；所有页面操作都通过 `PddCoreAdapter` 注入，因此同一套编排逻辑可以在
DSH 插件（复用宿主浏览器）、桌面端（自带 Chromium）、本地 CLI（Playwright 调试）里跑。

### 2.3 `apps/dsh-plugin`（推荐给 Linux 用户）

**复用现有登录态，避免并发锁冲突**

`dsh-pdd-web-assistant` 已经维护了一份本地 Chrome Profile。插件不能自己再开一份，否则拼多多会判定异常登录。
做法：

1. 插件启动时调用 `DshPluginBridge.isProfileBusy()`；若被占用，面板显示「另一个任务正在使用登录态」并退避。
2. 空闲时调用 `DshPluginBridge.attachExistingProfile()`，内部走同一份 Profile 目录 + 同一把文件锁（见 5.3）。
3. 全进程**只允许一个**浏览器上下文：领券、券包同步、报价读取共用，串行执行（第 3.2 节的队列）。

**生命周期与定时任务**

```ts
// src/index.ts 伪代码
export async function activate(bridge: DshPluginBridge) {
  const theme = await bridge.getTheme();                 // 'light' | 'dark'
  applyTheme(theme);
  bridge.onThemeChange(applyTheme);

  await bridge.registerSchedule({ id: 'wallet-sync', cron: '0 0,6,12,18 * * *', label: '券包同步', enabled: true });
  await bridge.registerSchedule({ id: 'coupon-claim', cron: '0 9,21 * * *', label: '自动领券', enabled: false });
  await bridge.registerSchedule({ id: 'price-watch', cron: '0 0,6,12,18 * * *', label: '心愿单降价检查', enabled: true });
}

export async function deactivate(bridge: DshPluginBridge) {
  await bridge.unregisterSchedule('coupon-claim');
  await adapter.dispose();
}
```

**主题变量**：面板只使用 `--cr-*` 变量，宿主深浅色切换时整块重绘，不写死颜色。

```css
:root { --cr-bg: #fbf8f1; --cr-ink: #171512; --cr-accent: #e60012; --cr-warn: #b45309; }
[data-dsh-theme='dark'] { --cr-bg: #14161c; --cr-ink: #f3f5f8; --cr-accent: #ff4d5e; --cr-warn: #fbbf24; }
```

**面板四个核心视图**

| 视图 | 数据来源 | 关键交互 |
| --- | --- | --- |
| 今日领券日志 | `DshPanelSnapshot.recentClaims` | 按 `CouponClaimResult.status` 着色；`need_verify` 置顶并给出「去完成验证」按钮 |
| 我的可用券包 | `DshPanelSnapshot.wallet` | 按 `CouponType` 分组，显示 `threshold` 与到期倒计时（`expiringSoonIds`） |
| 心愿单降价提醒 | `PersonalizedPriceEstimate` 历史 | 展示「补贴价 → 预估到手价」两列，标注 `isPersonalized` |
| 快捷跳转 3D 卡带库 | `https://card.hebeijiantan.com` | `shell.openExternal`，不内嵌网页 |

### 2.4 `apps/desktop`：Windows / Linux 独立端选型

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| A. 本地 Node CLI + Localhost 控制台 | 纯 TS，复用 pdd-core；调试简单；Linux 上零额外依赖 | 需要用户装 Node；没有原生窗口 | **M2.2 先做**，作为功能基线 |
| B. Tauri 轻壳 + Node sidecar | 安装包小（~10 MB 壳 + sidecar）；系统 WebView；自动更新成熟 | 仍需随包分发 Chromium（自动化必需）；跨平台构建链较重 | **M2.3 包装 A** |

最终形态：**A 作为内核，B 作为外壳**。`apps/desktop/sidecar` 启动后监听 `127.0.0.1` 的随机端口，
用一次性 token 保护本地 HTTP；Tauri 只负责窗口 + 托盘 + 自动更新，不承载业务逻辑。

- 打包：sidecar 用 `node --experimental-sea` 生成单文件可执行；Chromium 用 Playwright 的 `chromium-headless-shell` 单独分发。
- 更新：GitHub Releases 提供 `latest.json`（版本、sha256、签名），Tauri updater 校验签名后替换；CLI 版另有 `cardradar-desktop update`。
- 隐私：安装目录之外只写 `~/.cardradar/`（券包缓存、日志、Profile 锁），卸载保留用户数据需二次确认。

### 2.5 `apps/android`：为什么不在手机上跑无头浏览器

手机端强跑无头浏览器有三个硬伤：

1. **风控**：移动网络 + 非常规 UA + 无头特征，是拼多多风控最先命中的组合，几乎必然触发 `NEED_VERIFY`。
2. **功耗与后台限制**：Android 会杀后台 WebView；维持登录态需要常驻前台服务，体验和审核都不友好。
3. **合规**：应用商店对「模拟用户操作电商 App」敏感，自动领券脚本容易触碰平台条款。

务实分层：

| 层 | 能力 | 技术 | 是否需要登录态 |
| --- | --- | --- | --- |
| L1 PWA | 查价、价格走势、3D 卡带柜、降价提醒 | 现有 React 前端 + manifest + Service Worker | 否 |
| L2 Capacitor 外壳 | 上架、推送、离线缓存 | Capacitor + FCM/厂商推送 | 否 |
| L3 可选手动叠券 | 用户手动把券面额填进「我的券包」（不抓取） | 本地表单 + 同一套 `PersonalizedPriceEstimate` 算法 | 否 |
| L4 无障碍辅助（独立 APK，默认关闭） | 只在用户**当前可见**的领券页做一次性点击 | Android `AccessibilityService` | 是，仅在本机 |

L4 的隔离边界（写进代码注释与商店说明）：

- 只识别 `ClaimEntry` 白名单页面（`coupon_center` / `checkin_page` / `egg_smash_page`），
  一旦界面标题命中「订单」「结算」「支付」立即 `return`，并从无障碍事件源解绑。
- 不读取、不上传任何 UI 树文本；只上报 `CouponClaimResult` 的状态枚举。
- 不包含任何循环自动点击，单次触发上限 1 次/分钟，与桌面端 `ClaimQueuePolicy` 解耦。
- 与 `packages/pdd-core` 之间只有一个窄接口（输入：当前页面分类；输出：是否允许点击），确保无法越权。

---

## 3. 核心状态机与任务调度

### 3.1 扫码登录会话状态机

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> QR_READY: startQrLogin()
    QR_READY --> SCANNING: 用户扫码 / pollQrLogin()
    SCANNING --> LOGGED_IN: 登录成功
    SCANNING --> EXPIRED: 超过 expiresAt
    QR_READY --> EXPIRED: 超过 expiresAt
    LOGGED_IN --> NEED_VERIFY: 触发滑块 / 安全验证
    SCANNING --> NEED_VERIFY: 触发滑块 / 安全验证
    NEED_VERIFY --> SCANNING: 用户手动完成验证
    NEED_VERIFY --> IDLE: 用户放弃
    EXPIRED --> QR_READY: 重新生成二维码
    LOGGED_IN --> IDLE: logout()
```

`QrLoginSession` 是这台机器上唯一持有登录进度的对象；`pollQrLogin` 建议 2 秒一次，二维码 TTL 120 秒。
进入 `NEED_VERIFY` 时必须写入 `verifyReason` 与中文 `message`，并立刻调用 `notify()`。

### 3.2 领券任务编排

```mermaid
stateDiagram-v2
    [*] --> queued: 生成 CouponClaimTask
    queued --> running: 队列取出（串行）
    running --> succeeded: ClaimResultStatus = claimed
    running --> skipped: already_claimed / skipped_threshold / no_coupon_found
    running --> failed: failed / rate_limited
    running --> need_verify: 触发验证
    failed --> queued: attempts < maxAttempts（指数退避）
    need_verify --> [*]: 熔断，整个队列暂停并通知用户
```

调度纪律（`ClaimQueuePolicy` 默认值）：

| 项 | 默认 | 说明 |
| --- | --- | --- |
| `dailyLimit` | 30 | 单日最多领券动作次数 |
| `minIntervalMs` / `maxIntervalMs` | 8000 / 20000 | 任务之间随机等待，避免机械节奏 |
| `backoffBaseMs` | 30000 | 第 n 次重试等待 `base * 2^(n-1)`，上限 10 分钟 |
| `circuitBreakerThreshold` | 3 | 连续失败 3 次进入冷却 |
| `circuitBreakerCooldownMs` | 1800000 | 冷却 30 分钟后自动恢复（仍需用户确认） |

熔断后 `DshPluginBridge.publishEvent({ type: 'need_verify' })` + `notify()`；桌面端走 `PddCoreAdapter.notify()`。

---

## 4. 云端与本地数据交互协议

### 4.1 拉取公开数据

客户端只读调用现有 API（云端的 `GamePriceSummary` 是全员一致的公开口径）：

```
GET https://card.hebeijiantan.com/api/games?excludeKeyCard=1
GET https://card.hebeijiantan.com/api/games/{slug}?region=港版&cardType=ns1
```

映射规则：

| 云端字段 | 本地字段 | 备注 |
| --- | --- | --- |
| `game.price.listPrice` | `PriceBaseline.listPrice` | 券前 |
| `game.price.finalPrice` | `PriceBaseline.subsidyPrice` | 云端券后 = 本地的补贴价基数 |
| `game.price.observedAt` | `PriceBaseline.observedAt` | 判断是否过期（>7 天标 stale） |
| `variants[].key` | `PriceBaseline.variantKey` | 变体隔离，避免钥匙卡污染实体卡 |
| `game.price.regions` / `cardTypes` | 面板筛选器 | 不做价格计算 |

### 4.2 本地合并计算

```
云端 PriceBaseline ─┐
                    ├─► estimate(UserCouponWallet, PriceBaseline) ─► PersonalizedPriceEstimate ─► UI
本机 UserCouponWallet ┘
```

整个计算在本地完成，不产生任何上行请求；`walletFingerprint` 变化或 `baseline.observedAt` 变化时重算。

### 4.3 上行：脱敏报价

```http
POST https://card.hebeijiantan.com/api/ingest/observations
Authorization: Bearer <INGEST_TOKEN>
Content-Type: application/json
```

请求体是 `ObservationBatch`（服务端只读取其中的 `observations` 数组，其余字段用于排障）：

```json
{
  "batchId": "b7c1f0d2-...",
  "createdAt": "2026-12-24T08:00:00.000Z",
  "producer": "dsh-cardradar@0.1.0",
  "observations": [
    {
      "goodsId": "1041047626609",
      "gameId": "0100000000010000",
      "title": "任天堂香港直邮 超级马力欧 奥德赛 港版中文",
      "listPrice": null,
      "finalPrice": 185,
      "subsidy": true,
      "verifiedSubsidy": true,
      "source": "activity",
      "observedAt": "2026-12-24T07:55:12.000Z",
      "region": "港版",
      "cardType": "ns1"
    }
  ]
}
```

**允许字段**：`ObservationReport` 的全部字段。
**禁止字段**（上传前由 `packages/pdd-core/src/report` 断言，违者抛错）：任何形如
`cookie` / `token` / `session` / `account` / `phone` / `profile` / `deviceId` 的键，以及原始页面 HTML。
上报失败按 30s / 2min / 10min 三次退避重试，`batchId` 相同不重复入队。

---

## 5. 安全审计清单

### 5.1 编译期（类型）

- `contracts.ts` 末尾的 `NoForbiddenMembers<T>` + `PDD_CORE_ADAPTER_IS_PAYMENT_FREE` /
  `DSH_BRIDGE_IS_PAYMENT_FREE` 常量：只要给 `PddCoreAdapter` 或 `DshPluginBridge` 加了
  `checkout` / `pay` / `addToCart` / `redeemPoints` 之类成员，`tsc` 直接失败。
- `AdapterCapability` 里不存在支付相关能力，编排器无法请求不存在的能力。

### 5.2 构建期（Lint / CI）

```jsonc
// .eslintrc（示意）：把「支付语义」变成构建错误
{
  "rules": {
    "no-restricted-syntax": ["error",
      { "selector": "Literal[value=/提交订单|立即购买|去结算|确认支付|收银台/]",
        "message": "禁止出现支付语义文案或选择器" },
      { "selector": "MemberExpression[property.name=/^(checkout|pay|addToCart|submitOrder)$/]",
        "message": "禁止引用支付相关方法" }
    ],
    "no-restricted-imports": ["error", { "patterns": ["**/payment/**", "**/checkout/**"] }]
  }
}
```

CI 追加三个测试：

1. **脱敏断言**：`JSON.stringify(observation).match(/cookie|token|session|account|phone|profile/i) === null`。
2. **出口白名单**：拦截 `fetch` / `net.request`，只允许 `*.yangkeduo.com`、`*.pinduoduo.com`、
   `card.hebeijiantan.com`、`api.metacritic.com` 等显式域名，其余直接抛错。
3. **目录隔离**：`packages/pdd-core` 不得 import `apps/*`；`apps/*` 不得直接读 Profile 文件
   （只能经 `PddCoreAdapter`）。用 `eslint-plugin-boundaries` 或简单的 import 图脚本校验。

### 5.3 运行期

- **Profile 文件锁**：`~/.cardradar/profile.lock`，内容为
  `{ pid, owner, acquiredAt, heartbeatAt, token }`（由 `ProfileLock` 写入，`token` 用于确认锁归属）。
  每 15 秒心跳；超过 90 秒无心跳或持有进程已退出即判定为陈旧锁并安全抢占。
  所有端（DSH 插件 / 桌面 sidecar / CLI）共用同一把锁，这是「避免并发 Profile 损坏」的唯一入口。
  实现见 `packages/pdd-core/src/profile-lock.ts`。
- **单实例守卫**：sidecar 启动即抢锁，抢不到直接退出并提示「已在运行」。
- **Cookie 生命周期**：只在 `~/.cardradar/profile/` 内，权限 `0700`；任何序列化出口（日志、上报、
  崩溃上报）先过 `redact()`，命中 `PID`/`mobile_token`/`api_uid` 等键直接替换为 `***`。
- **日志脱敏**：手机号、订单号、店铺 id 统一正则替换；`CouponClaimResult.message` 不允许拼接原始 HTML。
- **验证即停**：`NEED_VERIFY` 状态下适配器拒绝执行 `claimCoupon`，返回 `AdapterError.code = 'NEED_VERIFY'`。
- **密钥存放**：`INGEST_TOKEN` 存 OS keychain（`keytar` / libsecret / Windows Credential Manager），
  不写 `.env`、不进 Git。

---

## 6. 分阶段路线图

### M2.1 —— 契约冻结 + 纯逻辑引擎（**已完成**）

| 项 | 内容 |
| --- | --- |
| 输入 | 本文 + `contracts.ts`；现有云端 API；`dsh-pdd-web-assistant` 的登录态实现 |
| 输出（已交付） | `src/contracts.ts`、`src/profile-lock.ts`、`src/session-machine.ts`、`src/claim-orchestrator.ts`、`src/estimator.ts`、`src/reporter.ts`；`tests/pdd-core/*` 共 6 个测试文件 |
| 可验证（已通过） | `pnpm --filter @cardradar/pdd-core build`；`pnpm test` 61 条用例；`node tools/check-doc-contracts.mjs` 退出码 0 |
| **不含** | 任何领券点击、任何上报 |

### M2.2 —— 领券编排 + 上报（2 周）

| 项 | 内容 |
| --- | --- |
| 输入 | M2.1 产物；`tools/collect-brand-feed.mjs` 的合规经验 |
| 输出 | `src/claim/`（队列 + 退避 + 熔断）、`src/report/`（脱敏批次上报）、DSH 面板四个视图、桌面端方案 A（CLI + localhost 控制台） |
| 可验证 | 队列在 `NEED_VERIFY` 时 100% 停止；单日配额与随机间隔生效；上报体通过 5.2 的三条 CI 测试；桌面端能完成「登录 → 领券 → 看到日志」闭环 |
| **不含** | 支付相关任何代码；Android |

### M2.3 —— 多端包装与发布（2 周）

| 项 | 内容 |
| --- | --- |
| 输入 | M2.2 的 sidecar 与面板 |
| 输出 | Tauri 外壳（Windows / Linux 安装包 + 自动更新）、Android PWA/Capacitor（查价 + 3D 柜 + 推送）、可选的 L4 无障碍辅助模块（默认关闭） |
| 可验证 | 三端价格口径一致（同一 `baseline` + 同一 `wallet` 得到同一 `estimatedFinalPrice`）；安装包体积与启动时间达标；商店隐私说明写明「不代下单、不代支付」 |

---

## 附录 A：关键取舍

1. **契约先行**：先冻结类型与文档，再写抓取实现。拼多多页面结构变化频繁，把易变部分关进 `PddCoreAdapter`，
   核心编排与预估逻辑保持稳定。
2. **桌面端「先 CLI 后 Tauri」**：CLI + localhost 控制台能最快验证业务闭环，Tauri 只做壳，避免早期被跨平台构建链拖住。
3. **Android 不跑无头浏览器**：风控、功耗、商店合规三重障碍，收益远小于风险；改用 PWA + 手动叠券 + 可选的无障碍单次点击。
4. **两套价格口径硬分离**：`PriceBaseline` 上云、`PersonalizedPriceEstimate` 不出本机，从数据结构层面避免「个人券价格」污染公开数据。
5. **文件锁而非进程锁**：跨端共享同一 Profile 时，只有文件锁能在崩溃后自愈（心跳超时抢占）。

## 附录 B：已确认决策（ADR）

### ADR-1 桌面 sidecar 的本地安全边界

**决策**：不上自签 TLS。sidecar 严格只监听 `127.0.0.1`，每次启动生成一次性随机 Bearer Token 注入外壳，
并同时校验 `Origin` 与 `Host` 白名单（只接受 `127.0.0.1` / `localhost` 与外壳自身的 origin）。
**理由**：自签证书在 Windows / Linux 上都要处理信任链，收益仅是链路加密；而本机回环流量本身不经过网卡，
真正的威胁是跨站请求与 DNS Rebinding——用 `Host` / `Origin` 白名单 + 一次性 Token 恰好挡住这两类攻击。
**影响**：`apps/desktop/sidecar` 的 HTTP 层必须实现上面三项校验，缺一不可。

### ADR-2 DSH 面板与 3D 卡带库

**决策**：DSH 面板不内嵌 3D WebGL iframe，提供「打开完整版网页」的外链入口。
**理由**：three.js 场景常驻会占用宿主 GPU / WebGL 上下文，插件面板本身只需展示券包与日志；
iframe 里的 WebGL 还容易被宿主的 CSP 与渲染进程策略打断。
**影响**：`DshPluginBridge` 不提供 iframe 容器能力；面板里统一用 `shell.openExternal` 打开 `https://card.hebeijiantan.com`。

### ADR-3 Android 无障碍辅助模块

**决策**：单独立项，独立仓库，与主仓 PWA / Capacitor 查价端**物理隔离**。
**理由**：无障碍服务权限敏感、审核政策随应用商店变化，放在主仓会把合规风险带到查价端；
独立仓库也让「默认不安装」成为默认状态。
**影响**：主仓只保留第 2.5 节的窄接口约定（输入：页面分类；输出：是否允许单次点击），不引入任何无障碍代码。

### ADR-4 店铺券排期

**决策**：M2.2 首版只支持百亿消费券与全场平台券（`platform_subsidy` / `promo_general` / `regional` /
`checkin` / `egg_smash`），店铺券 `shop` 延后到 M2.3 评估。
**理由**：店铺券必须按店铺 id 精确匹配商品，匹配错误会直接给出错误的到手价，误导性比「少算优惠」更严重。
**影响**：`estimator.ts` 的 `EXCLUDED_COUPON_TYPES` 固定包含 `shop` 与 `payment_instant`，
单测覆盖「只有店铺券时不产生任何抵扣」。

## 附录 C：契约字段速查（与 `packages/pdd-core/src/contracts.ts` 逐字一致）

> 本附录由契约源文件派生，CI 的 `tools/check-doc-contracts.mjs` 会校验两边一致；改契约必须同步改这里。

### C.1 枚举 / 联合类型

- **SessionState**：`'IDLE'` | `'QR_READY'` | `'SCANNING'` | `'LOGGED_IN'` | `'NEED_VERIFY'` | `'EXPIRED'`
- **VerifyReason**：`'slider'` | `'captcha'` | `'risk_control'` | `'unusual_traffic'` | `'unknown'`
- **CouponType**：`'platform_subsidy'` | `'promo_general'` | `'regional'` | `'checkin'` | `'egg_smash'` | `'shop'` | `'payment_instant'`
- **CouponDiscountKind**：`'fixed_amount'` | `'percent'`
- **CouponScope**：`'all'` | `'category'` | `'product'` | `'shop'` | `'region'`
- **CouponStatus**：`'available'` | `'used'` | `'expired'` | `'pending_claim'` | `'claim_failed'`
- **ClaimEntry**：`'brand_subsidy_activity'` | `'coupon_center'` | `'checkin_page'` | `'egg_smash_page'` | `'monthly_card'` | `'personal_center'`
- **ClaimTaskStatus**：`'queued'` | `'running'` | `'succeeded'` | `'skipped'` | `'failed'` | `'need_verify'`
- **ClaimResultStatus**：`'claimed'` | `'already_claimed'` | `'no_coupon_found'` | `'skipped_threshold'` | `'rate_limited'` | `'failed'` | `'need_verify'`
- **EstimateBlockedReason**：`'no_baseline_price'` | `'wallet_not_synced'` | `'session_need_verify'` | `'no_eligible_coupon'`
- **AdapterCapability**：`'qr_login'` | `'coupon_wallet_read'` | `'coupon_claim'` | `'activity_page_read'` | `'desktop_notification'` | `'local_profile_lock'`
- **DshThemeMode**：`'light'` | `'dark'`
- **DshEventType**：`'session_changed'` | `'wallet_updated'` | `'claim_finished'` | `'need_verify'` | `'queue_updated'` | `'notification'`
- **ForbiddenMember**：`'checkout'` | `'submitOrder'` | `'createOrder'` | `'addToCart'` | `'pay'` | `'requestPayment'` | `'invokePayment'` | `'redeemPoints'` | `'uploadCookie'` | `'exportCookies'` | `'bypassVerify'` | `'skipCaptcha'`
- **AdapterResult<T>**：`{ ok: true; value: T }` | `{ ok: false; error: AdapterError }`
- **NoForbiddenMembers<T>**：`Extract<keyof T, ForbiddenMember> extends never ? true : never`

### C.2 接口字段

**QrLoginSession**

| 字段 / 方法 | 类型 |
| --- | --- |
| `sessionId` | `string` |
| `state` | `SessionState` |
| `qrImage` | `string` |
| `createdAt` | `string` |
| `expiresAt` | `string` |
| `updatedAt` | `string` |
| `accountLabel` | `string \| null` |
| `verifyReason` | `VerifyReason \| null` |
| `message` | `string` |

**CouponItem**

| 字段 / 方法 | 类型 |
| --- | --- |
| `id` | `string` |
| `type` | `CouponType` |
| `title` | `string` |
| `discountKind` | `CouponDiscountKind` |
| `amount` | `number \| null` |
| `percent` | `number \| null` |
| `maxDiscount` | `number \| null` |
| `threshold` | `number` |
| `scope` | `CouponScope` |
| `scopeRefs` | `string[]` |
| `regionCode` | `string \| null` |
| `shopId` | `string \| null` |
| `validFrom` | `string` |
| `validTo` | `string` |
| `claimedAt` | `string \| null` |
| `status` | `CouponStatus` |
| `sourceEntry` | `ClaimEntry` |
| `stackable` | `boolean` |
| `requiresVerify` | `boolean` |

**UserCouponWallet**

| 字段 / 方法 | 类型 |
| --- | --- |
| `accountLabel` | `string` |
| `updatedAt` | `string` |
| `items` | `CouponItem[]` |
| `countsByType` | `Record<CouponType, number>` |
| `expiringSoonIds` | `string[]` |

**CouponClaimTask**

| 字段 / 方法 | 类型 |
| --- | --- |
| `id` | `string` |
| `couponId` | `string \| null` |
| `entry` | `ClaimEntry` |
| `gameSlug` | `string \| null` |
| `scheduledAt` | `string` |
| `priority` | `number` |
| `attempts` | `number` |
| `maxAttempts` | `number` |
| `status` | `ClaimTaskStatus` |

**CouponClaimResult**

| 字段 / 方法 | 类型 |
| --- | --- |
| `taskId` | `string` |
| `status` | `ClaimResultStatus` |
| `coupon` | `CouponItem \| null` |
| `message` | `string` |
| `durationMs` | `number` |
| `finishedAt` | `string` |

**ClaimQueuePolicy**

| 字段 / 方法 | 类型 |
| --- | --- |
| `dailyLimit` | `number` |
| `minIntervalMs` | `number` |
| `maxIntervalMs` | `number` |
| `backoffBaseMs` | `number` |
| `circuitBreakerThreshold` | `number` |
| `circuitBreakerCooldownMs` | `number` |

**PriceBaseline**

| 字段 / 方法 | 类型 |
| --- | --- |
| `listPrice` | `number \| null` |
| `subsidyPrice` | `number \| null` |
| `observedAt` | `string` |
| `source` | `string` |
| `variantKey` | `string \| null` |

**AppliedCoupon**

| 字段 / 方法 | 类型 |
| --- | --- |
| `couponId` | `string` |
| `type` | `CouponType` |
| `title` | `string` |
| `discount` | `number` |
| `threshold` | `number` |
| `thresholdSatisfied` | `boolean` |
| `reason` | `string` |

**PersonalizedPriceEstimate**

| 字段 / 方法 | 类型 |
| --- | --- |
| `gameId` | `string` |
| `slug` | `string` |
| `title` | `string` |
| `baseline` | `PriceBaseline` |
| `walletFingerprint` | `string` |
| `applied` | `AppliedCoupon[]` |
| `estimatedFinalPrice` | `number \| null` |
| `estimatedSavings` | `number` |
| `isPersonalized` | `boolean` |
| `blockedReason` | `EstimateBlockedReason \| null` |
| `disclaimer` | `string` |
| `computedAt` | `string` |

**ObservationReport**

| 字段 / 方法 | 类型 |
| --- | --- |
| `goodsId` | `string` |
| `gameId?` | `string` |
| `title` | `string` |
| `shopName?` | `string` |
| `url?` | `string` |
| `imageUrl?` | `string` |
| `listPrice` | `number \| null` |
| `finalPrice` | `number \| null` |
| `subsidy` | `boolean` |
| `verifiedSubsidy` | `boolean` |
| `couponText?` | `string` |
| `source` | `PriceSource` |
| `observedAt` | `string` |
| `region?` | `string` |
| `edition?` | `string` |
| `cardType?` | `CardType` |

**ObservationBatch**

| 字段 / 方法 | 类型 |
| --- | --- |
| `batchId` | `string` |
| `createdAt` | `string` |
| `producer` | `string` |
| `observations` | `ObservationReport[]` |

**LocalNotification**

| 字段 / 方法 | 类型 |
| --- | --- |
| `level` | `'info' \| 'success' \| 'warning' \| 'error'` |
| `title` | `string` |
| `body` | `string` |
| `refId` | `string \| null` |

**AdapterError**

| 字段 / 方法 | 类型 |
| --- | --- |
| `code` | `| 'NOT_LOGGED_IN' \| 'NEED_VERIFY' \| 'PROFILE_LOCKED' \| 'PAGE_SHAPE_CHANGED' \| 'RATE_LIMITED' \| 'NETWORK' \| 'UNSUPPORTED' \| 'INTERNAL'` |
| `message` | `string` |
| `retryable` | `boolean` |

**PddCoreAdapter**

| 字段 / 方法 | 类型 |
| --- | --- |
| `readonly id: string` | — |
| `readonly capabilities: ReadonlySet<AdapterCapability>` | — |
| `startQrLogin()` | `Promise<AdapterResult<QrLoginSession>>` |
| `pollQrLogin(sessionId: string)` | `Promise<AdapterResult<QrLoginSession>>` |
| `getSessionSnapshot()` | `Promise<AdapterResult<QrLoginSession>>` |
| `logout()` | `Promise<AdapterResult<void>>` |
| `readCouponEntry(entry: ClaimEntry)` | `Promise<AdapterResult<CouponItem[]>>` |
| `claimCoupon(entry: ClaimEntry, couponId: string)` | `Promise<AdapterResult<CouponClaimResult>>` |
| `readCouponWallet()` | `Promise<AdapterResult<UserCouponWallet>>` |
| `readActivityPrice(goodsId: string)` | `Promise<AdapterResult<PriceBaseline>>` |
| `notify(payload: LocalNotification)` | `Promise<AdapterResult<void>>` |
| `dispose()` | `Promise<void>` |

**DshPanelSnapshot**

| 字段 / 方法 | 类型 |
| --- | --- |
| `session` | `QrLoginSession` |
| `wallet` | `UserCouponWallet \| null` |
| `recentClaims` | `CouponClaimResult[]` |
| `queue` | `CouponClaimTask[]` |
| `todayCount` | `number` |
| `nextRunAt` | `string \| null` |

**DshScheduleSpec**

| 字段 / 方法 | 类型 |
| --- | --- |
| `id` | `string` |
| `cron` | `string` |
| `label` | `string` |
| `enabled` | `boolean` |

**DshPluginBridge**

| 字段 / 方法 | 类型 |
| --- | --- |
| `getTheme()` | `Promise<DshThemeMode>` |
| `onThemeChange(listener: (mode: DshThemeMode) => void): () => void` | — |
| `registerSchedule(spec: DshScheduleSpec)` | `Promise<void>` |
| `unregisterSchedule(id: string)` | `Promise<void>` |
| `triggerSchedule(id: string)` | `Promise<void>` |
| `publishSnapshot(snapshot: DshPanelSnapshot)` | `Promise<void>` |
| `publishEvent(event: DshEvent)` | `Promise<void>` |
| `notify(payload: LocalNotification)` | `Promise<void>` |
| `attachExistingProfile()` | `Promise<AdapterResult<void>>` |
| `isProfileBusy()` | `Promise<boolean>` |

**DshEvent<T = unknown>**

| 字段 / 方法 | 类型 |
| --- | --- |
| `type` | `DshEventType` |
| `at` | `string` |
| `payload` | `T` |

### C.3 编译期红线常量

- `PDD_CORE_ADAPTER_IS_PAYMENT_FREE`：`NoForbiddenMembers<...>`，值为 `true`；出现禁用成员时 `tsc` 直接失败。
- `DSH_BRIDGE_IS_PAYMENT_FREE`：`NoForbiddenMembers<...>`，值为 `true`；出现禁用成员时 `tsc` 直接失败。
