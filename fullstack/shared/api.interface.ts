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

export const LETTER_RECIPIENTS = ['self', 'friend', 'family', 'lover'] as const;
export type LetterRecipient = (typeof LETTER_RECIPIENTS)[number];

export const LETTER_RECIPIENT_LABELS: Record<LetterRecipient, string> = {
  self: '写给自己',
  friend: '写给朋友',
  family: '写给家人',
  lover: '写给爱人',
};

export const isLetterRecipient = (
  value: string,
): value is LetterRecipient =>
  (LETTER_RECIPIENTS as readonly string[]).includes(value);

export const LETTER_MAX_SALUTATION = 80;
export const LETTER_MAX_BODY = 4000;
export const LETTER_MAX_SIGNATURE = 80;
export const SHARE_MAX_LETTER_BYTES = 64 * 1024;

export interface LetterContent {
  recipient: LetterRecipient;
  salutation: string;
  body: string;
  signature: string;
}

export interface ShareLetterInput {
  url: string;
  bucketId?: string;
  filePath?: string;
}

export interface ShareLetter {
  url: string;
}

export interface CreateShareRequest {
  encryptionVersion: typeof SHARE_ENCRYPTION_VERSION;
  photos: SharePhotoInput[];
  letter?: ShareLetterInput | null;
}

export interface UpdateShareRequest {
  editToken: string;
  encryptionVersion: typeof SHARE_ENCRYPTION_VERSION;
  photos: SharePhotoInput[];
  letter?: ShareLetterInput | null;
}

export interface ShareActiveDetail {
  state: 'active';
  code: string;
  expiresAt: string;
  encrypted: boolean;
  photos: SharePhoto[];
  letter?: ShareLetter;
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
export const SHARE_EMPTY_CONTENT_MESSAGE =
  '请先上传照片，或者写一封信，再分享这份冬日的温暖吧。';
