import { resolveAppUrl } from '@lark-apaas/client-toolkit/utils/resolveAppUrl';

import { isValidShareKey } from './share-crypto';

export const SHARE_KEY_PARAM = 'k';

export function parseShareKey(hash: string): string | null {
  const raw = hash.replace(/^#/, '');
  if (!raw) return null;
  let value = raw.split('&')[0];
  if (raw.startsWith('k=') || raw.startsWith('key=')) {
    const params = new URLSearchParams(raw);
    value = params.get(SHARE_KEY_PARAM) || params.get('key') || '';
  }
  return isValidShareKey(value) ? value : null;
}

export function buildShareUrl(code: string, key: string): string {
  return `${resolveAppUrl(`/s/${encodeURIComponent(code)}`)}#${SHARE_KEY_PARAM}=${key}`;
}

export function parseShareLink(
  input: string,
): { code: string; key: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let url: URL;
  try {
    url = new URL(trimmed, window.location.href);
  } catch {
    return null;
  }

  const match = /\/s\/([A-Za-z0-9]{4,10})\/?$/.exec(url.pathname);
  if (!match) return null;
  const key = parseShareKey(url.hash);
  if (!key) return null;
  return { code: match[1], key };
}
