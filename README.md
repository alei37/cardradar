# 卡带雷达 · CardRadar

Nintendo Switch / Switch 2 实体卡带价格雷达。价格来自拼多多官方「百亿补贴」活动页、商品页与普通店铺商品页，以及任天堂 eShop 官方价格；优先展示标注并核实的百亿补贴价，普通店铺价与电子版价格单独标注。**不估算、不补零、不伪造报价**；不提供支付、下单、代购或自动兑换积分。

线上：<https://card.hebeijiantan.com>（阿里云 ECS；A 记录指向该主机后由 certbot 签发证书）

当前是 M0/M1 的公开网页 MVP：262 款卡带（含 18 款 Switch 2 独占）、3D 卡带盒与 NS Vault 卡带模型、评分/简介/截图/官方宣传片、历史价格、在售报价和电子版价格。物理卡带价格由每日 4 次定时采集与普通店铺补采持续补充；电子版接入了美服、港服、日服、英服 eShop 官方价格，并保留每日历史与汇率估算。

![首页](docs/screenshots/home.webp)
![卡带库](docs/screenshots/catalog.webp)
![详情与价格](docs/screenshots/detail.webp)

## 现在能做什么

- **首页**：3D 卡带盒舞台（点击打开卡带盒、再点卡带查看）、拖拽旋转/双击回正、今日好价、新出卡带推荐、高分卡带与卡带库预览。
- **卡带库**：搜索、平台/厂商（任天堂第一方 / 第三方）/热度（热门 / 普通 / 小众）/评分/价格/类型筛选、排序，筛选条件同步到 URL。
- **游戏详情**：动态主色、3D 舞台、百亿补贴/普通店铺在售报价、Switch 1 / Switch 2 变体价格、四区电子版价格（最低价区与港服首页摘要 + 历史曲线）、实体价格走势（百亿补贴/全部报价切换）、社区历史好价（小黑盒）、游戏档案、截图灯箱、官方宣传片直链、相关推荐。
- **价格说明**：页面标价 / 到手参考价口径、数据来源、更新节奏与不做什么，全部写清楚。
- **5Mbps 友好**：没有站内视频，图片全部 WebP，Vite 哈希静态资源长缓存，three / 路由分包，列表接口 gzip + ETag + compact 瘦身。
- **移动端**：已有体检和优化计划，见 [docs/mobile-plan.md](docs/mobile-plan.md)。

## 本地运行

要求 Node >= 22.12、pnpm 12。

```bash
pnpm install
pnpm build                 # shared → catalog → server → web
pnpm seed                  # 将 data/catalog.json 写入 SQLite（保留已有价格）
pnpm dev:server            # http://127.0.0.1:8787
```

开发前端时另开一个终端：

```bash
pnpm dev:web               # http://127.0.0.1:5173，/api 与 /media 代理到 8787
```

生产模式直接用后端托管已构建的网页：

```bash
pnpm build && pnpm start
```

## M2：多端领券（设计阶段）

`packages/pdd-core` 冻结了跨端领券契约（会话状态机、券与商品匹配、叠券预估、脱敏上报），
架构与红线见 [docs/architecture/multi-platform-coupon-design.md](docs/architecture/multi-platform-coupon-design.md)。
契约与文档的一致性由 `node tools/check-doc-contracts.mjs` 在 CI 中校验。

## 目录扩容

目录不再依赖手写 seed。`pnpm catalog:expand` 以 TitleDB 为候选底座、Nlib 补元数据、Metacritic 取盒绘与评分，
增量合并进 `data/catalog.json`，人工写的中文简介 / 宣传片 / `featured` 永不被覆盖：

```bash
pnpm catalog:expand -- --dry-run --limit=10   # 预览
pnpm catalog:expand -- --limit=20             # 真正追加
pnpm catalog:expand -- --title-ids=0100ABCD00123000
```

完整参数、断点续跑、未匹配候选池审核流程与 Switch 2 钥匙卡标记方式见
[docs/catalog-expansion.md](docs/catalog-expansion.md)。

## 目录

```
apps/server        Hono + node:sqlite API、静态资源、价格入库
apps/web           React 19 + Vite + 纯 CSS 前端
packages/shared    类型、价格计算与展示工具
packages/catalog   Nlib / Metacritic 抓取、媒体转 WebP、生成 catalog.json
tools/             真实价格采集、预告片查找、自定义封面等脚本
data/catalog.json  262 款游戏的静态元数据
data/media/        封面、横幅、图标、截图（WebP）
data/cardradar.db  SQLite，记录报价与历史
docs/              截图与说明
Dockerfile / docker-compose.yml / Caddyfile
```

