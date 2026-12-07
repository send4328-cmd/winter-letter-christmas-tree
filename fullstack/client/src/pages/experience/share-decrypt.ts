import { logger } from '@lark-apaas/client-toolkit/logger';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';

import {
  type LetterContent,
} from '@shared/api.interface';

import { isLetterContent } from './letter-defaults';
import { decryptPhotoData, decryptShareBytes } from './share-crypto';
import type { AlbumPhoto } from './types';

interface CipherPhoto {
  id: string;
  url: string;
}

async function downloadCiphertext(
  url: string,
  kind = '照片',
): Promise<Uint8Array> {
  try {
    const absoluteUrl = new URL(url, window.location.origin).toString();
    // download_url 是 /spark/... 根路径，不能被 CLIENT_BASE_PATH 再拼一次
    const response = await axiosForBackend.get<ArrayBuffer>(absoluteUrl, {
      responseType: 'arraybuffer',
      baseURL: '',
      timeout: 15000,
      headers: { Accept: 'application/octet-stream' },
    });
    if (response.status === 403) {
      throw new Error(`${kind}读取被拒绝`);
    }
    const contentType = String(response.headers['content-type'] || '');
    if (contentType.includes('text/html')) {
      throw new Error(`${kind}密文下载失败：拿到了网页而不是文件`);
    }
    const bytes = new Uint8Array(response.data);
    if (bytes.byteLength === 0) {
      throw new Error(`${kind}密文为空`);
    }
    return bytes;
  } catch (error) {
    logger.error(`分享${kind}密文下载失败`, error);
    throw error;
  }
}

export async function decryptShareLetter(
  letter: { url: string },
  shareKey: string,
): Promise<LetterContent> {
  const ciphertext = await downloadCiphertext(letter.url, '信件');
  const plain = await decryptShareBytes(ciphertext, shareKey);
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(plain));
  } catch (error) {
    logger.error('分享信件解密后解析失败', error);
    throw new Error('信件内容解析失败');
  }
  if (!isLetterContent(parsed)) {
    throw new Error('信件内容格式不正确');
  }
  return parsed;
}

function readImageSize(
  url: string,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      resolve({
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
    };
    image.onerror = () => reject(new Error('照片解密后无法读取'));
    image.src = url;
  });
}

export async function decryptSharePhotos(
  photos: CipherPhoto[],
  shareKey: string,
): Promise<AlbumPhoto[]> {
  const createdUrls: string[] = [];
  const decrypted: AlbumPhoto[] = [];

  try {
    for (const photo of photos) {
      const ciphertext = await downloadCiphertext(photo.url);
      const blob = await decryptPhotoData(ciphertext, shareKey);
      const url = URL.createObjectURL(blob);
      createdUrls.push(url);
      const size = await readImageSize(url);
      decrypted.push({
        id: photo.id,
        url,
        width: size.width,
        height: size.height,
      });
    }
    return decrypted;
  } catch (error) {
    logger.error('分享照片解密失败', error);
    createdUrls.forEach(url => URL.revokeObjectURL(url));
    throw error;
  }
}
