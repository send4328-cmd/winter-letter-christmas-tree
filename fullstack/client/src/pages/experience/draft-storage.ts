import type { LetterContent } from '@shared/api.interface';

import { isLetterContent } from './letter-defaults';
import {
  loadLetterDrafts,
  readLegacyLetterDraft,
  saveLetterDrafts,
} from './letter-storage';
import type {
  Draft,
  DraftKind,
  DraftShare,
  DraftState,
  DraftStatus,
} from './types';

export const DRAFT_STORAGE_KEY = 'noel-drafts-v1';
export const LEGACY_DRAFT_ID = 'legacy-universal';
export const MAX_EXCLUSIVE_DRAFTS = 12;

const LEGACY_SHARE_KEY = 'noel-share-v1';

interface LegacyStoredShare {
  code?: unknown;
  editToken?: unknown;
  expiresAt?: unknown;
  key?: unknown;
  syncedIds?: unknown;
  letterFingerprint?: unknown;
  letterRemoved?: unknown;
}

const nowIso = (): string => new Date().toISOString();

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isDraftKind(value: unknown): value is DraftKind {
  return value === 'exclusive' || value === 'universal';
}

function isDraftStatus(value: unknown): value is DraftStatus {
  return (
    value === 'draft' ||
    value === 'active' ||
    value === 'expired' ||
    value === 'revoked'
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeShare(value: unknown): DraftShare | null {
  if (!isObject(value)) return null;
  const code = typeof value.code === 'string' ? value.code.trim() : '';
  const editToken =
    typeof value.editToken === 'string' ? value.editToken.trim() : '';
  const expiresAt =
    typeof value.expiresAt === 'string' ? value.expiresAt.trim() : '';
  if (!code || !editToken || !expiresAt) return null;
  const createdAt =
    typeof value.createdAt === 'string' && value.createdAt
      ? value.createdAt
      : nowIso();
  return {
    code,
    editToken,
    key: typeof value.key === 'string' ? value.key : '',
    createdAt,
    expiresAt,
    photoCount: Math.max(0, readNumber(value.photoCount, 0)),
    hasLetter: value.hasLetter === true,
    letterFingerprint:
      typeof value.letterFingerprint === 'string' && value.letterFingerprint
        ? value.letterFingerprint
        : undefined,
    syncedIds: readStringArray(value.syncedIds),
  };
}

function withDerivedStatus(draft: Draft): Draft {
  if (draft.status === 'revoked') return draft;
  if (!draft.share) {
    return draft.status === 'expired' || draft.status === 'active'
      ? { ...draft, status: 'draft' }
      : draft;
  }
  const expired =
    Number.isNaN(new Date(draft.share.expiresAt).getTime()) ||
    new Date(draft.share.expiresAt).getTime() <= Date.now();
  return { ...draft, status: expired ? 'expired' : 'active' };
}

function normalizeDraft(
  value: unknown,
  letterDrafts: Record<string, LetterContent>,
): Draft | null {
  if (!isObject(value)) return null;
  const id = typeof value.id === 'string' ? value.id.trim() : '';
  if (!id) return null;
  const kind = isDraftKind(value.kind) ? value.kind : 'exclusive';
  const status = isDraftStatus(value.status) ? value.status : 'draft';
  const rawLetter = value.letter;
  const letter = isLetterContent(rawLetter)
    ? rawLetter
    : (letterDrafts[id] ?? null);
  const createdAt =
    typeof value.createdAt === 'string' && value.createdAt
      ? value.createdAt
      : nowIso();
  const updatedAt =
    typeof value.updatedAt === 'string' && value.updatedAt
      ? value.updatedAt
      : createdAt;
  const draft: Draft = {
    id,
    kind,
    note: typeof value.note === 'string' ? value.note : '',
    letter,
    photoIds: readStringArray(value.photoIds),
    share: normalizeShare(value.share),
    status,
    createdAt,
    updatedAt,
  };
  return withDerivedStatus(draft);
}

function makeEmptyDraft(kind: DraftKind, note = ''): Draft {
  const timestamp = nowIso();
  return {
    id: makeId(),
    kind,
    note,
    letter: null,
    photoIds: [],
    share: null,
    status: 'draft',
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function normalizeState(value: unknown): DraftState | null {
  if (!isObject(value)) return null;
  const letterDrafts = loadLetterDrafts();
  const drafts = Array.isArray(value.drafts)
    ? value.drafts
        .map(item => normalizeDraft(item, letterDrafts))
        .filter((item): item is Draft => item !== null)
    : [];
  if (!drafts.length) return null;

  const seen = new Set<string>();
  const unique: Draft[] = [];
  for (const draft of drafts) {
    if (seen.has(draft.id)) continue;
    seen.add(draft.id);
    unique.push(draft);
  }

  let universalSeen = false;
  const normalized = unique.map(draft => {
    if (draft.kind !== 'universal') return draft;
    if (!universalSeen) {
      universalSeen = true;
      return draft;
    }
    if (draft.share) return draft;
    return { ...draft, kind: 'exclusive' as const };
  });

  const activeId =
    typeof value.activeId === 'string' &&
    normalized.some(draft => draft.id === value.activeId)
      ? value.activeId
      : normalized[0].id;

  return { activeId, drafts: normalized };
}

function readLegacyShare(): LegacyStoredShare | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_SHARE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isObject(parsed) ? (parsed as LegacyStoredShare) : null;
  } catch {
    return null;
  }
}

function migrateLegacyState(): DraftState {
  const legacyShare = readLegacyShare();
  const legacyLetter = readLegacyLetterDraft();
  const hasLegacy = Boolean(legacyShare || legacyLetter);
  const timestamp = nowIso();
  const syncedIds = readStringArray(legacyShare?.syncedIds);
  const code =
    typeof legacyShare?.code === 'string' ? legacyShare.code.trim() : '';
  const editToken =
    typeof legacyShare?.editToken === 'string'
      ? legacyShare.editToken.trim()
      : '';
  const expiresAt =
    typeof legacyShare?.expiresAt === 'string'
      ? legacyShare.expiresAt.trim()
      : '';
  const key = typeof legacyShare?.key === 'string' ? legacyShare.key : '';
  const letterFingerprint =
    typeof legacyShare?.letterFingerprint === 'string'
      ? legacyShare.letterFingerprint
      : undefined;
  const hasShare = Boolean(code && editToken && expiresAt);

  const draft: Draft = {
    id: hasLegacy ? LEGACY_DRAFT_ID : makeId(),
    kind: hasLegacy ? 'universal' : 'exclusive',
    note: hasLegacy ? '旧版分享' : '',
    letter: legacyLetter,
    photoIds: syncedIds,
    share: hasShare
      ? {
          code,
          editToken,
          key,
          createdAt: timestamp,
          expiresAt,
          photoCount: syncedIds.length,
          hasLetter: Boolean(letterFingerprint) || Boolean(legacyLetter),
          letterFingerprint,
          syncedIds,
        }
      : null,
    status: 'draft',
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const normalized = withDerivedStatus(draft);
  return {
    activeId: normalized.id,
    drafts: [normalized],
  };
}

export function loadDraftState(): DraftState {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      const normalized = normalizeState(parsed);
      if (normalized) return normalized;
    }
  } catch {
    // 损坏时回退到旧数据迁移或空作品
  }

  const migrated = migrateLegacyState();
  saveDraftState(migrated);
  return migrated;
}

export function saveDraftState(state: DraftState): void {
  try {
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 本地作品写入失败不影响当前编辑
  }
  const letters: Record<string, LetterContent> = {};
  for (const draft of state.drafts) {
    if (draft.letter) letters[draft.id] = draft.letter;
  }
  saveLetterDrafts(letters);
}

export function getActiveDraft(state: DraftState): Draft | null {
  return (
    state.drafts.find(draft => draft.id === state.activeId) ??
    state.drafts[0] ??
    null
  );
}

export function updateDraft(
  state: DraftState,
  draftId: string,
  updater: (draft: Draft) => Draft,
): DraftState {
  const drafts = state.drafts.map(draft => {
    if (draft.id !== draftId) return draft;
    const next = updater(draft);
    return withDerivedStatus({ ...next, id: draft.id, updatedAt: nowIso() });
  });
  return { ...state, drafts };
}

export function createDraft(
  state: DraftState,
  kind: DraftKind,
): { ok: true; state: DraftState; draft: Draft; switched: boolean } | {
  ok: false;
  message: string;
} {
  if (kind === 'universal') {
    const existing = state.drafts.find(draft => draft.kind === 'universal');
    if (existing) {
      return {
        ok: true,
        state: { ...state, activeId: existing.id },
        draft: existing,
        switched: true,
      };
    }
  }

  if (kind === 'exclusive') {
    const count = state.drafts.filter(
      draft => draft.kind === 'exclusive',
    ).length;
    if (count >= MAX_EXCLUSIVE_DRAFTS) {
      return {
        ok: false,
        message: `最多保留 ${MAX_EXCLUSIVE_DRAFTS} 条专属作品，请先删除旧记录。`,
      };
    }
  }

  const draft = makeEmptyDraft(kind);
  return {
    ok: true,
    state: { activeId: draft.id, drafts: [...state.drafts, draft] },
    draft,
    switched: false,
  };
}

export function changeDraftKind(
  state: DraftState,
  draftId: string,
  kind: DraftKind,
): { ok: true; state: DraftState; switched: boolean } | {
  ok: false;
  message: string;
} {
  const current = state.drafts.find(draft => draft.id === draftId);
  if (!current) return { ok: false, message: '作品不存在。' };
  if (current.share) {
    return { ok: false, message: '已经生成链接的作品不能修改分享类型。' };
  }
  if (current.kind === kind) {
    return { ok: true, state, switched: false };
  }

  if (kind === 'universal') {
    const existing = state.drafts.find(
      draft => draft.kind === 'universal' && draft.id !== draftId,
    );
    if (existing) {
      return {
        ok: true,
        state: { ...state, activeId: existing.id },
        switched: true,
      };
    }
  } else {
    const count = state.drafts.filter(
      draft => draft.kind === 'exclusive' && draft.id !== draftId,
    ).length;
    if (count >= MAX_EXCLUSIVE_DRAFTS) {
      return {
        ok: false,
        message: `最多保留 ${MAX_EXCLUSIVE_DRAFTS} 条专属作品，请先删除旧记录。`,
      };
    }
  }

  return {
    ok: true,
    state: updateDraft(state, draftId, draft => ({ ...draft, kind })),
    switched: false,
  };
}

export function chooseNextDraftId(
  drafts: Draft[],
  removingId: string,
): string {
  const remaining = drafts.filter(draft => draft.id !== removingId);
  return remaining[0]?.id ?? '';
}
