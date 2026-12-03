import type { ImportedMeshData } from '../../types/cad';

const DB_NAME = '18cubed_cad_cache';
const STORE_NAME = 'meshes';
const DB_VERSION = 1;

// In-memory fast cache synchronized with IndexedDB for zero-latency renders
const memoryCache = new Map<string, ImportedMeshData>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveMeshToCache(data: ImportedMeshData): Promise<void> {
  memoryCache.set(data.id, data);
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(data);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getMeshFromMemory(id: string): ImportedMeshData | undefined {
  return memoryCache.get(id);
}

export async function loadMeshFromCache(id: string): Promise<ImportedMeshData | null> {
  const mem = memoryCache.get(id);
  if (mem) return mem;
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const result = req.result as ImportedMeshData | undefined;
        if (result) {
          memoryCache.set(id, result);
          resolve(result);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listCachedMeshes(): Promise<ImportedMeshData[]> {
  const db = await openDb();
  if (!db) return Array.from(memoryCache.values());
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result as ImportedMeshData[]) ?? [];
        for (const item of items) memoryCache.set(item.id, item);
        resolve(items);
      };
      req.onerror = () => resolve(Array.from(memoryCache.values()));
    } catch {
      resolve(Array.from(memoryCache.values()));
    }
  });
}
