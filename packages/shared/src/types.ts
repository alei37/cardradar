export type Platform = 'switch' | 'switch2';
export type PriceSource = 'search' | 'detail' | 'activity';
export type CardType = 'ns1' | 'ns2_full' | 'ns2_hybrid' | 'key_card';
export type RegionCode = 'HK' | 'JP' | 'US' | 'EU' | 'CN' | 'UNKNOWN';
export type EditionType = 'standard' | 'complete_dlc' | 'collector';
/** 厂商分级：任天堂第一方 / 第三方。 */
export type PublisherParty = 'first_party' | 'third_party';
/** 热度分级：热门 / 普通 / 小众。 */
export type PopularityTier = 'hot' | 'normal' | 'niche';

export interface MetacriticInfo {
  score: number | null;
  url?: string;
  reviewCount?: number;
  sentiment?: string;
  source: 'metacritic' | 'manual' | 'rawg';
  fetchedAt?: string;
  platformName?: string;
}

export interface GameMedia {
  cover?: string;
  coverSmall?: string;
  banner?: string;
  icon?: string;
  screenshots?: string[];
}

export interface Game {
  id: string;
  slug: string;
  titleZh: string;
  titleOriginal: string;
  aliases: string[];
  platform: Platform;
  cardType?: CardType;
  /** 该游戏实际存在的卡带形态（如只有 NS1 黑卡，或同时有 NS2 红卡 / 双兼容 / 钥匙卡）。 */
  cardTypes?: CardType[];
  /** 厂商分级 */
  party?: PublisherParty;
  /** 热度分级 */
  popularity?: PopularityTier;
  releaseDate?: string;
  developer?: string;
  publisher?: string;
  genres: string[];
  descriptionZh?: string;
  descriptionOriginal?: string;
  descriptionSource?: string;
  media: GameMedia;
  trailerUrl?: string;
  trailerTitle?: string;
  trailerSource?: string;
  officialUrl?: string;
  metacritic?: MetacriticInfo;
  titleId?: string;
  nsuId?: string;
  featured?: boolean;
  tracked?: boolean;
}

export interface PriceObservationInput {
  goodsId: string;
  gameId?: string;
  title: string;
  shopName?: string;
  url?: string;
  imageUrl?: string;
  listPrice?: number | null;
  finalPrice?: number | null;
  subsidy?: boolean;
  verifiedSubsidy?: boolean;
  couponText?: string;
  source?: PriceSource;
  observedAt?: string;
  region?: string;
  edition?: string;
  cardType?: CardType;
}

export interface PriceObservation extends PriceObservationInput {
  id: number;
  gameId?: string;
  observedAt: string;
  cardType?: CardType;
}

export interface ListingOffer {
  id: number;
  goodsId: string;
  gameId?: string;
  title: string;
  shopName?: string;
  url?: string;
  imageUrl?: string;
  subsidy: boolean;
  verifiedSubsidy: boolean;
  listPrice: number | null;
  finalPrice: number | null;
  couponText?: string;
  observedAt: string;
  source: PriceSource;
  region?: string;
  edition?: string;
  cardType?: CardType;
}

export interface PricePoint {
  t: string;
  listPrice: number | null;
  finalPrice: number | null;
}

export interface VariantOption {
  key: string;
  region: string;
  edition: string;
  cardType: CardType;
  label: string;
  finalPrice: number | null;
  listPrice: number | null;
  listingCount: number;
}

export interface GamePriceSummary {
  finalPrice: number | null;
  listPrice: number | null;
  lowestFinal: number | null;
  lowestList: number | null;
  lowestAt: string | null;
  observedAt: string | null;
  listingCount: number;
  stale: boolean;
  regions?: string[];
  cardTypes?: CardType[];
  hasKeyCard?: boolean;
  /** 当前展示价是否来自百亿补贴核实价；false 表示普通店铺价。 */
  subsidyVerified?: boolean;
}

export interface EshopPrice {
  country: string;
  nsuid: string | null;
  salesStatus: string;
  regularPrice: number | null;
  discountPrice: number | null;
  currency: string | null;
  discountStart?: string | null;
  discountEnd?: string | null;
  observedAt: string;
}

/** 同一游戏按 NS1 / NS2 / 钥匙卡形态拆开的价格摘要。 */
export interface VariantPriceSummary {
  finalPrice: number | null;
  listPrice: number | null;
  observedAt: string | null;
  listingCount: number;
  stale: boolean;
  regions?: string[];
  subsidyVerified?: boolean;
}

export interface GameWithPrice extends Game {
  price?: GamePriceSummary;
  /** 各卡带形态各自的当前最低核实价，供列表卡片按 NS1/NS2 分开显示。 */
  variantPrices?: Partial<Record<CardType, VariantPriceSummary>>;
  /** 官方 Nintendo eShop 电子版价格（按区服）。 */
  eshopPrices?: EshopPrice[];
}

export interface CatalogStats {
  games: number;
  tracked: number;
  listings: number;
  observations: number;
  lastObservedAt: string | null;
}


/** 社区整理的历史好价记录（如小黑盒日更帖），与官方核实报价分开存储与展示。 */
export interface CommunityPricePoint {
  date: string;
  title: string;
  region?: string;
  edition?: string;
  cardType?: CardType;
  price: number;
  priceCondition?: string;
  sourceName?: string;
  sourceUrl?: string;
  postUrl?: string;
  mirrorUrl?: string;
  postTitle?: string;
  rawLine?: string;
  note?: string;
  retrievedAt?: string;
}
