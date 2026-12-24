import fs from 'node:fs/promises';
import path from 'node:path';

export const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';

/** Run `task` over `items` with a bounded number of concurrent workers. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function worker(): Promise<void> {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await task(items[index]!, index);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, () => worker()));
  return results;
}

export async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

export async function writeJson(file: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface DownloadOptions {
  width: number;
  height?: number;
  quality?: number;
  fit?: 'cover' | 'inside';
}

export interface DownloadDeps {
  sharp: typeof import('sharp');
  mediaDir: string;
  /** Skip the network call when the target file already exists. */
  skipIfExists?: boolean;
}

/**
 * Download an image and store it as WebP. Returns the public `/media/<file>`
 * path (the app serves every media file from a single flat directory).
 */
export async function downloadImage(
  deps: DownloadDeps,
  url: string | undefined | null,
  outputBase: string,
  options: DownloadOptions,
): Promise<string | undefined> {
  if (!url) return undefined;
  const outputFile = path.join(deps.mediaDir, `${outputBase}.webp`);
  if (deps.skipIfExists) {
    try {
      await fs.access(outputFile);
      return `/media/${path.basename(outputFile)}`;
    } catch {
      // not cached yet, download it
    }
  }
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': UA },
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    await fs.mkdir(deps.mediaDir, { recursive: true });
    await deps.sharp(buffer)
      .rotate()
      .resize({
        width: options.width,
        height: options.height,
        fit: options.fit ?? 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: options.quality ?? 78 })
      .toFile(outputFile);
    return `/media/${path.basename(outputFile)}`;
  } catch (error) {
    if (process.env.CATALOG_DEBUG) {
      console.warn(`[media] ${url} -> ${outputFile}: ${(error as Error).message}`);
    }
    return undefined;
  }
}
