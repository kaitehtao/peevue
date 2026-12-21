import type { BathroomInput, VenueInput } from "./community";
export type LocalDraft = {
  venue: VenueInput;
  venueId: string;
  bathroom: BathroomInput;
  bathroomId: string;
  rating: string;
  files: File[];
  facts?: Record<string,string>;
  categories?: string[];
  captions: string[];
  facilityNote: string;
  body: string;
  visited: string;
  id: string;
  receipt: string;
  saved: number;
};
export async function draftStore(
  key: string,
  value?: LocalDraft | null,
): Promise<LocalDraft | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("peevue-reviews", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("drafts");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("drafts", "readwrite"),
        store = tx.objectStore("drafts");
      let result: LocalDraft | undefined;
      if (value === null) store.delete(key);
      else if (value) store.put(value, key);
      else {
        const request = store.get(key);
        request.onsuccess = () => {
          const row = request.result;
          if (row?.saved > Date.now() - 604800000) result = row;
          else store.delete(key);
        };
      }
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