## 数据与 API

- `GET /api/games`：支持 `q / sort / platform / genre`、`party`（`first_party`/`third_party`）、`popularity`（`hot`/`normal`/`niche`）以及 `region`、`cardType`、`excludeKeyCard=1`、`minScore / maxScore`、`minPrice / maxPrice` 查询；`compact=1` 时去除长描述/截图/宣传片字段，响应 `filters` 里会返回可用的 `regions`、`cardTypes`、`parties` 与 `popularities`。
- `GET /api/games/:slug`：支持 `region / edition / cardType / excludeKeyCard=1`，返回游戏、价格摘要、百亿补贴历史（`history`）、全部实体报价历史（`historyAll`）、**社区历史好价（`communityHistory`）**、电子版摘要（`eshopSummary`，含最低价区与港服）与历史（`eshopHistory`）、**变体列表（`variants`）**、在售报价、统计。变体之间价格完全隔离：低价钥匙卡或日版不会污染港版完整实体卡的走势。
- `GET /api/stats`：收录数、已有报价数、快照数、最近更新时间，以及电子版覆盖游戏数/报价数与最近同步时间。
- `POST /api/ingest/observations`：采集器推送报价，可带 `region / edition / cardType`（缺省时按标题自动解析）。存在 `INGEST_TOKEN` 时要求 `Authorization: Bearer <token>`；`NODE_ENV=production` 且未配置 token 时直接关闭写入。
- `/media/*`：WebP 媒体；带 30 天 `immutable` 缓存。
- `/assets/*`：Vite 哈希资源；带一年 immutable 缓存。

价格口径：

- `listPrice` 是页面展示的页面标价（优惠前）。
- `finalPrice` 是到手参考价：百亿补贴价通常为页面标价叠加页面可领取的最高优惠后的参考值，不保证人人可得；普通店铺价单独标为 `subsidyVerified=false`；实际下单金额以下单结算页为准。
- 优先展示 `verifiedSubsidy=true` 的百亿补贴核实价，没有时展示并标注普通店铺价；`lowestFinal` 只统计百亿补贴已核实历史，从收录当天起算，不宣称“全网最低”。

## 社区历史好价（小黑盒）

