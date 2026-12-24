# Code Review 汇总（2026-12-25）

审查基线：`HEAD 5676dae`，复查到 `dc3b510`；四路只读审查分别覆盖服务端、前端、数据/采集与 `pdd-core`/测试。以下为高置信度发现及本轮处理状态。

## 已修复

- **P0 `catalog:fetch` 可能用 28 款种子覆盖 262 款目录**：已在 `packages/catalog/src/fetch-catalog.ts` 增加非空目录保护，必须显式 `--force` 才能缩小重建（`1f135a1`）。
- **服务端变体筛选回退**：筛选后变体无价格时不再回退到未筛选价格；地区别名/未标注筛选路径已收紧（`2182008` 及后续收紧）。
- **封面缓存**：新封面改为内容哈希文件名（`*-cover-<hash>.webp`），避免 30 天 immutable 缓存挡住更新；本轮又替换了剩余 PS5 风格的 Switch 2 封面。
- **采集误单与提醒**：普通店铺采集增加铁盒/空壳/数字版/双版本过滤；`watch` 只有在确认百亿补贴标识后才发出百亿补贴提醒。
- **数据页面**：普通店铺价与百亿补贴价分离标注；首页移除标题下的小字段落并精简页脚。
- **服务端口径与缓存**：SPA 入口 `/` 与 `/index.html` 补上 `Cache-Control: no-cache`；详情页目录请求失败不再拖垮详情数据（`Promise.all` 改为目录请求单独兜底）。
- **电子版与历史数据**：eShop 扩展为 US / HK / JP / GB 四区，增加 `eshop_price_history` 与 `fx_rates` 表、`eshopSummary`/`eshopHistory` API、最低价区与港服摘要和数字版历史曲线；汇率按采集时点保存，人民币金额标注为估算。
- **普通店铺覆盖与采集节奏**：PDD 普通店铺补采分小批运行，`cardradar-pdd-price.service` 单批上限从 40 降到 20，降低连续搜索触发限流的概率；当前实体卡带已有参考报价覆盖从 49 款提升到 92 款（社区历史另覆盖 124 款），eShop 覆盖 245 款。
- **价格文案口径**：全站统一“页面标价 / 到手参考价 / 暂无报价 / 普通店铺”；明确百亿补贴到手价为页面标价叠加页面可领取的最高优惠后的参考值，不保证人人可得，最终以结算页为准。

## 仍待处理（按优先级）

### P1

- `packages/pdd-core/src/profile-lock.ts`：抢锁/释放存在“先读后删”的 TOCTOU；锁没有自动心跳，损坏锁可能永久阻塞，`waitMs` 选项未生效。
- `packages/pdd-core/src/claim-orchestrator.ts`：`NEED_VERIFY` 后 resume 没有恢复待处理队列；空队列仍会等待冷却；非连续失败计数不会清零。
- `packages/pdd-core/src/estimator.ts`：忽略 `stackable`，同款买多张只计一张。
- `apps/web/src/pages/GamePage.tsx`：slug 切换时可能短暂渲染旧数据，且 `Promise.all` 把目录请求失败耦合到详情页；`SwitchStage3D` 懒加载 chunk 失败缺少 ErrorBoundary。
- `apps/server/src/index.ts` / `db.ts`：ingest 的 Zod 校验与 shared 类型存在漂移；批量报价的字段/枚举需要双向校验。

### P2

- 前端：`CartridgeStage` 的 `extraCardTypes` 默认新数组导致每次父组件重渲染重置预览/WebGL；`CatalogPage` 的 error 状态不会在重试后复位；搜索防抖与 URL 同步可能丢字符；灯箱焦点/键盘可访问性不完整；`CommunityHistory` 用 UTC 中点日期。
- 服务端（剩余）：500 响应仍可能继承公共 60 秒缓存；`latestOffers` 的全量查询存在 N+1/缺少短缓存与限流；eShop ingest 的 Zod 校验与 shared 类型需持续对齐。
- 数据/采集：`collect-brand-feed.mjs` 在未检查详情页前就写入 `verifiedSubsidy: true`，失败时 `goBack` 不保证恢复；`expand-catalog` 对损坏目录非原子写入；`normalizeZhTitle` 的语言后缀处理存在歧义。
- 测试/CI：测试清单硬编码，单测未覆盖 tsc/clean checkout，CI 对关键步骤与 Node 版本（实际需 >= 22.13）有缺口；`check-doc-contracts` 仅为弱匹配。

本轮未尝试覆盖全部 P2；按“先修影响线上数据正确性和缓存的行为，再处理架构与可访问性”的顺序推进。
