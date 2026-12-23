export interface SeedGame {
  /** Nintendo Switch title id, used for Nlib metadata + media. */
  tid: string;
  slug: string;
  titleZh: string;
  titleOriginal: string;
  titleSearch: string;
  mcSlug: string;
  descriptionZh: string;
  featured?: boolean;
  releaseDate?: string;
}

export const SEED_GAMES: SeedGame[] = [
  {
    tid: '0100F2C0115B6000',
    slug: 'zelda-tears-of-the-kingdom',
    titleZh: '塞尔达传说 王国之泪',
    titleOriginal: 'The Legend of Zelda: Tears of the Kingdom',
    titleSearch: 'The Legend of Zelda: Tears of the Kingdom',
    mcSlug: 'the-legend-of-zelda-tears-of-the-kingdom',
    descriptionZh:
      '林克在漂浮于海拉鲁天空的岛屿与大地之间展开冒险，运用究极手等新能力组装、改变世界，揭开王国覆灭之谜。',
    featured: true,
  },
  {
    tid: '01007EF00011E000',
    slug: 'zelda-breath-of-the-wild',
    titleZh: '塞尔达传说 旷野之息',
    titleOriginal: 'The Legend of Zelda: Breath of the Wild',
    titleSearch: 'The Legend of Zelda: Breath of the Wild',
    mcSlug: 'the-legend-of-zelda-breath-of-the-wild',
    descriptionZh:
      '在海拉鲁的广袤大地上自由探索、攀爬、解谜与战斗，用想象力跨越任何关卡，开启开放世界冒险。',
    featured: true,
  },
  {
    tid: '0100000000010000',
    slug: 'super-mario-odyssey',
    titleZh: '超级马力欧 奥德赛',
    titleOriginal: 'Super Mario Odyssey',
    titleSearch: 'Super Mario Odyssey',
    mcSlug: 'super-mario-odyssey',
    descriptionZh:
      '马力欧与凯皮环游世界，附身各种物体与敌人，收集力量之月，营救碧姬公主。',
    featured: true,
  },
  {
    tid: '0100152000022000',
    slug: 'mario-kart-8-deluxe',
    titleZh: '马力欧卡丁车8 豪华版',
    titleOriginal: 'Mario Kart 8 Deluxe',
    titleSearch: 'Mario Kart 8 Deluxe',
    mcSlug: 'mario-kart-8-deluxe',
    descriptionZh:
      '收录大量赛道与角色的卡丁车竞速，支持道具对战、反重力赛道，以及本地与在线多人游玩。',
    featured: true,
  },
  {
    tid: '01006F8002326000',
    slug: 'animal-crossing-new-horizons',
    titleZh: '集合啦！动物森友会',
    titleOriginal: 'Animal Crossing: New Horizons',
    titleSearch: 'Animal Crossing: New Horizons',
    mcSlug: 'animal-crossing-new-horizons',
    descriptionZh:
      '在无人岛开启悠闲生活，布置岛屿、垂钓捕虫、收集家具，与动物居民成为朋友。',
    featured: true,
  },
  {
    tid: '0100C2500FC20000',
    slug: 'splatoon-3',
    titleZh: '斯普拉遁3',
    titleOriginal: 'Splatoon 3',
    titleSearch: 'Splatoon 3',
    mcSlug: 'splatoon-3',
    descriptionZh:
      '4v4 墨汁涂地对战，使用墨水武器与鲑鱼跑合作模式，在蛮颓镇争夺领地。',
  },
  {
    tid: '01006A800016E000',
    slug: 'super-smash-bros-ultimate',
    titleZh: '任天堂明星大乱斗 特别版',
    titleOriginal: 'Super Smash Bros. Ultimate',
    titleSearch: 'Super Smash Bros. Ultimate',
    mcSlug: 'super-smash-bros-ultimate',
    descriptionZh:
      '系列集大成的大乱斗，收录众多任天堂与客串角色，支持本地与在线对战。',
  },
  {
    tid: '0100A3D008C5C000',
    slug: 'pokemon-scarlet',
    titleZh: '宝可梦 朱',
    titleOriginal: 'Pokémon Scarlet',
    titleSearch: 'Pokemon Scarlet',
    mcSlug: 'pokemon-scarlet',
    descriptionZh:
      '在帕底亚地区自由冒险，捕捉宝可梦、挑战道馆，体验开放世界宝可梦。',
  },
  {
    tid: '01008F6008C5E000',
    slug: 'pokemon-violet',
    titleZh: '宝可梦 紫',
    titleOriginal: 'Pokémon Violet',
    titleSearch: 'Pokemon Violet',
    mcSlug: 'pokemon-violet',
    descriptionZh:
      '与伙伴一起探索帕底亚地区，在开放世界中捕捉、培育并对战宝可梦。',
  },
  {
    tid: '01001F5010DFA000',
    slug: 'pokemon-legends-arceus',
    titleZh: '宝可梦传说 阿尔宙斯',
    titleOriginal: 'Pokémon Legends: Arceus',
    titleSearch: 'Pokemon Legends: Arceus',
    mcSlug: 'pokemon-legends-arceus',
    descriptionZh:
      '回到古代洗翠地区，调查宝可梦生态，投掷精灵球捕捉，完成最初的宝可梦图鉴。',
  },
  {
    tid: '010074F013262000',
    slug: 'xenoblade-chronicles-3',
    titleZh: '异度神剑3',
    titleOriginal: 'Xenoblade Chronicles 3',
    titleSearch: 'Xenoblade Chronicles 3',
    mcSlug: 'xenoblade-chronicles-3',
    descriptionZh:
      '六个种族在战争世界交错，六名少年少女为寻找真相踏上旅途，展开宏大叙事与即时战斗。',
  },
  {
    tid: '0100A6301214E000',
    slug: 'fire-emblem-engage',
    titleZh: '火焰纹章 Engage',
    titleOriginal: 'Fire Emblem Engage',
    titleSearch: 'Fire Emblem Engage',
    mcSlug: 'fire-emblem-engage',
    descriptionZh:
      '与十二位纹章士并肩作战，在艾雷欧斯大陆抵御邪龙，体验策略战棋与角色养成。',
  },
  {
    tid: '01004D300C5AE000',
    slug: 'kirby-forgotten-land',
    titleZh: '星之卡比 探索发现',
    titleOriginal: 'Kirby and the Forgotten Land',
    titleSearch: 'Kirby and the Forgotten Land',
    mcSlug: 'kirby-and-the-forgotten-land',
    descriptionZh:
      '卡比在奇妙异世界探索，复制能力并吸入物体，营救被带走的瓦豆鲁迪。',
  },
  {
    tid: '010093801237C000',
    slug: 'metroid-dread',
    titleZh: '密特罗德 生存恐惧',
    titleOriginal: 'Metroid Dread',
    titleSearch: 'Metroid Dread',
    mcSlug: 'metroid-dread',
    descriptionZh:
      '萨姆斯在神秘星球 ZDR 探索，面对 E.M.M.I. 的追猎，展开经典横版动作冒险。',
  },
  {
    tid: '010015100B514000',
    slug: 'super-mario-bros-wonder',
    titleZh: '超级马力欧兄弟 惊奇',
    titleOriginal: 'Super Mario Bros. Wonder',
    titleSearch: 'Super Mario Bros. Wonder',
    mcSlug: 'super-mario-bros-wonder',
    descriptionZh:
      '马力欧与伙伴前往花花王国，利用惊奇花改变关卡规则，展开横版动作平台冒险。',
  },
  {
    tid: '0100B7C00933A000',
    slug: 'pikmin-4',
    titleZh: '皮克敏4',
    titleOriginal: 'Pikmin 4',
    titleSearch: 'Pikmin 4',
    mcSlug: 'pikmin-4',
    descriptionZh:
      '带领皮克敏在庭院星球探索、搬运与战斗，并带上忠犬救援队展开救援。',
  },
  {
    tid: '01004A4010FEA000',
    slug: 'bayonetta-3',
    titleZh: '猎天使魔女3',
    titleOriginal: 'Bayonetta 3',
    titleSearch: 'Bayonetta 3',
    mcSlug: 'bayonetta-3',
    descriptionZh:
      '魔女贝优妮塔使用魔导术与召唤兽，对抗跨越多元宇宙的威胁，展开华丽动作战斗。',
  },
  {
    tid: '0100B04011742000',
    slug: 'monster-hunter-rise',
    titleZh: '怪物猎人 崛起',
    titleOriginal: 'Monster Hunter Rise',
    titleSearch: 'Monster Hunter Rise',
    mcSlug: 'monster-hunter-rise',
    descriptionZh:
      '在神火村接受任务，使用翔虫进行立体狩猎，讨伐大型怪物并收集素材。',
  },
  {
    tid: '01005CA01580E000',
    slug: 'persona-5-royal',
    titleZh: '女神异闻录5 皇家版',
    titleOriginal: 'Persona 5 Royal',
    titleSearch: 'Persona 5 Royal',
    mcSlug: 'persona-5-royal',
    descriptionZh:
      '怪盗团潜入心灵宫殿，偷取扭曲欲望，体验校园日常与回合制战斗，系列加强版。',
  },
  {
    tid: '0100A3501946E000',
    slug: 'octopath-traveler-ii',
    titleZh: '歧路旅人 II',
    titleOriginal: 'Octopath Traveler II',
    titleSearch: 'Octopath Traveler II',
    mcSlug: 'octopath-traveler-ii',
    descriptionZh:
      '八位旅人各自的故事在索里苏提亚交汇，HD-2D 像素风与回合制 RPG。',
  },
  {
    tid: '0100E65002BB8000',
    slug: 'stardew-valley',
    titleZh: '星露谷物语',
    titleOriginal: 'Stardew Valley',
    titleSearch: 'Stardew Valley',
    mcSlug: 'stardew-valley',
    descriptionZh:
      '继承一座荒废农场，种植、养殖、采矿、钓鱼，在小镇里过自己的田园生活。',
  },
  {
    tid: '0100633007D48000',
    slug: 'hollow-knight',
    titleZh: '空洞骑士',
    titleOriginal: 'Hollow Knight',
    titleSearch: 'Hollow Knight',
    mcSlug: 'hollow-knight',
    descriptionZh:
      '手绘风虫之国探索，类银河恶魔城动作冒险，挑战首领并寻找隐藏秘密。',
  },
  {
    tid: '0100535012974000',
    slug: 'hades',
    titleZh: '哈迪斯',
    titleOriginal: 'Hades',
    titleSearch: 'Hades',
    mcSlug: 'hades',
    descriptionZh:
      '冥界王子尝试逃出地府，每次失败都会变强，体验快节奏 rogue-lite 动作战斗。',
  },
  {
    tid: '0100D2F00D5C0000',
    slug: 'nintendo-switch-sports',
    titleZh: '任天堂运动',
    titleOriginal: 'Nintendo Switch Sports',
    titleSearch: 'Nintendo Switch Sports',
    mcSlug: 'nintendo-switch-sports',
    descriptionZh:
      '使用 Joy-Con 游玩网球、保龄球、足球等体感运动，支持本地与在线对战。',
  },
  {
    tid: '01006FE013472000',
    slug: 'mario-party-superstars',
    titleZh: '马力欧派对 超级明星',
    titleOriginal: 'Mario Party Superstars',
    titleSearch: 'Mario Party Superstars',
    mcSlug: 'mario-party-superstars',
    descriptionZh:
      '收录经典棋盘与迷你游戏的派对游戏，最多四人同乐，适合朋友聚会。',
  },
  {
    tid: '0100DCA0064A6000',
    slug: 'luigis-mansion-3',
    titleZh: '路易吉洋馆3',
    titleOriginal: "Luigi's Mansion 3",
    titleSearch: "Luigi's Mansion 3",
    mcSlug: 'luigis-mansion-3',
    descriptionZh:
      '路易吉在恐怖酒店用吸尘器捕捉幽灵，一边解谜一边探索酒店楼层。',
  },
  {
    tid: '01006C300E9F0000',
    slug: 'dragon-quest-xi-s',
    titleZh: '勇者斗恶龙XI S 寻觅逝去的时光 决定版',
    titleOriginal: 'Dragon Quest XI S: Echoes of an Elusive Age - Definitive Edition',
    titleSearch: 'Dragon Quest XI S: Echoes of an Elusive Age',
    mcSlug: 'dragon-quest-xi-s-echoes-of-an-elusive-age',
    descriptionZh:
      '勇者寻找世界树，与伙伴穿越过去与现在，体验经典日式 RPG 的决定版。',
  },

  {
    tid: '010055D009F78000',
    slug: 'fire-emblem-three-houses',
    titleZh: '火焰纹章 风花雪月',
    titleOriginal: 'Fire Emblem: Three Houses',
    titleSearch: 'Fire Emblem: Three Houses',
    mcSlug: 'fire-emblem-three-houses',
    descriptionZh:
      '在芙朵拉大陆的士官学校，三位级长与主角因命运相遇，围绕纹章与信仰展开策略战棋物语。',
  },
];
