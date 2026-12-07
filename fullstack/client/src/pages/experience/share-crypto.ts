const KEY_BYTES = 32;
const IV_BYTES = 12;
const CIPHER_VERSION = 1;
const GCM_TAG_BYTES = 16;
const AAD = new TextEncoder().encode('noel-share-v1');
const SHARE_KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function hasWebCrypto(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.crypto !== 'undefined' &&
    typeof window.crypto.subtle !== 'undefined'
  );
}

function requireWebCrypto(): void {
  if (!hasWebCrypto()) {
    throw new Error('当前浏览器不支持照片加密，暂时无法生成分享链接');
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return window
    .btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

function base64UrlToBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const binary = window.atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function isValidShareKey(value: string): boolean {
  if (!SHARE_KEY_PATTERN.test(value)) return false;
  try {
    return base64UrlToBytes(value).length === KEY_BYTES;
  } catch {
    return false;
  }
}

export async function generateShareKey(): Promise<string> {
  requireWebCrypto();
  const key = await window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  );
  const raw = new Uint8Array(await window.crypto.subtle.exportKey('raw', key));
  return bytesToBase64Url(raw);
}

async function importShareKey(key: string): Promise<CryptoKey> {
  requireWebCrypto();
  if (!isValidShareKey(key)) {
    throw new Error('分享密钥格式不正确');
  }
  return window.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(base64UrlToBytes(key)),
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  );
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) throw new Error('照片数据格式不正确');
  const binary = window.atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export async function encryptShareBytes(
  plain: Uint8Array,
  shareKey: string,
): Promise<Uint8Array> {
  const key = await importShareKey(shareKey);
  const iv = window.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const cipher = new Uint8Array(
    await window.crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(AAD),
      },
      key,
      toArrayBuffer(plain),
    ),
  );
  const payload = new Uint8Array(1 + IV_BYTES + cipher.length);
  payload[0] = CIPHER_VERSION;
  payload.set(iv, 1);
  payload.set(cipher, 1 + IV_BYTES);
  return payload;
}

export async function decryptShareBytes(
  payload: Uint8Array,
  shareKey: string,
): Promise<Uint8Array> {
  if (payload.length < 1 + IV_BYTES + GCM_TAG_BYTES) {
    throw new Error('密文格式不正确');
  }
  if (payload[0] !== CIPHER_VERSION) {
    throw new Error('不支持的密文版本');
  }
  const key = await importShareKey(shareKey);
  const iv = payload.slice(1, 1 + IV_BYTES);
  const cipher = payload.slice(1 + IV_BYTES);
  const plain = await window.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(AAD),
    },
    key,
    toArrayBuffer(cipher),
  );
  return new Uint8Array(plain);
}

export async function encryptPhotoData(
  dataUrl: string,
  shareKey: string,
): Promise<Uint8Array> {
  return encryptShareBytes(dataUrlToBytes(dataUrl), shareKey);
}

export async function decryptPhotoData(
  payload: Uint8Array,
  shareKey: string,
): Promise<Blob> {
  const plain = await decryptShareBytes(payload, shareKey);
  const buffer = new ArrayBuffer(plain.byteLength);
  new Uint8Array(buffer).set(plain);
  return new Blob([buffer], { type: 'image/jpeg' });
}

export function randomCipherName(): string {
  requireWebCrypto();
  return bytesToBase64Url(
    window.crypto.getRandomValues(new Uint8Array(18)),
  );
}
