# 目录扩容（catalog expansion）

`data/catalog.json` 最初由 28 款手工游戏起步，现已扩到 262 款（含 18 款 Switch 2 独占）。`pnpm catalog:expand` 用公开数据源把目录
增量扩到几百款，同时**绝不覆盖任何人工修正过的字段**。

## 数据从哪来

| 用途 | 来源 | 说明 |
| --- | --- | --- |
| 候选底座 | [TitleDB](https://github.com/blawar/titledb) `US.en.json` | 开源 eShop 索引（约 90 MB / 3.7 万条），只取基础游戏（id 以 `000` 结尾、非 Demo、非 DLC） |
| 元数据 | [Nlib](https://api.nlib.cc/) `GET /nx/{titleId}` | 发售日、发行商、开发商、类型、横幅、图标、截图、简介 |
| 盒绘 / 评分 | Metacritic finder + detail API | 先用标题搜到 slug，再取 2:3 盒绘与媒体评分 |
| 中文名 | TitleDB `HK.zh.json` → Nlib `?lang=zh` → `data/catalog-zh.json` | 港服索引优先（官方繁体中文），Nlib 中文接口兜底；人工映射优先级最高，可把繁体改成简体 |

Switch 2 独占条目由 `tools/add-switch2-catalog.mjs` 写入：元数据取自 Nintendo of Europe eShop 搜索接口，盒绘/评分取自 Metacritic。
TitleDB 本身不提供盒绘（`frontBoxArt` 全为空），所以盒绘以 Metacritic 为主；拿不到盒绘的条目会被跳过并记进
`data/catalog-expand-failures.json`，而不是塞一个方形图标当封面。

### 中文名从哪来

1. `data/catalog-zh.json`（人工映射，最高优先级，适合把港服繁体改成简体或修正译名）；
2. TitleDB 港服中文索引 `HK.zh.json`（约 50 MB，22k 条，其中约 1.2 万条有中文标题）；
   索引里混着 `Super Mario Maker 2（超級瑪利歐創作家 2）`、`《瑪利歐 + 瘋狂兔子 王國之戰》- 英中版`
   这类店铺式命名，脚本会去掉地区/语言后缀并只保留中文部分；
3. Nlib `GET /nx/{titleId}?lang=zh` 返回的中文名；
4. 都拿不到时回退英文原名。

**注意**：港服索引给的是官方繁体（`超級瑪利歐RPG`），脚本会用 `opencc-js` 自动转成简体并把「玛利欧」「赛车」等常见差异统一为「马力欧」「卡丁车」；人工修正仍写 `data/catalog-zh.json`。英文原名始终保留在 `aliases` 里，站内搜索中英文都能命中。

## 运行方式

```bash
# 预览：只拉元数据、算合并结果，不写任何文件
pnpm catalog:expand -- --dry-run --limit=10

# 真正扩容 20 款
pnpm catalog:expand -- --limit=20

# 只扩 Switch 2（依赖 data/catalog-candidates.json 或 --title-ids）
pnpm catalog:expand -- --platform=switch2 --title-ids=0100ABCD00123000,0100FFFF00123000

# 媒体写到别处（例如服务器上的挂载盘），不提交进 Git
pnpm catalog:expand -- --limit=50 --media-dir=/srv/cardradar/data/media

# 忽略缓存重新抓取
pnpm catalog:expand -- --limit=20 --refresh
```

参数一览：

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `--limit=<N>` | `20` | 本轮最多处理多少个**尚未入库**的候选 |
| `--dry-run` | 关 | 只打印计划，不写 catalog / 图片 / 状态文件 |
| `--platform=switch\|switch2\|all` | `switch` | `switch2` 只挑名字含 Switch 2 的条目（通常配合 `--title-ids`） |
| `--media-dir=<path>` | `data/media` | 图片输出目录；写进 catalog 的仍是 `/media/<file>` |
| `--sort=popular\|release\|name` | `popular` | 排序策略，见下 |
| `--concurrency=<N>` | `3` | 抓取并发（上限 6），避免触发 Nlib / Metacritic 限速 |
| `--title-ids=a,b` | 空 | 直接指定 title id，跳过 TitleDB |
| `--refresh` | 关 | 忽略元数据缓存与断点，重新抓取 |

### 热度排序

`--sort=popular` 先看 `packages/catalog/src/popular.ts` 里的人工清单（约 200 款知名作品，按顺序），
没有命中时退回启发式：任天堂第一方 + 系列关键词 + 发售年份。想让自己关心的游戏优先进来，直接往那个数组里加一行即可。

### 断点续跑

- 每款处理完写 `data/.cache/expand-state.json`（`added` / `failed` + 原因），下次运行自动跳过已成功的条目。
- 元数据缓存：`data/.cache/expand/<titleId>.json`（Nlib + Metacritic 结果，避免重复请求）。
- TitleDB 索引缓存：`data/.cache/titledb/US.en.json`，7 天自动刷新一次。

## 合并规则（保护人工数据）

1. 已存在的 `titleId` 永远优先：只补空缺字段（`cardType`、`releaseDate`、`publisher`、`genres`、`media`、`metacritic`）。
2. `titleZh`、`descriptionZh`、`trailerUrl`、`featured` 与已有 `media` **不会被覆盖**。
3. 新条目追加在已有条目之后，按发售日倒序。
4. slug 冲突时追加 title id 尾号，保证 URL 唯一。
5. 新条目默认 `cardType`：`switch` → `ns1`，`switch2` → `ns2_full`。

## 未匹配候选池审核

采集器（`tools/collect-brand-feed.mjs`）会把「看起来是 Switch / Switch 2 卡带、但目录里没有」的商品写进
`data/unmatched-candidates.json`，按标题去重并累计出现次数与价格区间：

```json
[
  {
    "title": "任天堂 Switch 游戏 咚奇刚 蕉力全开 港版",
    "normalizedTitle": "任天堂switch游戏咚奇刚蕉力全开港版",
    "count": 4,
    "firstSeenAt": "2026-12-24T04:10:00.000Z",
    "lastSeenAt": "2026-12-24T06:40:00.000Z",
    "region": "港版",
    "cardType": "ns1",
    "priceMin": 268,
    "priceMax": 288
  }
]
```

审核流程：

1. 按 `count` 倒序看，优先处理反复出现的商品。
2. 用标题去 eShop / 商店页确认对应的 title id。
3. 在 `data/catalog-zh.json` 里加中文名，然后二选一：
   - `pnpm catalog:expand -- --title-ids=<id>` 拉元数据入库；
   - 手工往 `data/catalog.json` 追加条目（适合有特殊简介 / 宣传片的重点作品）。
4. 处理完可以把对应项从 `unmatched-candidates.json` 删掉，或整份重建。

## 人工修正与分级字段

- `data/catalog-overrides.json`：按 title id 写 `titleZh` / `titleOriginal` / `slug` / `cardTypes` / `aliases` 等人工修正，运行
  `node tools/apply-catalog-overrides.mjs` 可重复应用，不会覆盖其他字段。
- `party`（`first_party` / `third_party`）按发行商/开发商自动标注（含 Nintendo 即第一方）；
  `popularity`（`hot` / `normal` / `niche`）按 `packages/catalog/src/popular.ts` 的人工热度榜前 80 / 220 名分段（前缀匹配按基准排名计），
  未上榜的任天堂游戏按热门、其他厂商按普通/小众兜底。卡带库和 API 都支持按这两项筛选。
- 目录条目默认只写平台对应的单一 `cardTypes`；已确认存在 Switch 2 Edition 的游戏由 overrides 追加 `ns2_full`，钥匙卡追加 `key_card`。

## 手动标记卡带形态（含已知的 Switch 2 钥匙卡）

`Game` 的 `cardType` 是默认展示形态，`cardTypes` 是「这款游戏实际存在哪些形态」的列表：
详情页的 3D 卡带形态切换器只展示 `cardTypes` 里的选项，没有的形态不会出现。

- 只有 Switch 1 黑卡的《王国之泪》：`"cardType": "ns1", "cardTypes": ["ns1"]`。
- 同时有 Switch 1 黑卡和 Switch 2 红卡：`"cardTypes": ["ns1", "ns2_full"]`。
- 某个形态从未被观测到，但确实存在（例如官方公布的 Switch 2 Edition）：也只能**手动**加进 `cardTypes`，新条目默认按平台只写一种形态。

`Game-Key Card`（实体盒里只有下载码）在 eShop 上没有独立 SKU，只能在数据里标：

- 单款游戏：编辑 `data/catalog.json`，把该条目的 `cardType` 改成 `key_card`（或 `ns2_full` / `ns2_hybrid`），并把 `key_card` 加入 `cardTypes`。
- 批量：在 `data/catalog-zh.json` 同级放一份 `data/catalog-candidates.json`：

  ```json
  {
    "candidates": [
      { "titleId": "0100ABCD00123000", "name": "Street Fighter 6", "genres": ["Fighting"] }
    ]
  }
  ```

  再执行 `pnpm catalog:expand -- --platform=switch2 --title-ids=...`，入库后按需改 `cardType`。

采集侧的自动识别顺序（`packages/shared/src/variant.ts`）：`钥匙卡 / Game-Key Card / LP-` → `key_card`；
`双版本 / 双兼容 / Switch 2 Edition / LN-` → `ns2_hybrid`；`Switch 2 / NS2 / LB-` → `ns2_full`；其余按平台默认。

## 注意

- TitleDB 与 Metacritic 都是第三方公开接口，请控制 `--concurrency` 与 `--limit`，不要高频全量抓取。
- 图片默认写进 `data/media/`。本次批量扩容把新图写到仓库外目录（如 `/home/ljl/dsh/forfun/cardradar-media`）并单独同步到服务器，避免数百张图进入 Git；**大批量扩容（几十款以上）必须指定 `--media-dir`**，
  把 WebP 输出到仓库外的挂载盘 / 对象存储同步目录（例如 `--media-dir=/mnt/media/cardradar`），
  再同步到服务器或 OSS；页面仍按 `/media/<file>` 访问，只要目录内容一致即可。
  一款游戏约 6 张图、300–500 KB，50 款就是 20 MB 级别，直接进 Git 会让仓库迅速膨胀。
- 新条目只有英文名时，页面会直接显示英文；确认中文名后写进 `data/catalog-zh.json` 并重跑 merge（或在 catalog 里手改）。
- 部分老游戏在 Metacritic 上是合集页 / 分平台页，可能会缺盒绘，这类条目会被跳过并进入 failures 文件，等待人工补图。
