import type { UploadedPhoto } from './types';

const CACHE_KEY = 'noel-share-photo-cache-v1';

export function clearUploadCache(): void {
  try {
    window.localStorage.removeItem(CACHE_KEY);
  } catch {
    // 忽略
  }
}

export function loadUploadCache(): Record<string, UploadedPhoto> {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, UploadedPhoto>;
  } catch {
    return {};
  }
}

function writeUploadCache(cache: Record<string, UploadedPhoto>): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // 忽略
  }
}

export function saveUploadedPhoto(id: string, photo: UploadedPhoto): void {
  const cache = loadUploadCache();
  cache[id] = photo;
  writeUploadCache(cache);
}

export function removeUploadedPhotos(ids: string[]): void {
  if (!ids.length) return;
  const cache = loadUploadCache();
  for (const id of ids) delete cache[id];
  writeUploadCache(cache);
}

export function pruneUploadCache(keepIds: string[]): void {
  const cache = loadUploadCache();
  const keep = new Set(keepIds);
  const next: Record<string, UploadedPhoto> = {};
  for (const [id, photo] of Object.entries(cache)) {
    if (keep.has(id)) next[id] = photo;
  }
  writeUploadCache(next);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatExpiry(iso: string): string {
  return formatDateTime(iso);
}
