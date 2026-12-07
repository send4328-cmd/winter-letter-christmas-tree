import type { StoredShare, UploadedPhoto } from './types';

const SHARE_KEY = 'noel-share-v1';
const CACHE_KEY = 'noel-share-photo-cache-v1';

export function loadStoredShare(): StoredShare | null {
  try {
    const raw = window.localStorage.getItem(SHARE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredShare>;
    if (!parsed.code || !parsed.editToken || !parsed.expiresAt) return null;
    return {
      code: String(parsed.code),
      editToken: String(parsed.editToken),
      expiresAt: String(parsed.expiresAt),
      key: typeof parsed.key === 'string' ? parsed.key : '',
      syncedIds: Array.isArray(parsed.syncedIds)
        ? parsed.syncedIds.map(String)
        : [],
      letterFingerprint:
        typeof parsed.letterFingerprint === 'string'
          ? parsed.letterFingerprint
          : undefined,
      letterRemoved: parsed.letterRemoved === true,
    };
  } catch {
    return null;
  }
}

export function saveStoredShare(share: StoredShare): void {
  try {
    window.localStorage.setItem(SHARE_KEY, JSON.stringify(share));
  } catch {
    // 本地记录写入失败不影响分享本身
  }
}

export function clearStoredShare(): void {
  try {
    window.localStorage.removeItem(SHARE_KEY);
  } catch {
    // 忽略
  }
}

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
    const parsed = JSON.parse(raw) as Record<string, UploadedPhoto>;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

export function saveUploadedPhoto(id: string, photo: UploadedPhoto): void {
  const cache = loadUploadCache();
  cache[id] = photo;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // 忽略
  }
}

export function pruneUploadCache(keepIds: string[]): void {
  const cache = loadUploadCache();
  const keep = new Set(keepIds);
  const next: Record<string, UploadedPhoto> = {};
  for (const [id, photo] of Object.entries(cache)) {
    if (keep.has(id)) next[id] = photo;
  }
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // 忽略
  }
}


export function formatExpiry(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
