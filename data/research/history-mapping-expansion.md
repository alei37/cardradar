# Switch 历史好价映射扩展报告

- 生成时间：2026-12-24（Asia/Shanghai）
- 目标：用现有 `/tmp/work/entries_all2.json` 与 `/tmp/work/haojia-data.json` 的解析结果，把 Switch 卡带历史报价映射到最新 `data/catalog.json`（262 款），并合并进历史数据。
- 产物：`data/community-price-history.json`、`data/research/historical-price-points.json`（两者内容相同，均为 6,539 条）、本报告。
- 约束：未修改 `data/catalog.json`，未新增游戏、未改代码；未抓取任何新来源，未登录账号、未绕过验证码。
- 说明：这是 2026-12-24 第一轮调研（`data/research/xiaoheihe-switch-deals.md`、1,788 条/27 款）的覆盖扩展报告；当前总数以本报告和两个 JSON 为准。

## 0. 结果速览

| 指标 | 结果 |
|---|---:|
| 目录游戏数（最新 catalog.json） | **262** |
| 合并后记录总数 | **6,539** |
| 覆盖游戏款数 | **124 / 262（47.3%）** |
| 原有记录保留 | **1,788 条（27 款），全部保留** |
| 新增记录 | **4,751 条** |
| 新增款数 | **97 款**（另补入既有款 `fire-emblem-engage` 49 条） |
| 新增游戏带来的记录 | 4,702 条（97 款）；既有款补充 49 条 |
| 未映射报价比例（entries_all2） | **3,122 / 9,661 = 32.32%** |
| 未映射原始标题数 | 169 / 404（41.83%） |
| 已映射原始标题数 | 235 / 404 |
| 日期范围 | 2026-03-14 ～ 2026-12-24（256 个日期） |
| 自动去重结果 | 按 (来源, 日期, 标题, 地区, 形态, 版本, 价格, rawLine) 无重复（6,539 unique） |
| 人工推断标记 | 247 条（new records）在 `note` 中带「人工推断映射，建议复核」 |

## 1. 数据源与版本口径

- **目录**：读取最终 `data/catalog.json`，共 **262 款**。相比此前的 255 款快照：
  - 新增 7 个 slug：`animal-well`（动物井）、`apollo-justice-ace-attorney-trilogy`（逆转裁判456 王泥喜精选集）、`dynasty-warriors-origins`（真三国无双 起源）、`hyrule-warriors-age-of-imprisonment`（塞尔达无双 封印战纪）、`mario-tennis-fever`（马力欧网球 狂热）、`ringfit-adventure`（健身环大冒险）、`story-of-seasons-grand-bazaar`（牧场物语 风之繁华市集）。这 7 款在本轮都有数据。
  - 6 个既有 slug 的 `titleZh` 改为中文：`balatro`→小丑牌、`dave-the-diver`→潜水员戴夫、`hyrule-warriors-age-of-calamity`→塞尔达无双 灾厄启示录、`it-takes-two`→双人成行、`octopath-traveler-0`→歧路旅人0、`terraria`→泰拉瑞亚。写入 JSON 的标题均采用最新 `titleZh`；旧 1,788 条涉及的 27 款未受这些改名影响。
- **报价池**：使用 `/tmp/work/entries_all2.json`（9,661 条、404 个原始标题）。这是同一解析脚本在 20:51 生成的修正版。
  - 指定的 `/tmp/work/entries_all.json` 是 20:44 的中间版（9,521 条、444 个解析标题）。比对显示：旧版独有的 42 个标题都是带前缀/编号或整段拼接的解析噪声（如 `▪宝可梦朱紫`、`-2.火纹万紫千红`、整段帖子开头）；旧版有 12 条 raw 行是重复/噪声，修正版多出 152 条有效行，净增 140 条。
  - 旧版独有的两个“正常”标题只有 `超级机器人大战y`、`艾尔登法环`，均不在 262 款目录中。**没有仅存在于旧版、且能映射到目录的有效报价**。因此用修正版不会丢失可映射数据。
  - 如严格按旧版 9,521 条口径：映射 **6,431** 条，未匹配 **3,090** 条（**32.45%**）。本报告的合并 JSON 采用修正版口径（6,539 条、32.32%）。