`data/community-price-history.json` 收了小黑盒用户 @笼中雀sama 的《Switch 好价卡带》日更帖里可对齐到目录的 6,539 条历史断点（2026-03-14 ~ 2026-12-24，124 款游戏）。数据经公开镜像 [pnshap/haojia](https://github.com/pnshap/haojia) 转录，与官方百亿补贴核实报价**分开存储**并在详情页单独画图；价格多为帖子标注的到手价 / 福袋价 / 积分价，不是成交价。

调研报告与来源校验见 [data/research/xiaoheihe-switch-deals.md](data/research/xiaoheihe-switch-deals.md)；详情页接口返回 `communityHistory`，页面展示「社区历史好价」散点图与最近记录。

## 价格采集

### 物理卡带：百亿补贴活动页、普通店铺搜索与补采

拼多多搜索页在当前登录态下会跳转到官方「安全验证」页，需要人工完成滑块；本项目**不绕过验证**。因此 `tools/collect-brand-feed.mjs` 改为读取公开的百亿补贴活动页 `brand_activity_subsidy.html`，滚动加载商品卡片，按目录匹配合格的 Switch 卡带，读取页面展示价，用真实鼠标点击卡片取得 `goods_id`，再入库。

它复用了本机已有拼多多助手（`dsh-pdd-web-assistant`）的登录 Chrome profile。若路径不同：

```bash
export PDD_ASSISTANT_PATH=/path/to/dsh-pdd-web-assistant
# 只把数据写本地 JSON，不推送
node tools/collect-brand-feed.mjs --game=super-mario-odyssey --dry-run
# 推送到本地/线上 API
CARD_INGEST_URL=http://127.0.0.1:8787/api/ingest/observations \
INGEST_TOKEN=你的token node tools/collect-brand-feed.mjs
```

注意事项：

- 活动页每次加载的商品集合会变化，不能保证一次跑完所有游戏；脚本遇到找不到的卡片会跳过并继续。
- 活动页价格不是商品详情页结算价；详情页目前对未登录/安全验证状态会隐藏价格。两边都明确标注“百亿补贴”才入库，展示时保留来源与提示。
- 采集器只把报价 JSON 推到云端，不保存或上传拼多多账号 Cookie。
- 当前登录 profile 与用户已有的拼多多助手定时任务共享；避免并发打开同一个 profile。

补充采集：

- **主力：`tools/collect-subsidy-feed.mjs`**（`cardradar-subsidy-feed.timer`，每 20 分钟）。直接读百亿补贴活动页的卡片文本拿券后价与优惠前价，**全程零点击**：旧的 `collect-brand-feed.mjs` 为了拿 goods_id 要逐件点进商品页（约 5 秒/件），现在改为用「游戏 + 形态 + 区服」生成稳定指纹（`feed-xxxx`）入库，同一版本反复出现只会原地更新价格。多标签页并发刷新（默认 2 × 4 轮，约 23 秒）把这条链路跑满，实测稳定输出 4~6 条/轮且不受搜索限流影响。
- `tools/collect-pdd-search.mjs` 通过普通店铺搜索结果补缺，过滤数字版、铁盒/空壳、周边、双版本错配等；按状态文件轮换，每天 09:10 / 12:10 / 15:10 / 18:10 由 `cardradar-pdd-price.timer` 自动执行（每次最多 20 款）。
- **安全验证处理**：拼多多会用 `psnl_verification.html` 拦截搜索。采集器识别到验证页会立即停止本批，并通过 `systemd-run` 拉起 `tools/pdd-verify-window.mjs`：在主显示器弹桌面通知、打开可见的 Chrome 窗口停在验证页，人工点一次即恢复；验证通过后自动通知并关窗。全程不自动破解验证；限流（“系统繁忙”）不会触发这个窗口。
- 同一个定时服务在采集后会运行 `tools/sync-eshop-prices.mjs`，同步任天堂官方 eShop 美服、港服、日服与英服价格：`data/eshop-nsuids.json` 由 `tools/build-eshop-nsuids.mjs` 从缓存 TitleDB 生成；汇率来自 `open.er-api.com` 的 CNY 表，按采集时汇率换算人民币仅用于跨区比较。服务端写入 `eshop_prices` 最新价与 `eshop_price_history` 按天历史。
- `tools/monitor-new-games.mjs` 每日 07:40 检查拼多多百亿补贴新上架商品与 TitleDB 近期/预售条目，写入 `data/new-game-candidates.json`；人工确认后用 `tools/add-new-games.mjs` 加入目录。新游戏不会在未经审核时自动上线。

### 预览 / 其他脚本

- `packages/catalog/src/fetch-catalog.ts`（通过 `pnpm catalog:fetch`）：Nlib 元数据 + Metacritic 评分、简介、截图。官方宣传片由 `tools/resolve-bilibili-trailers.mjs` 解析为 B 站视频直链并写入 `data/trailers.json` 与 `trailerUrl`；未匹配的条目保留 B 站搜索链接，可手工补 `bvid`。
- `tools/make-custom-covers.mjs`：针对 Metacritic 封面来自 PS4/PC 的条目（女神异闻录5 皇家版、哈迪斯、星露谷物语），用官方 eShop 图标生成统一的 Switch 风格封面。
- 已知限制：Metacritic 只在部分条目上给出 Switch 专属封面；自定义封面会保留 `CARD RADAR` 标记，避免误认作官方盒绘。

## 部署

线上地址：<https://card.hebeijiantan.com>（阿里云 ECS · 2C2G · nginx 反代 + systemd 托管，5Mbps 带宽）。

生产环境的实际形态：

```
nginx (443) → 127.0.0.1:8790 → node apps/server/dist/index.js
                                  ├── /api/*   Hono + node:sqlite
                                  ├── /media/* data/media（WebP，30 天缓存）
                                  └── /*       apps/web/dist + SPA 回退
```

部署步骤（服务器侧，不需要在服务器上装 pnpm）：

```bash
# 1. 本地构建（shared → catalog → server → web）
pnpm build

# 2. 打一个自包含的运行包：dist + 生产依赖 + data + .env
#    目录结构与仓库一致，ROOT 由 apps/server/dist 反推
tar -czf cardradar-deploy.tgz -C cardradar-deploy .

# 3. 上传并解包到 /srv/cardradar
scp cardradar-deploy.tgz root@<server>:/tmp/
ssh root@<server> 'tar -xzf /tmp/cardradar-deploy.tgz -C /srv/cardradar && chown -R cardradar:cardradar /srv/cardradar'

# 4. 重启服务
ssh root@<server> 'systemctl restart cardradar && curl -s localhost:8790/api/health'
```

> ⚠️ 不要直接拷贝运行中的 `cardradar.db`：SQLite 默认 WAL 模式，未 checkpoint 时最近的报价还在 `-wal` 里，只拷 `.db` 会丢数据。生产库要么由采集器重新 ingest，要么先在本地执行 `PRAGMA wal_checkpoint(TRUNCATE)` 再打包。

`/srv/cardradar/.env`：

```env
NODE_ENV=production
PORT=8790
CARD_RADAR_HOST=127.0.0.1
INGEST_TOKEN=一个很长的随机串
```

systemd 单元（`/etc/systemd/system/cardradar.service`）：

```ini
[Unit]
Description=CardRadar Switch cartridge price radar
After=network-online.target

[Service]
Type=simple
User=cardradar
WorkingDirectory=/srv/cardradar
ExecStart=/opt/node/bin/node apps/server/dist/index.js
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

nginx（`/etc/nginx/conf.d/cardradar.conf`）反代到 `127.0.0.1:8790`，HTTPS 证书由 certbot 签发并自动续期。

带宽策略：网页不托管视频，宣传片只外链；图片全部 WebP；构建产物哈希化并长缓存。

仓库同时带有 `Dockerfile` / `docker-compose.yml` / `Caddyfile`，可用 `docker compose up -d --build` 一键起（Caddy 自动申请证书），适合没有现成 nginx 的机器。

## 已知限制与下一步

- 物理报价仍在持续补录：活动页可见商品会变化，普通店铺搜索也受拼多多限流影响；短时间连续失败时请等冷却后再采集，不要反复打开登录页。
- 实体历史按版本/卡带形态分别统计；普通店铺与百亿补贴在 `historyAll` 中合并取每日最低，页面默认仍以百亿补贴核实口径展示。
- 目录已加入 18 款 Switch 2 独占及 21 款带「Switch 2 版」卡带形态的游戏；PDD 销量长尾仍在持续补录。
- 搜索页需要人工通过官方安全验证；目前没有实现自动完成验证。
- 3D 舞台已支持拖拽、键盘、双击回正，并使用 NS Vault（MIT）的 glTF 卡带模型；移动端与 5Mbps 仍可继续优化。
- 下一步：扩大普通店铺与电子版区服覆盖、处理 code review 的高优先级问题，并继续审核新游戏候选。

## 数据来源与声明

- 游戏元数据：Nintendo eShop via [Nlib](https://api.nlib.cc/)（Switch 1）、Nintendo eShop Europe（Switch 2）；数字版价格：Nintendo eShop 官方价格接口（US / HK / JP / GB）；评分与英文简介：[Metacritic](https://www.metacritic.com/)；中文简介为人工摘要。
- 3D 卡带模型：[GuLu-Mi/NSVault](https://github.com/GuLu-Mi/NSVault)（MIT），模型位于 `apps/web/public/models/`，许可证与改动说明同目录保存；感谢 NS Vault 的建模与查看器工作。
- 卡带封面：GameTDB 主封面；少量 Switch 2 封面来自公开扫描，缺失时用官方 eShop 图标生成带 CARD RADAR 标记的备用封面。
- 社区历史好价：小黑盒用户 @笼中雀sama 的《Switch 好价卡带》系列帖，经公开镜像 [pnshap/haojia](https://github.com/pnshap/haojia) 整理；与官方核实报价分开存储与展示。
- 官方宣传片：哔哩哔哩视频直链（无法确认时降级为搜索页）；站内仅外链，不搬运视频。
- 拼多多价格来自公开的百亿补贴活动页/商品页与普通店铺商品页，仅作信息展示；不提供购买或支付能力，不保证价格持续有效。
- 本项目与任天堂、Metacritic、拼多多无关联。代码以 MIT 许可证开源；游戏名、商标与图片归各自权利人所有。
- **侵权联系**：若你认为本站内容侵犯了你的权利，请邮件至 <alei37@qq.com> 说明页面与权利依据，会尽快核实处理。
- 觉得这个项目有用的话，欢迎到 [GitHub 仓库](https://github.com/alei37/cardradar) 点个 star。
