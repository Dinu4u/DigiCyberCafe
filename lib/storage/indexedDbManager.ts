export type CachedPhoto = {
  projectId: string;
  photoId: string;
  originalFilename: string;
  thumbnail: Blob;
  category: "Family" | "Other";
  clientOneSelected: boolean;
  clientTwoSelected: boolean;
};

type StudioProgress = { projectId: string; userName: string; lastActiveIndex: number; updatedAt: number };
type StudioSelection = { projectId: string; photoId: string; userName: string; selected: boolean; updatedAt: number };

const DB_NAME = "digicybercafe-studio";
const DB_VERSION = 2;
const PHOTO_STORE = "photos";
const PROGRESS_STORE = "progress";
const SELECTION_STORE = "selections";

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB is unavailable in this browser."));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PHOTO_STORE)) {
        const photos = db.createObjectStore(PHOTO_STORE, { keyPath: ["projectId", "photoId"] });
        photos.createIndex("projectId", "projectId");
      }
      if (!db.objectStoreNames.contains(PROGRESS_STORE)) {
        db.createObjectStore(PROGRESS_STORE, { keyPath: ["projectId", "userName"] });
      }
      if (!db.objectStoreNames.contains(SELECTION_STORE)) {
        db.createObjectStore(SELECTION_STORE, { keyPath: ["projectId", "photoId", "userName"] });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open studio storage."));
  });
}

function transact<T>(storeName: string, mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then((db) => new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const request = action(transaction.objectStore(storeName));
    let result: T;
    let hasResult = false;
    request.onsuccess = () => { result = request.result; hasResult = true; };
    request.onerror = () => reject(request.error ?? new Error("Studio storage request failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Studio storage transaction was aborted."));
    transaction.oncomplete = () => {
      db.close();
      if (hasResult) resolve(result);
      else reject(new Error("Studio storage transaction completed without a result."));
    };
  }));
}

export const indexedDbManager = {
  savePhoto(photo: CachedPhoto) {
    return transact(PHOTO_STORE, "readwrite", (store) => store.put(photo));
  },
  listPhotos(projectId: string): Promise<CachedPhoto[]> {
    return transact(PHOTO_STORE, "readonly", (store) => store.index("projectId").getAll(projectId));
  },
  saveLastActiveIndex(projectId: string, userName: string, lastActiveIndex: number): Promise<IDBValidKey> {
    const progress: StudioProgress = { projectId, userName, lastActiveIndex, updatedAt: Date.now() };
    return transact(PROGRESS_STORE, "readwrite", (store) => store.put(progress));
  },
  async getLastActiveIndex(projectId: string, userName: string): Promise<number> {
    const progress = await transact<StudioProgress | undefined>(PROGRESS_STORE, "readonly", (store) => store.get([projectId, userName]));
    return progress?.lastActiveIndex ?? 0;
  },
  saveSelection(projectId: string, photoId: string, userName: string, selected: boolean): Promise<IDBValidKey> {
    const selection: StudioSelection = { projectId, photoId, userName, selected, updatedAt: Date.now() };
    return transact(SELECTION_STORE, "readwrite", (store) => store.put(selection));
  },
};
