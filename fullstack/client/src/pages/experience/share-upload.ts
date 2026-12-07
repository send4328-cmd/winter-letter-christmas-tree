import { getDataloom } from '@lark-apaas/client-toolkit/dataloom';
import { getDefaultBucketId } from '@lark-apaas/client-toolkit/tools/storage';

import {
  SHARE_MAX_LETTER_BYTES,
  type LetterContent,
  type ShareLetterInput,
} from '@shared/api.interface';

import {
  encryptPhotoData,
  encryptShareBytes,
  randomCipherName,
} from './share-crypto';
import type { AlbumPhoto, UploadedPhoto } from './types';

let uploadQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = uploadQueue.then(task, task);
  uploadQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export function uploadAlbumPhoto(
  photo: AlbumPhoto,
  shareKey: string,
): Promise<UploadedPhoto> {
  return enqueue(async () => {
    const encrypted = await encryptPhotoData(photo.url, shareKey);
    const buffer = new ArrayBuffer(encrypted.byteLength);
    new Uint8Array(buffer).set(encrypted);

    const dataloom = await getDataloom();
    const bucket = dataloom.storage.from(getDefaultBucketId());
    const file = new File([buffer], randomCipherName(), {
      type: 'application/octet-stream',
    });
    const { data, error } = await bucket.uploadFile(file, {
      contentType: 'application/octet-stream',
    });
    if (error) {
      throw new Error(error.message || '照片加密上传失败');
    }
    if (!data) {
      throw new Error('照片加密上传失败，请稍后重试');
    }
    await new Promise(resolve => {
      window.setTimeout(resolve, 220);
    });
    return {
      url: data.download_url,
      key: shareKey,
      bucketId: data.bucket_id,
      filePath: data.file_path,
    };
  });
}

export function uploadShareLetter(
  letter: LetterContent,
  shareKey: string,
): Promise<ShareLetterInput> {
  return enqueue(async () => {
    const plain = new TextEncoder().encode(JSON.stringify(letter));
    if (plain.byteLength > SHARE_MAX_LETTER_BYTES) {
      throw new Error('这封信太长了，请精简正文后再试');
    }
    const encrypted = await encryptShareBytes(plain, shareKey);
    const buffer = new ArrayBuffer(encrypted.byteLength);
    new Uint8Array(buffer).set(encrypted);

    const dataloom = await getDataloom();
    const bucket = dataloom.storage.from(getDefaultBucketId());
    const file = new File([buffer], randomCipherName(), {
      type: 'application/octet-stream',
    });
    const { data, error } = await bucket.uploadFile(file, {
      contentType: 'application/octet-stream',
    });
    if (error) {
      throw new Error(error.message || '信件加密上传失败');
    }
    if (!data) {
      throw new Error('信件加密上传失败，请稍后重试');
    }
    await new Promise(resolve => {
      window.setTimeout(resolve, 220);
    });
    return {
      url: data.download_url,
      bucketId: data.bucket_id,
      filePath: data.file_path,
    };
  });
}
