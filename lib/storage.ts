import { CertificateRecord, ProcessedFileItem } from "@/types/certificate";

const DB_NAME = "certscan_db_v1";
const DB_VERSION = 1;
const STORE_STATE = "app_state";
const STORE_FILES = "pdf_blobs";
const STATE_KEY = "session";

export interface PersistedSessionState {
  records: CertificateRecord[];
  files: ProcessedFileItem[];
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE);
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB"));
  });
}

export async function saveSessionState(state: PersistedSessionState): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, "readwrite");
      tx.objectStore(STORE_STATE).put(state, STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback to localStorage for records/metadata if IndexedDB fails
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }
}

export async function loadSessionState(): Promise<PersistedSessionState | null> {
  try {
    const db = await openDatabase();
    const result = await new Promise<PersistedSessionState | null>((resolve, reject) => {
      const tx = db.transaction(STORE_STATE, "readonly");
      const req = tx.objectStore(STORE_STATE).get(STATE_KEY);
      req.onsuccess = () => resolve((req.result as PersistedSessionState) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      return raw ? (JSON.parse(raw) as PersistedSessionState) : null;
    } catch {
      return null;
    }
  }
}

export type SaveFileResult = "ok" | "full" | "failed";

async function runFileStore<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest
): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, mode);
      const req = operation(tx.objectStore(STORE_FILES));
      tx.oncomplete = () => resolve(req.result as T);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Keeps the original, unchanged PDF for viewing, re-processing and download. */
export async function savePdfBlob(fileId: string, blob: Blob): Promise<SaveFileResult> {
  try {
    await runFileStore("readwrite", (store) => store.put(blob, fileId));
    return "ok";
  } catch (err) {
    return (err as DOMException | null)?.name === "QuotaExceededError" ? "full" : "failed";
  }
}

export async function loadPdfBlob(fileId: string): Promise<Blob | null> {
  try {
    // Sessions saved by earlier versions hold an ArrayBuffer.
    const stored = await runFileStore<Blob | ArrayBuffer | undefined>("readonly", (store) =>
      store.get(fileId)
    );
    if (!stored) return null;
    return stored instanceof Blob ? stored : new Blob([stored], { type: "application/pdf" });
  } catch {
    return null;
  }
}

export async function loadPdfBuffer(fileId: string): Promise<ArrayBuffer | null> {
  const blob = await loadPdfBlob(fileId);
  return blob ? blob.arrayBuffer() : null;
}

export async function listStoredFileIds(): Promise<Set<string>> {
  try {
    const keys = await runFileStore<IDBValidKey[]>("readonly", (store) => store.getAllKeys());
    return new Set(keys.map(String));
  } catch {
    return new Set();
  }
}

export async function deletePdf(fileId: string): Promise<void> {
  try {
    await runFileStore("readwrite", (store) => store.delete(fileId));
  } catch {
    // Nothing to clean up if storage is unavailable
  }
}

export async function clearAllSessionData(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_STATE, STORE_FILES], "readwrite");
      tx.objectStore(STORE_STATE).clear();
      tx.objectStore(STORE_FILES).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback
  }
  try {
    localStorage.removeItem(STATE_KEY);
  } catch {
    // Ignore
  }
}
