const DB_NAME = 'hodory_attachments_db';
const STORE_NAME = 'day_photos';

function openAttachmentsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB غير مدعوم'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('تعذّر فتح قاعدة المرفقات'));
  });
}

interface StoredPhotoRecord {
  dataUrl: string;
  name: string;
  savedAt: string;
}

/**
 * Compresses an image File via canvas (max 1280px, JPEG 0.78) so phone photos
 * stay lightweight (~100-180 KB) and fast 100% offline.
 */
function compressImageToDataUrl(file: File, maxDim = 1280, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذّر قراءة الصورة'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(rawUrl);
        }
      };
      img.onerror = () => reject(new Error('الملف ليس صورة صالحة'));
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function saveDayAttachment(
  dateIso: string,
  file: File
): Promise<{ name: string; dataUrl: string }> {
  const dataUrl = await compressImageToDataUrl(file);
  const db = await openAttachmentsDb();
  const record: StoredPhotoRecord = {
    dataUrl,
    name: file.name || `photo-${dateIso}.jpg`,
    savedAt: new Date().toISOString(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record, dateIso);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذّر حفظ الصورة'));
  });

  return { name: record.name, dataUrl: record.dataUrl };
}

export async function loadDayAttachment(dateIso: string): Promise<StoredPhotoRecord | null> {
  try {
    const db = await openAttachmentsDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(dateIso);
      req.onsuccess = () => resolve((req.result as StoredPhotoRecord) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteDayAttachment(dateIso: string): Promise<void> {
  try {
    const db = await openAttachmentsDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(dateIso);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}
