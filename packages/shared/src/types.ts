export type Platform = 'switch' | 'switch2';
export type PriceSource = 'search' | 'detail' | 'activity';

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
}

export interface PriceObservation extends PriceObservationInput {
  id: number;
  gameId?: string;
  observedAt: string;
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
}

export interface PricePoint {
  t: string;
  listPrice: number | null;
  finalPrice: number | null;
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
}

export interface GameWithPrice extends Game {
  price?: GamePriceSummary;
}

export interface CatalogStats {
  games: number;
  tracked: number;
  listings: number;
  observations: number;
  lastObservedAt: string | null;
}