- **历史合并基线**：`data/community-price-history.json` 原有 1,788 条、27 款。本轮 1,788 条全部保留；旧键与新生成候选 1,788/1,788 完全重合，没有删除或改写任何原有记录。合并后按原排序键（日期→slug→地区→形态→版本→价格→分区→rawLine）重新排序。
- **不改数据源**：本轮没有抓取新来源；价格仍是帖子文字标注，不是交易价。

## 2. 映射规则

### 2.1 归一化与精确匹配

- 归一化：OpenCC 繁转简、NFKC、转小写、`马力欧/玛利欧/瑪利歐→马里奥`，去掉空格、标点和分隔符，保留中文/字母/数字。
- 每个目录游戏生成 `titleZh`、`titleOriginal`、`aliases` 三组键；只接受**归一化后唯一**的精确命中，若一键对应多个 slug 则不自动映射（本轮没有出现歧义精确命中）。
- 精确命中：**59 个原始标题、2,579 条**。例如 `马里奥赛车世界→mario-kart-world`、`火焰纹章万紫千红→fire-emblem-fortunes-weave`（catalog alias）、`潜水员戴夫`、`动物井`、`逆转裁判456→apollo-justice-ace-attorney-trilogy` 等。
- 精确命中不覆盖的标题，全部走手工 alias；**没有使用 substring 或模糊相似度自动接受映射**，模糊分数只用于人工候选排序。

### 2.2 手工别名与人工修正

- 手工别名：**176 个原始标题、3,960 条**。主要类型：
  - 简称/俗名：`野炊/王泪/马车8/空前盛会/异度之刃/八方旅人` 等。
  - 平台/行文变体：`ns运动→任天堂运动`、`马里奥/马力欧`、`鬼屋3→路易吉洋馆3`、`创世小玩家2→勇者斗恶龙 建造者2` 等。
  - 缺字/错字：`塞尔达传说时之笛重置`、`太鼓达人咚咚雷音祭`、`塞尔达无双封印战记`（纪/记）、`百日战纪`（记/纪）等。
  - 新目录/最新标题：`马力欧网球狂热→mario-tennis-fever`、`逆转裁判456→apollo-justice-...`、`真三国无双起源→dynasty-warriors-origins`、`塞尔达无双封印战纪→hyrule-warriors-age-of-imprisonment`、`健身环大冒险`、`动物井` 等。
- **为防错配而故意不映射**（即使模糊分数较高）：
  - `超级机器人大战y`（40 条）不映射到 `超级机器人大战30`（模糊分 0.82）。
  - `宝可梦朱紫`（106 条）和 `宝可梦朱/紫`（24 条）是合并报价，目录按朱/紫拆分，不拆、不猜。
  - `马里奥银河1+2`（87 条）、`八方旅人1+2`（62 条）、`最终幻想1-6`（52 条）是合集；目录只有单作，不映射到任一单作。
  - `赛博朋克2077`（44 条）不映射到 `赛博朋克2077 终极版`；后者已有自己的 46+2 条。
  - `马力欧网球`（3 条）不映射（Aces 与 Fever 都在目录中）；`牧场物语`（21 条）不映射（A Wonderful Life 与 Grand Bazaar 都在目录中）；`咚奇刚`（2 条）、`瓦里奥制造`（5 条）、`怪物猎人物语`（4 条）同理。
  - `任天堂运动度假圣地`（15 条）不映射到 `任天堂运动`；`宝可梦za2代`（2 条）暂不映射（标题含“2代”，卡片形态需确认）。
  - `宝可梦朱/紫` 系列未拆成两个独立价格点；`星之卡比wii` 映射到 `Kirby’s Return to Dream Land Deluxe` 属于别名推断（见下）。

### 2.3 需要人工复核的映射（247 条）

以下映射已写入 JSON，但 `note` 追加了「人工推断映射，建议复核」。如果只要高确定数据，可按 `note` 中的该字符串筛出：

