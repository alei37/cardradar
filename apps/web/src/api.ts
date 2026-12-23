import type {
  CatalogStats,
  GameWithPrice,
  ListingOffer,
  PriceObservation,
  PricePoint,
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
  };
}

export interface GameDetailResponse {
  game: GameWithPrice;
  offers: ListingOffer[];
  history: PricePoint[];
  observations: PriceObservation[];
  stats: CatalogStats;
}

export function fetchGames(): Promise<GamesResponse> {
  return getJson<GamesResponse>('/api/games');
}

export function fetchGame(slug: string): Promise<GameDetailResponse> {
  return getJson<GameDetailResponse>(`/api/games/${encodeURIComponent(slug)}`);
}
