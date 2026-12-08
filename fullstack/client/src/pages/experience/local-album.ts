import type { AlbumPhoto } from './types';

const DB_NAME = 'noel-album';
const DB_VERSION = 2;
const STORE = 'photos';
const DRAFT_INDEX = 'draftId';

interface AlbumRecord extends AlbumPhoto {
  draftId?: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      let store: IDBObjectStore;
      if (!db.objectStoreNames.contains(STORE)) {
        store = db.createObjectStore(STORE, { keyPath: 'id' });
      } else {
        store = request.transaction!.objectStore(STORE);
      }
      if (!store.indexNames.contains(DRAFT_INDEX)) {
        store.createIndex(DRAFT_INDEX, 'draftId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function readAll(store: IDBObjectStore): Promise<AlbumRecord[]> {
  return new Promise((resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve((request.result || []) as AlbumRecord[]);
    request.onerror = () => reject(request.error);
  });
}

export async function loadDraftPhotos(
  draftId: string,
  orderedIds: string[] = [],
): Promise<AlbumPhoto[]> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE, 'readonly');
    const store = tx.objectStore(STORE);
    const records = await readAll(store);
    const byId = new Map(records.map(record => [String(record.id), record]));
    const ordered = orderedIds
      .map(id => byId.get(id))
      .filter((record): record is AlbumRecord => Boolean(record));
    const claimed = new Set(ordered.map(record => String(record.id)));
    const remaining = records
      .filter(
        record =>
          !claimed.has(String(record.id)) && record.draftId === draftId,
      )
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
    return [...ordered, ...remaining].map(record => ({
      id: String(record.id),
      url: String(record.url || ''),
      width: Number(record.width) || 4,
      height: Number(record.height) || 3,
    })).filter(photo => photo.url);
  } finally {
    db.close();
  }
}

export async function adoptOrphanPhotos(draftId: string): Promise<void> {
  if (!draftId) return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const request = store.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const record = cursor.value as AlbumRecord;
        if (!record.draftId || record.draftId === 'default') {
          cursor.update({ ...record, draftId });
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function deleteLocalPhotos(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const id of ids) store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