| 原始标题（条数） | 映射到 | 复核点 |
|---|---|---|
| 火焰纹章契约 18；火焰纹章圣火降魔录 18；火焰纹章圣火降魔 11；火焰纹章e 2（合计 49） | 火焰纹章 Engage | 均为 Engage 的别名/简称推断；其中「圣火降魔」仅 90–97 元，明显低于其它 Engage 行，优先核对 |
| 宝森 7；宝森dlc同捆 4；宝森+dlc 3；宝森本体 2；宝p 3；宝p dlc同捆 2（合计 21） | 宝可梦 Pokopia | 按价格序列、DLC 同捆跟随与缩写推断；与显式 `宝可梦Pokopia` 分开买过的记录同时存在 |
| 疯狂兔子希望之星 30；马里奥疯狂兔子希望之星 2（合计 32） | MARIO + RABBIDS SPARKS OF HOPE | 中文译名不是 catalog 的正式中文名；确认是否为同一作 |
| 星之卡比wii 28 | 星之卡比 Wii 豪华版 | Switch 无原版非豪华版；但“豪华版”在 parser 中会被标为含DLC完整版 |
| 马里奥rpg 27 | 超级马力欧RPG | 与「马里奥rpg兄弟齐航」同日并存，推断为 2023 的 Super Mario RPG 重制 |
| 我的世界基岩版 24 | Minecraft | 基岩版与 Switch 上的 Minecraft 是否视为同一 SKU |
| 2020东京奥运会 21 | Mario & Sonic at the Olympic Games Tokyo 2020 | 中文简称对应 |
| 有氧拳击 15 | Fitness Boxing | 目录同时有 Fitness Boxing 3；无数字款按 1 代推断 |
| FC世界大会 9；世界锦标赛 FC世界大会 5（合计 14） | Nintendo World Championships: NES Edition | 中文别名，建议确认 |
| 女神异闻录3 5 | Persona 3 Portable | 目录有 P3P 和 P3 Reload；不带“重制版”的按 P3P 推断 |
| 马里奥银河 4 | 超级马力欧银河 | 目录有 1、2 和 1+2 原始行；不带“1+2”的按 1 代推断 |
| 名侦探皮卡丘 2 | 名侦探皮卡丘 闪电回归 | 目录只有 Returns；原 3DS 原名同名 |
| 火焰纹章无双 2 | Fire Emblem Warriors | 目录另有「火焰纹章无双 风花雪月」；无副标题按原作 |
| 大家一起12 1 | Everybody 1-2-Switch! | 中文简称对应 |
| 真女神转生5 1 | Shin Megami Tensei V | 目录另有 V: Vengeance；无“复仇”按原作 |
| 宝可梦剑221 1 | 宝可梦 剑 | 标题带“221”后缀，可能是价格/序号残留；建议看原行 |

> 其余 176 个手工 alias 属于明显的简称、错字或名称对应（如 `塞尔达旷野之息→旷野之息`、`异度之刃x→异度神剑X 终极版`），未标记为高风险。

## 3. 剩余高频未匹配原始标题 Top 30

未匹配 3,122 条 / 169 个原始标题。前 30 个标题合计覆盖了其中大部分；完整列表可由 `entries_all2.json` 与映射表复现。

