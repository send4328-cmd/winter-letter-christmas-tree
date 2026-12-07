import type { LetterContent } from '@shared/api.interface';

import { isLetterContent } from './letter-defaults';

const LETTER_DRAFT_KEY = 'noel-letter-draft-v1';

export function loadLetterDraft(): LetterContent | null {
  try {
    const raw = window.localStorage.getItem(LETTER_DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isLetterContent(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLetterDraft(letter: LetterContent): void {
  try {
    window.localStorage.setItem(LETTER_DRAFT_KEY, JSON.stringify(letter));
  } catch {
    // 本地草稿写入失败不影响本次使用
  }
}

export function clearLetterDraft(): void {
  try {
    window.localStorage.removeItem(LETTER_DRAFT_KEY);
  } catch {
    // 忽略
  }
}
