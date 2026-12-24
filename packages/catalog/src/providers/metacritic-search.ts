import { UA } from '../media.js';

/**
 * Metacritic has a public finder endpoint used by their own site. We only use
 * it to resolve a *slug* for a title we already know (the catalogue pipeline
 * then fetches the detail payload through the existing provider).
 */
const API_KEY = '1MOZgmNFxvmljaQR1X9KAij9Mo4xAY3u';

export interface McSearchHit {
  title: string;
  slug: string;
  score: number | null;
  coverUrl?: string;
  url: string;
}

interface McSearchItem {
  title?: string;
  slug?: string;
  criticScoreSummary?: { score?: number };
  images?: { typeName?: string; imageUrl?: string | null; bucketPath?: string }[];
}

function coverFromItem(item: McSearchItem): string | undefined {
  const images = item.images ?? [];
  const card = images.find((image) => image.typeName === 'cardImage') ?? images[0];
  if (!card) return undefined;
  if (card.imageUrl) return card.imageUrl;
  if (card.bucketPath) return `https://www.metacritic.com/a/img/catalog${card.bucketPath}`;
  return undefined;
}

export async function searchMetacriticGame(
  title: string,
  attempts = 3,
): Promise<McSearchHit | null> {
  const query = encodeURIComponent(title);
  const url = `https://backend.metacritic.com/finder/metacritic/search/${query}/web?mcoTypeId=13&limit=5&offset=0`;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          'user-agent': UA,
          accept: 'application/json',
          'x-meta-api-key': API_KEY,
        },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`Metacritic search HTTP ${response.status}`);
      const payload = (await response.json()) as { data?: { items?: McSearchItem[] } };
      const items = payload.data?.items ?? [];
      const hit = items.find((item) => item.slug && item.title) ?? items[0];
      if (!hit?.slug) return null;
      const score = hit.criticScoreSummary?.score;
      return {
        title: hit.title ?? title,
        slug: hit.slug,
        score: typeof score === 'number' && score > 0 ? score : null,
        coverUrl: coverFromItem(hit),
        url: `https://www.metacritic.com/game/${hit.slug}/`,
      };
    } catch (error) {
      if (attempt === attempts - 1) {
        console.warn(`[metacritic] search failed for "${title}": ${(error as Error).message}`);
        return null;
      }
      await new Promise((resolve) => setTimeout(resolve, 1200 * (attempt + 1)));
    }
  }
  return null;
}
