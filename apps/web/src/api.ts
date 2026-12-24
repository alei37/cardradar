import type {
  CardType,
  CatalogStats,
  CommunityPricePoint,
  GameWithPrice,
  ListingOffer,
  PriceObservation,
  PricePoint,
  VariantOption,
} from '@cardradar/shared';

const API_BASE = import.meta.env.VITE_API_BASE ?? '';
const MEDIA_BASE = import.meta.env.VITE_MEDIA_BASE ?? '';

export function mediaUrl(path?: string): string {
  if (!path) return '';
  if (/^https?:\/\//.test(path)) return path;
  return `${MEDIA_BASE}${path}`;
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { headers: { accept: 'application/json' } });
  if (!response.ok) {
    let message = `请求失败（${response.status}）`;
    try {
      const body = (await response.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      // ignore malformed error body
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export interface GamesResponse {
  games: GameWithPrice[];
  stats: CatalogStats;
  filters: {
    platforms: string[];
    genres: string[];
    regions?: string[];
    cardTypes?: CardType[];
    parties?: string[];
    popularities?: string[];
  };
}

export interface GameDetailResponse {
  game: GameWithPrice;
  offers: ListingOffer[];
  history: PricePoint[];
  communityHistory?: CommunityPricePoint[];
  variants: VariantOption[];
  observations: PriceObservation[];
  stats: CatalogStats;
}

export interface GameQueryParams {
  region?: string;
  edition?: string;
  cardType?: CardType;
  excludeKeyCard?: boolean;
}

export function fetchGames(params?: GameQueryParams): Promise<GamesResponse> {
  const qs = new URLSearchParams();
  if (params?.region) qs.set('region', params.region);
  if (params?.cardType) qs.set('cardType', params.cardType);
  if (params?.excludeKeyCard) qs.set('excludeKeyCard', '1');
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return getJson<GamesResponse>(`/api/games${suffix}`);
}

export function fetchGame(slug: string, params?: GameQueryParams): Promise<GameDetailResponse> {
  const qs = new URLSearchParams();
  if (params?.region) qs.set('region', params.region);
  if (params?.edition) qs.set('edition', params.edition);
  if (params?.cardType) qs.set('cardType', params.cardType);
  if (params?.excludeKeyCard) qs.set('excludeKeyCard', '1');
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return getJson<GameDetailResponse>(`/api/games/${encodeURIComponent(slug)}${suffix}`);
}