| 排名 | 原始标题 | 条数 | 判断 |
|---|---|---:|---|
| 1 | `宝可梦朱紫` | 106 | 合并报价；目录按朱/紫分拆，且另有「宝可梦朱/紫」24 条 |
| 2 | `识质存在` | 102 | 目录未收录 |
| 3 | `喷射战士涂击队` | 94 | 目录未收录（类似 Splatoon Raiders，未在 262 款中） |
| 4 | `动物谜城` | 90 | 目录未收录 |
| 5 | `马里奥银河1+2` | 87 | 合集；目录只有 Galaxy 1 / Galaxy 2 单作，无合集 slug |
| 6 | `刺客信条影` | 86 | 目录未收录 |
| 7 | `最终幻想7重生` | 73 | 目录未收录（只有 FINAL FANTASY VII 原版） |
| 8 | `生灵重塑` | 72 | 目录未收录 |
| 9 | `幻想生活i` | 64 | 目录未收录 |
| 10 | `大人的脑部锻炼` | 64 | 目录未收录（与「灵活脑学校」不是同一款） |
| 11 | `八方旅人1+2` | 62 | 合集；目录有 0 / II 等独立条目，无 1+2 合集 |
| 12 | `乐高地平线大冒险` | 59 | 目录未收录 |
| 13 | `我的世界地下城2` | 58 | 目录未收录（只有 Minecraft Dungeons 1） |
| 14 | `三位一体5` | 55 | 目录未收录 |
| 15 | `奇异人生双重曝光` | 55 | 目录未收录 |
| 16 | `最终幻想1-6` | 52 | 合集；目录只有各代单作 |
| 17 | `卧龙苍天陨落` | 51 | 目录未收录 |
| 18 | `月姬` | 46 | 目录未收录 |
| 19 | `最终幻想7重制版` | 46 | 目录未收录（只有原版 FF7） |
| 20 | `终天教团` | 44 | 目录未收录 |
| 21 | `赛博朋克2077` | 44 | 目录只有 Ultimate Edition；未把普通版映射到终极版 |
| 22 | `剑星` | 43 | 目录未收录 |
| 23 | `真三国无双2猛将传` | 43 | 目录只有「真三国无双 起源」 |
| 24 | `碧蓝幻想无尽黄昏` | 42 | 目录未收录 |
| 25 | `龙之信条2` | 41 | 目录未收录 |
| 26 | `超级机器人大战y` | 40 | 目录只有 30；不把 Y 模糊映射到 30 |
| 27 | `自由战争` | 39 | 目录未收录 |
| 28 | `塞尔达传说织梦岛` | 34 | 目录未收录 |
| 29 | `机甲战魔神话之裔` | 34 | 目录未收录 |
| 30 | `鬼武者` | 34 | 目录未收录 |

**未映射但需要人工拍板的候选：**

- `马力欧网球` 3 条（Aces 还是 Fever）；`牧场物语` 21 条（A Wonderful Life 还是 Grand Bazaar）；`咚奇刚` 2 条（Returns HD 还是 Bananza）；`瓦里奥制造` 5 条（Get It Together 还是 Move It）；`怪物猎人物语` 4 条（1 还是 2）；`任天堂运动度假圣地` 15 条；`宝可梦za2代` 2 条；`街霸6战士版` 1 条。
- `宝可梦朱紫`/`宝可梦朱/紫` 合计 130 条、`马里奥银河1+2` 87 条、`八方旅人1+2` 62 条、`最终幻想1-6` 52 条：这些是合并/合集价，若目录没有合集 slug，不建议拆成单作。
- `赛博朋克2077` 44 条：目录只有 `cyberpunk-2077-ultimate-edition`；是否要新增基础版 slug 请由目录维护者决定。
- `任天堂运动度假圣地` 15 条：价格区间与任天堂运动接近但标题不同，不能确认是同一作。

## 4. 数据质量提醒

- **价格口径**：6,539 条中，3,319 条来自「福袋/福8-80」区、1,801 条来自「积分券/V3」区、1,213 条来自「实时新增/更新」区（仍可能是券后）、106 条来自「消费券/加倍补」区，明确无券的「帖子标注价」只有 100 条。不可当作随时可买的成交价。
- **小数价格被截断**：原解析器把小数价取整；合并数据中有 **36 条** `rawLine` 价格实际为 **73.5**（全部是 `密特罗德 究极4 穿越未知`），JSON 中仍为 73。若用于画史低曲线，这 36 条应优先修正。
- **卡片形态（cardType）主要靠推断**：合并后 `cardTypeSource=inferred_ns1` 共 **5,081 / 6,539（77.7%）**。特别是 Switch 2 游戏原帖行内常不写 `ns2`，以下已映射的新款全部/大量被记成 `ns1`（条目数）：马力欧卡丁车 世界 22、咚奇刚 蕉力全开 85、卡比的驭天飞行者 176、塞尔达无双 封印战纪 44、马力欧网球 狂热 81、宝可梦 Pokopia 36（另 54 条为 `key_card`）。这些不能直接当 Switch 1 实体卡；建议按游戏平台复核。`真三国无双 起源` 123 条中 118 条为 `key_card`、5 条为 `ns1`，`key_card` 本身不区分世代。
- **edition 语义**：原解析器把「豪华版/年度版/终极版/决定版」记为 `含DLC完整版`；例如 `星之卡比wii豪华版` 的 40 条会被标为含 DLC，但「豪华版」是游戏正式名的一部分。入库前建议按目录标题统一口径。
- **折扣码/福袋等条件未逐条验证**；`authorHistoricalLow` 是原帖自述史低（785 条有值），不是独立核验的史低。
- **覆盖仍有缺口**：262 款目录中有 138 款无记录；未映射的 32.32% 报价主要是目录外游戏、合集/双版本价、Switch 2 新作等。未查询/未抓取 2024 年数据；时间窗仍是 2026-03-14～2026-12-24。
- **人工复核标记**：247 条 new records 在 `note` 中含「人工推断映射，建议复核」。

