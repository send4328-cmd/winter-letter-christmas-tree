import type { LetterContent } from '@shared/api.interface';

export interface AlbumPhoto {
  id: string;
  url: string;
  width: number;
  height: number;
}

export type DraftKind = 'exclusive' | 'universal';
export type DraftStatus = 'draft' | 'active' | 'expired' | 'revoked';

export interface DraftShare {
  code: string;
  editToken: string;
  key: string;
  createdAt: string;
  expiresAt: string;
  photoCount: number;
  hasLetter: boolean;
  letterFingerprint?: string;
  syncedIds?: string[];
}

export interface Draft {
  id: string;
  kind: DraftKind;
  note: string;
  letter: LetterContent | null;
  photoIds: string[];
  share: DraftShare | null;
  status: DraftStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DraftState {
  activeId: string;
  drafts: Draft[];
}

export interface UploadedPhoto {
  url: string;
  key: string;
  bucketId?: string;
  filePath?: string;
}

export type ShareViewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | {
      status: 'ready';
      detail: {
        code: string;
        expiresAt: string;
        photos: AlbumPhoto[];
        letter?: LetterContent;
      };
    }
  | { status: 'notfound' }
  | { status: 'expired' }
  | { status: 'deleted' }
  | { status: 'incomplete' }
  | { status: 'decrypt-error' }
  | { status: 'legacy' }
  | { status: 'error'; message: string };
