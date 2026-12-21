import type { ProjectMediaType } from "../types/project";

export interface StoredProjectDraftMedia {
  uid: string;
  id: string;
  file?: File;
  existingSrc?: string;
  type: ProjectMediaType;
  caption: string;
}

export interface StoredProjectDraft {
  key: string;
  updatedAt: number;
  title: string;
  slug: string;
  slugTouched: boolean;
  subtitle: string;
  date: string;
  liveUrl: string;
  githubUrl: string;
  techStackText: string;
  shortDescription: string;
  isPrivate?: boolean;
  defaultIdx: number;
  media: StoredProjectDraftMedia[];
}

const DB_NAME = "portfolio-project-drafts";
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
    req.onerror = () =>
      reject(req.error ?? new Error("Failed to open project draft DB."));
  });
}

export async function loadProjectDraft(
  key: string
): Promise<StoredProjectDraft | null> {
  try {
    const db = await openDraftDb();
    return await new Promise<StoredProjectDraft | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        resolve((req.result as StoredProjectDraft | undefined) ?? null);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function saveProjectDraft(
  draft: StoredProjectDraft
): Promise<void> {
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

export async function deleteProjectDraft(key: string): Promise<void> {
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

export async function hasProjectDraft(key: string): Promise<boolean> {
  const draft = await loadProjectDraft(key);
  return draft !== null;
}
