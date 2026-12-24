# 历史好价映射扩展报告（255→262 款目录）

本轮从原 1,788 条 / 27 款扩展到 **6539 条 / 124 款**：保留原始 1788 条，新增 **4751 条 / 97 款**。

- 原始 Switch 帖子解析结果：9,661 条（来自 257 篇日更帖，经 pnshap/haojia 镜像；2026-03-14 至 2026-12-24）
- 成功对齐到目录：6,539 条（67.68%）
- 未匹配：3,122 条（32.32%，含宝可梦朱紫/双版本、非实体卡、合集捆绑、目录未收录等）
- 合并后：6,539 条，覆盖 124 款游戏（新增 97 款）
- 原 1,788 条全部按 (sourceName,date,title,region,cardType,edition,price,rawLine) 保留，无丢失

## 映射规则

1. 归一化：OpenCC 繁转简 + NFKC + 去标点，按目录 `titleZh` / `titleOriginal` / `aliases` 精确匹配；
2. 人工变体白名单：对高频缩写/别名（如「马里奥惊奇」「王泪」「野炊」「八方旅人0」「马车8」「宝可梦za」「卡比驭天行者」「真三国无双起源」）建立 raw title → catalogSlug；
3. 只映射到现有目录，不新增游戏。原始字段 `rawTitle`、`rawLine`、`sourceUrl`、`priceCondition`、`authorHistoricalLow` 全部保留，便于核对；
4. 逐条记录按上述 8 元组去重；`cardTypeSource` 保留 explicit / inferred_ns1 区分。

## 新增条数 Top 20

- 潜水员戴夫：237 条
- 卡比的驭天飞行者：176 条
- 有氧拳击3：149 条
- 逆转裁判123成步堂精选集：146 条
- 宝可梦传说 Z-A：130 条
- 节奏天国 奇迹之星：127 条
- 真三国无双 起源：123 条
- 密特罗德 究极4 穿越未知：117 条
- 异度神剑X 终极版：113 条
- 塞尔达无双 灾厄启示录：111 条
- 耀西与不可思议的图鉴：106 条
- 耀西的手工世界：92 条
- 宝可梦 Pokopia：90 条
- 轨道双子星：90 条
- 健身环大冒险：87 条
- 逆转裁判456 王泥喜精选集：87 条
- 精灵宝可梦 Let's Go！皮卡丘：86 条
- 咚奇刚 蕉力全开：85 条
- 双点博物馆 探索者版：82 条
- 歧路旅人0：82 条

## 新增覆盖游戏（97 款）

13-sentinels-aegis-rim、ace-attorney-investigations-collection、animal-well、apollo-justice-ace-attorney-trilogy、balatro、bayonetta-origins-cereza-and-the-lost-demon、big-brain-academy-brain-vs-brain、blasphemous、bloodstained-ritual-of-the-night、catherine-full-body、clubhouse-games-51-worldwide-classics、crayon-shin-chan-shiro-and-the-coal-town、cuphead、cyberpunk-2077-ultimate-edition、dave-the-diver、detective-pikachu-returns、donkey-kong-bananza、dragon-ball-sparking-zero、dragon-quest-builders-2、dragon-quest-i-ii-hd-2d-remake、dragon-quest-vii-reimagined、dynasty-warriors-origins、emio-the-smiling-man-famicom-detective-club、everybody-1-2-switch、final-fantasy-x-x-2-hd-remaster、fire-emblem-fortunes-weave、fire-emblem-warriors、fire-emblem-warriors-three-hopes、fitness-boxing、fitness-boxing-3-your-personal-trainer、ghost-trick-phantom-detective、hades-ii、hello-kitty-island-adventure、hollow-knight-silksong、hyrule-warriors-age-of-calamity、hyrule-warriors-age-of-imprisonment、it-takes-two、kirby-air-riders、kirby-star-allies、kirbys-return-to-dream-land-deluxe、little-nightmares-ii、little-nightmares-iii、luigis-mansion-2-hd、mario-kart-world、mario-luigi-brothership、mario-rabbids-sparks-of-hope、mario-sonic-at-the-olympic-games-tokyo-2020、mario-tennis-fever、metroid-prime-4-beyond、metroid-prime-remastered、minecraft、minecraft-dungeons、monster-hunter-stories-3-twisted-reflection、moving-out-2、new-super-mario-bros-u-deluxe、nintendo-world-championships-nes-edition、octopath-traveler-0、orbitals、overcooked-all-you-can-eat、paper-mario-the-thousand-year-door、persona-3-portable、persona-3-reload、persona-5-strikers、phoenix-wright-ace-attorney-trilogy、pokemon-legends-z-a、pokemon-lets-go-pikachu、pokemon-pokopia、pokemon-sword、princess-peach-showtime、professor-layton-and-the-new-world-of-steam、rhythm-heaven-groove、ringfit-adventure、rune-factory-5、shin-megami-tensei-v、star-fox、story-of-seasons-grand-bazaar、street-fighter-6、super-mario-galaxy、super-mario-party、super-mario-rpg、taiko-no-tatsujin-rhythm-festival、terraria、the-hundred-line-last-defense-academy、the-legend-of-zelda-ocarina-of-time、tokyo-mirage-sessions-fe-encore、tomodachi-life-living-the-dream、trails-in-the-sky-the-1st、trails-in-the-sky-the-2nd、two-point-hospital、two-point-museum、warioware-move-it、xenoblade-chronicles-2、xenoblade-chronicles-2-torna-the-golden-country、xenoblade-chronicles-definitive-edition、xenoblade-chronicles-x-definitive-edition、yoshi-and-the-mysterious-book、yoshis-crafted-world

## 未匹配高频原始标题 Top 30

- 宝可梦朱紫：106 条
- 识质存在：102 条
- 喷射战士涂击队：94 条
- 动物谜城：90 条
- 马里奥银河1+2：87 条
- 刺客信条影：86 条
- 最终幻想7重生：73 条
- 生灵重塑：72 条
- 幻想生活i：64 条
- 大人的脑部锻炼：64 条
- 八方旅人1+2：62 条
- 乐高地平线大冒险：59 条
- 我的世界地下城2：58 条
- 三位一体5：55 条
- 奇异人生双重曝光：55 条
- 最终幻想1-6：52 条
- 卧龙苍天陨落：51 条
- 月姬：46 条
- 最终幻想7重制版：46 条
- 终天教团：44 条
- 赛博朋克2077：44 条
- 剑星：43 条
- 真三国无双2猛将传：43 条
- 碧蓝幻想无尽黄昏：42 条
- 龙之信条2：41 条
- 超级机器人大战y：40 条
- 自由战争：39 条
- 塞尔达传说织梦岛：34 条
- 机甲战魔神话之裔：34 条
- 鬼武者：34 条

## 数据质量提醒

- 社区历史价为帖子标注的券后 / 福袋 / 积分 / V3 价，不是实际成交价，也不等同于每日百亿补贴核实价；
- 原文简称的映射保留在 `rawTitle`，`note` 中附原帖标题；如需逐条核对可从 `rawLine` 回溯；
- 未显式标注 ns1 / ns2 / 钥匙卡的条目标记为 `inferred_ns1`，卡带形态仅供参考；
- 「商城/多版本/合集」尚未拆分，例如「宝可梦朱紫」「马里奥银河1+2」「八方旅人1+2」仍留在未匹配列表，避免把两条 SKU 错合成一条报价。
