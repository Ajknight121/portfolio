import type { ArtMediaType } from "../types/art";

export interface StoredDraftVersion {
  uid: string;
  id: string;
  file?: File;
  existingSrc?: string;
  type: ArtMediaType;
  label: string;
  caption: string;
  date: string;
  modifiedDate?: string;
}

export interface StoredArtDraft {
  key: string;
  updatedAt: number;
  title: string;
  slug: string;
  slugTouched: boolean;
  startDate: string;
  startDateTouched: boolean;
  endDate: string;
  endDateTouched: boolean;
  tagsText: string;
  note: string;
  isPrivate?: boolean;
  defaultIdx: number;
  versions: StoredDraftVersion[];
}

const DB_NAME = "portfolio-art-drafts";
const DB_VERSION = 1;
const STORE_NAME = "drafts";

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open draft DB."));
  });
}

export async function loadArtDraft(key: string): Promise<StoredArtDraft | null> {
  try {
    const db = await openDraftDb();
    return await new Promise<StoredArtDraft | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        resolve((req.result as StoredArtDraft | undefined) ?? null);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function saveArtDraft(draft: StoredArtDraft): Promise<void> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(draft);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Ignore storage quota / private mode errors without breaking the form
  }
}

export async function deleteArtDraft(key: string): Promise<void> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Ignore cleanup errors
  }
}

export async function hasArtDraft(key: string): Promise<boolean> {
  const draft = await loadArtDraft(key);
  return draft !== null;
}
