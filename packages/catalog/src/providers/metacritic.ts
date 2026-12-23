const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const API_KEY = '1MOZgmNFxvmljaQR1X9KAij9Mo4xAY3u';

export interface MetacriticGame {
  title: string;
  slug: string;
  score: number | null;
  reviewCount?: number;
  sentiment?: string;
  platformName?: string;
  coverUrl?: string;
  description?: string;
  publicationDate?: string;
  genres: string[];
  developer?: string;
  publisher?: string;
  trailerUrl?: string;
  trailerTitle?: string;
  url: string;
}

interface McPlatform {
  name?: string;
  slug?: string;
  releaseDate?: string;
  criticScoreSummary?: {
    score?: number;
    reviewCount?: number;
    sentiment?: string;
  };
}

interface McImage {
  typeName?: string;
  bucketPath?: string;
  imageUrl?: string | null;
}

interface McDetail {
  title?: string;
  slug?: string;
  description?: string;
  releaseDate?: string;
  genres?: { name?: string }[];
  platforms?: McPlatform[];
  criticScoreSummary?: {
    score?: number;
    reviewCount?: number;
    sentiment?: string;
  };
  images?: McImage[];
  production?: { companies?: { typeName?: string; name?: string }[] };
  video?: { embedUrl?: string; title?: string; videoTitle?: string } | null;
}

const cache = new Map<string, MetacriticGame>();

export async function fetchMetacriticGame(slug: string, attempts = 3): Promise<MetacriticGame> {
  const cached = cache.get(slug);
  if (cached) return cached;
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(`https://backend.metacritic.com/games/metacritic/${slug}/web`, {
        headers: {
          'user-agent': UA,
          accept: 'application/json',
          'x-meta-api-key': API_KEY,
        },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`Metacritic ${slug}: HTTP ${response.status}`);
      const payload = (await response.json()) as { data?: { item?: McDetail } };
      const item = payload.data?.item;
      if (!item) throw new Error(`Metacritic ${slug}: empty payload`);

      const platforms = item.platforms ?? [];
      const platform =
        platforms.find((entry) => entry.name === 'Nintendo Switch') ??
        platforms.find((entry) => entry.name === 'Nintendo Switch 2') ??
        platforms[0];
      const score = platform?.criticScoreSummary?.score ?? item.criticScoreSummary?.score ?? null;
      const card = item.images?.find((image) => image.typeName === 'cardImage') ?? item.images?.[0];
      const coverUrl = card
        ? card.imageUrl || (card.bucketPath ? `https://www.metacritic.com/a/img/catalog${card.bucketPath}` : undefined)
        : undefined;
      const companies = item.production?.companies ?? [];
      const developer = companies.find((company) => company.typeName === 'Developer')?.name;
      const publisher = companies.find((company) => company.typeName === 'Publisher')?.name;

      const result: MetacriticGame = {
        title: item.title ?? slug,
        slug: item.slug ?? slug,
        score: typeof score === 'number' && score > 0 ? score : null,
        reviewCount: platform?.criticScoreSummary?.reviewCount ?? item.criticScoreSummary?.reviewCount,
        sentiment: platform?.criticScoreSummary?.sentiment ?? item.criticScoreSummary?.sentiment,
        platformName: platform?.name,
        coverUrl,
        description: item.description,
        publicationDate: platform?.releaseDate ?? item.releaseDate,
        genres: (item.genres ?? []).map((genre) => genre.name).filter((name): name is string => Boolean(name)),
        developer,
        publisher,
        trailerUrl: item.video?.embedUrl ?? undefined,
        trailerTitle: item.video?.title ?? item.video?.videoTitle ?? undefined,
        url: `https://www.metacritic.com/game/${slug}/`,
      };
      cache.set(slug, result);
      return result;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Metacritic ${slug}: unknown error`);
}
