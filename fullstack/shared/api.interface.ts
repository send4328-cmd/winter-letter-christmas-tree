/* 前后端共享的类型写在这里 */

export const SHARE_ENCRYPTION_VERSION = 1;

export interface SharePhotoInput {
  url: string;
  bucketId?: string;
  filePath?: string;
}

export interface SharePhoto {
  id: string;
  url: string;
}

export interface CreateShareRequest {
  encryptionVersion: typeof SHARE_ENCRYPTION_VERSION;
  photos: SharePhotoInput[];
}

export interface UpdateShareRequest {
  editToken: string;
  encryptionVersion: typeof SHARE_ENCRYPTION_VERSION;
  photos: SharePhotoInput[];
}

export interface ShareActiveDetail {
  state: 'active';
  code: string;
  expiresAt: string;
  encrypted: boolean;
  photos: SharePhoto[];
}

export interface ShareDeletedDetail {
  state: 'deleted';
  code: string;
}

export type ShareDetail = ShareActiveDetail | ShareDeletedDetail;

export interface CreateShareResponse extends ShareActiveDetail {
  editToken: string;
}

export interface DeleteShareRequest {
  editToken: string;
}

export interface DeleteShareResponse {
  deleted: true;
}

export const SHARE_MAX_PHOTOS = 10;
export const SHARE_MAX_FILE_BYTES = 15 * 1024 * 1024;
export const SHARE_TTL_DAYS = 7;