## 5. 文件与校验

- `data/community-price-history.json`：6,539 条；字段集与原有 schema 完全一致，没有新增字段。
- `data/research/historical-price-points.json`：6,539 条，内容与 community 文件一致。
- `data/research/history-mapping-expansion.md`：本报告。
- 校验：原有 1,788 条 key 全部存在；合计 6,539 unique；新记录 4,751；新 slug 97；124 个 slug 均在 262 款目录内且 `title` 与最新 `titleZh` 一致；JSON 可正常解析；`price` 均为整数。
- `data/*` 在仓库 `.gitignore` 中被忽略；这些文件目前只存在于工作区，若要提交入库需维护者加例外。

## 附录 A：新增的 97 款（不含既有 `fire-emblem-engage`）

| 游戏（最新 titleZh） | slug | 新增条数 |
|---|---|---:|
| 潜水员戴夫 | `dave-the-diver` | 237 |
| 卡比的驭天飞行者 | `kirby-air-riders` | 176 |
| 有氧拳击3 | `fitness-boxing-3-your-personal-trainer` | 149 |
| 逆转裁判123成步堂精选集 | `phoenix-wright-ace-attorney-trilogy` | 146 |
| 宝可梦传说 Z-A | `pokemon-legends-z-a` | 130 |
| 节奏天国 奇迹之星 | `rhythm-heaven-groove` | 127 |
| 真三国无双 起源 | `dynasty-warriors-origins` | 123 |
| 密特罗德 究极4 穿越未知 | `metroid-prime-4-beyond` | 117 |
| 异度神剑X 终极版 | `xenoblade-chronicles-x-definitive-edition` | 113 |
| 塞尔达无双 灾厄启示录 | `hyrule-warriors-age-of-calamity` | 111 |
| 耀西与不可思议的图鉴 | `yoshi-and-the-mysterious-book` | 106 |
| 耀西的手工世界 | `yoshis-crafted-world` | 92 |
| 宝可梦 Pokopia | `pokemon-pokopia` | 90 |
| 轨道双子星 | `orbitals` | 90 |
| 健身环大冒险 | `ringfit-adventure` | 87 |
| 逆转裁判456 王泥喜精选集 | `apollo-justice-ace-attorney-trilogy` | 87 |
| 精灵宝可梦 Let's Go！皮卡丘 | `pokemon-lets-go-pikachu` | 86 |
| 咚奇刚 蕉力全开 | `donkey-kong-bananza` | 85 |
| 双点博物馆 探索者版 | `two-point-museum` | 82 |
| 歧路旅人0 | `octopath-traveler-0` | 82 |
| 马力欧网球 狂热 | `mario-tennis-fever` | 81 |
| 牧场物语 风之繁华市集 | `story-of-seasons-grand-bazaar` | 79 |
| 星际火狐 | `star-fox` | 77 |
| 马力欧＆路易吉RPG 兄弟齐航！ | `mario-luigi-brothership` | 72 |
| 动物井 | `animal-well` | 69 |
| 星之卡比 Wii 豪华版 | `kirbys-return-to-dream-land-deluxe` | 68 |
| Little Nightmares III | `little-nightmares-iii` | 67 |
| 怪物猎人物语3 命运双龙 | `monster-hunter-stories-3-twisted-reflection` | 63 |
| 双人成行 | `it-takes-two` | 62 |
| 逆转检察官1&2 御剑精选集 | `ace-attorney-investigations-collection` | 57 |
| 碧姬公主 表演时刻！ | `princess-peach-showtime` | 56 |
| 空之轨迹 the 2nd | `trails-in-the-sky-the-2nd` | 55 |
| 勇者斗恶龙7 重制版 | `dragon-quest-vii-reimagined` | 53 |
| 泰拉瑞亚 | `terraria` | 52 |
| FINAL FANTASY X/X-2 HD Remaster | `final-fantasy-x-x-2-hd-remaster` | 51 |
| Tomodachi Life 朋友收集 梦想生活 | `tomodachi-life-living-the-dream` | 51 |
| 女神异闻录3 Reload | `persona-3-reload` | 51 |
| 灵活脑学校 一起伸展大脑 | `big-brain-academy-brain-vs-brain` | 51 |
| Little Nightmares II | `little-nightmares-ii` | 50 |
| 世界游戏大全51 | `clubhouse-games-51-worldwide-classics` | 49 |
| 赛博朋克2077 终极版 | `cyberpunk-2077-ultimate-edition` | 48 |
| 路易吉洋楼２ HD | `luigis-mansion-2-hd` | 46 |
| 小丑牌 | `balatro` | 45 |
| 星之卡比 新星同盟 | `kirby-star-allies` | 45 |
| 塞尔达无双 封印战纪 | `hyrule-warriors-age-of-imprisonment` | 44 |
| 宝可梦 剑 | `pokemon-sword` | 44 |
| 异度神剑 终极版 | `xenoblade-chronicles-definitive-edition` | 44 |
| 超级舞动 瓦利欧制造 | `warioware-move-it` | 43 |
| 异度神剑2 | `xenoblade-chronicles-2` | 41 |
| 密特罗德 究极 复刻版 | `metroid-prime-remastered` | 37 |
| 蜡笔小新 煤炭镇的小白 | `crayon-shin-chan-shiro-and-the-coal-town` | 37 |
| 凯蒂猫岛屿冒险 | `hello-kitty-island-adventure` | 36 |
| 火焰纹章 万缕千丝 | `fire-emblem-fortunes-weave` | 36 |
| 塞尔达传说 时之笛 重制版 | `the-legend-of-zelda-ocarina-of-time` | 34 |
| MARIO + RABBIDS SPARKS OF HOPE | `mario-rabbids-sparks-of-hope` | 32 |
| Hades II | `hades-ii` | 30 |
| 勇者斗恶龙 建造者2 | `dragon-quest-builders-2` | 29 |
| New 超级马力欧兄弟U 豪华版 | `new-super-mario-bros-u-deluxe` | 28 |
| The Hundred Line -Last Defense Academy- | `the-hundred-line-last-defense-academy` | 28 |
| 超级马力欧RPG | `super-mario-rpg` | 27 |
| 街头霸王6 | `street-fighter-6` | 26 |
| Minecraft | `minecraft` | 24 |
| Minecraft Dungeons | `minecraft-dungeons` | 24 |
| 十三机兵防卫圈 | `13-sentinels-aegis-rim` | 22 |
| 太鼓达人 雷音祭 | `taiko-no-tatsujin-rhythm-festival` | 22 |
| 马力欧卡丁车 世界 | `mario-kart-world` | 22 |
| Mario & Sonic at the Olympic Games Tokyo 2020 | `mario-sonic-at-the-olympic-games-tokyo-2020` | 21 |
| 纸片马力欧RPG | `paper-mario-the-thousand-year-door` | 21 |
| Xenoblade Chronicles 2: Torna ~ The Golden Country | `xenoblade-chronicles-2-torna-the-golden-country` | 20 |
| 雷顿教授与蒸汽新世界 | `professor-layton-and-the-new-world-of-steam` | 16 |
| Fitness Boxing | `fitness-boxing` | 15 |
| Nintendo World Championships: NES Edition | `nintendo-world-championships-nes-edition` | 14 |
| Overcooked! All You Can Eat | `overcooked-all-you-can-eat` | 14 |
| 七龙珠 电光炸裂ZERO | `dragon-ball-sparking-zero` | 14 |
| Ghost Trick: Phantom Detective | `ghost-trick-phantom-detective` | 13 |
| Rune Factory 5 | `rune-factory-5` | 13 |
| 凯瑟琳 浓郁口感 | `catherine-full-body` | 12 |
| 勇者斗恶龙1+2 HD-2D重制版 | `dragon-quest-i-ii-hd-2d-remake` | 12 |
| 火焰纹章无双 风花雪月 | `fire-emblem-warriors-three-hopes` | 10 |
| 空之轨迹 the 1st | `trails-in-the-sky-the-1st` | 10 |
| Moving Out 2 | `moving-out-2` | 9 |
| 超级马力欧银河 | `super-mario-galaxy` | 9 |
| Cuphead | `cuphead` | 8 |
| Two Point Hospital | `two-point-hospital` | 7 |
| Famicom侦探俱乐部 笑脸男ＥＭＩＯ | `emio-the-smiling-man-famicom-detective-club` | 6 |
| Persona 3 Portable | `persona-3-portable` | 5 |
| Hollow Knight: Silksong | `hollow-knight-silksong` | 4 |
| 女神异闻录5 乱战 魅影攻手 | `persona-5-strikers` | 4 |
| 幻影异闻录♯FE Encore | `tokyo-mirage-sessions-fe-encore` | 4 |
| 蓓优妮塔 起源︰瑟蕾莎与迷失的恶魔 | `bayonetta-origins-cereza-and-the-lost-demon` | 4 |
| 超级马力欧派对 | `super-mario-party` | 4 |
| Blasphemous | `blasphemous` | 2 |
| Fire Emblem Warriors | `fire-emblem-warriors` | 2 |
| 名侦探皮卡丘 闪电回归 | `detective-pikachu-returns` | 2 |
| Bloodstained: Ritual of the Night | `bloodstained-ritual-of-the-night` | 1 |
| Everybody 1-2-Switch! | `everybody-1-2-switch` | 1 |
| Shin Megami Tensei V | `shin-megami-tensei-v` | 1 |

