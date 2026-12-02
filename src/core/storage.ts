/** IndexedDB の最小ラッパー（key-value） */
const DB_NAME = 'rimpocket';
const STORE = 'saves';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const storage = {
  get: (key: string) => tx<string | undefined>('readonly', (s) => s.get(key)),
  set: (key: string, value: string) => tx('readwrite', (s) => s.put(value, key)).then(() => undefined),
  remove: (key: string) => tx('readwrite', (s) => s.delete(key)).then(() => undefined),
};
