import type { LetterContent } from '@shared/api.interface';

import { isLetterContent } from './letter-defaults';

const LETTER_DRAFTS_KEY = 'noel-letter-drafts-v1';
const LEGACY_LETTER_DRAFT_KEY = 'noel-letter-draft-v1';

export function loadLetterDrafts(): Record<string, LetterContent> {
  try {
    const raw = window.localStorage.getItem(LETTER_DRAFTS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const drafts: Record<string, LetterContent> = {};
    for (const [draftId, value] of Object.entries(parsed)) {
      if (draftId && isLetterContent(value)) drafts[draftId] = value;
    }
    return drafts;
  } catch {
    return {};
  }
}

export function saveLetterDrafts(
  drafts: Record<string, LetterContent>,
): void {
  try {
    window.localStorage.setItem(LETTER_DRAFTS_KEY, JSON.stringify(drafts));
  } catch {
    // 本地草稿写入失败不影响本次使用
  }
}

export function readLegacyLetterDraft(): LetterContent | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_LETTER_DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isLetterContent(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