> 以上 97 款合计 4702 条；另有既有款 `fire-emblem-engage` 新增 49 条（来自 4 个推断别名），总新增仍为 4,751 条。

## 附录 B：可复现步骤

1. 读取最新 `data/catalog.json`（262 款），建立 `titleZh/titleOriginal/aliases` 的归一化唯一索引。
2. 读取 `/tmp/work/entries_all2.json`；先用归一化精确匹配，再用本报告 2.2–2.3 的手工 alias 映射。
3. 用 `data/community-price-history.json` 原有 1,788 条作为基线；按 `(sourceName, date, title, region, cardType, edition, price, rawLine)` 去重后合并 4,751 条新增记录，排序。
4. 将同一结果写入 `data/research/historical-price-points.json` 并跑校验（条数、slug、title、字段、重复键）。

> 备注：本轮映射表/统计脚本保存在 `/tmp/work/`，未写入仓库；仓库只新增/更新上述数据与报告文件。

## 本轮附加修正（已落盘）

- Switch 2 独占游戏的 **859 条** `inferred_ns1` 记录按目录实际形态改正（`ns2_full` 或 `key_card`），`cardTypeSource` 记为 `inferred_platform`；涉及卡比的驭天飞行者 176、耀西与不可思议的图鉴 106、轨道双子星 90、咚奇刚 蕉力全开 85、马力欧网球 狂热 81、星际火狐 77、赛博朋克2077 终极版 48、塞尔达无双 封印战纪 44、宝可梦 Pokopia 36、火焰纹章 万缕千丝 36、塞尔达传说 时之笛 重制版 34 等。
- 宝可梦 Pokopia、怪物猎人物语3 命运双龙、双点博物馆 探索者版目录形态改为 `key_card`（依据原帖 🔑 标记）。
- 36 条「密特罗德 究极4 穿越未知」价格由 73 修回 73.5（原帖小数价），其余 6,503 条价格保持原解析结果。
- 修正后的形态分布：ns1 4,253 条、ns2_full 1,549 条、key_card 737 条；`inferred_ns1` 4,222 条（64.57%）、explicit 1,458 条、inferred_platform 859 条。
