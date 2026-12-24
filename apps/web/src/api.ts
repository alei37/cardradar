import type {
  CardType,
  CatalogStats,
  CommunityPricePoint,
  EshopHistory,
  GameWithPrice,
  ListingOffer,
  PriceObservation,
  PricePoint,
  VariantOption,
} from '@cardradar/shared';

const API_BASE = import.meta.env.VITE_API_BASE ?? '';
const MEDIA_BASE = import.meta.env.VITE_MEDIA_BASE ?? '';
const CACHE_TTL_MS = 90_000;

interface CacheEntry<T> {
  data: T;
  ts: number;
}

const responseCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

export function mediaUrl(path?: string): string {
  if (!path) return '';
  if (/^https?:\/\//.test(path)) return path;
  return `${MEDIA_BASE}${path}`;
}

async function getJson<T>(path: string): Promise<T> {
  const cached = responseCache.get(path) as CacheEntry<T> | undefined;
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  const inflight = inflightRequests.get(path) as Promise<T> | undefined;
  if (inflight) return inflight;

  const promise = (async () => {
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
    const data = (await response.json()) as T;
    responseCache.set(path, { data, ts: Date.now() });
    return data;
  })();

  inflightRequests.set(path, promise);
  try {
    return await promise;
  } finally {
    inflightRequests.delete(path);
  }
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
  historyAll: PricePoint[];
  communityHistory?: CommunityPricePoint[];
  eshopHistory?: EshopHistory;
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
  qs.set('compact', '1');
  if (params?.region) qs.set('region', params.region);
  if (params?.cardType) qs.set('cardType', params.cardType);
  if (params?.excludeKeyCard) qs.set('excludeKeyCard', '1');
  return getJson<GamesResponse>(`/api/games?${qs.toString()}`);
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
