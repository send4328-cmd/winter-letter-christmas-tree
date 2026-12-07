export interface AlbumPhoto {
  id: string;
  url: string;
  width: number;
  height: number;
}

export interface StoredShare {
  code: string;
  editToken: string;
  expiresAt: string;
  key: string;
  syncedIds: string[];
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
  | { status: 'ready'; detail: { code: string; expiresAt: string; photos: AlbumPhoto[] } }
  | { status: 'notfound' }
  | { status: 'expired' }
  | { status: 'deleted' }
  | { status: 'incomplete' }
  | { status: 'decrypt-error' }
  | { status: 'legacy' }
  | { status: 'error'; message: string };
