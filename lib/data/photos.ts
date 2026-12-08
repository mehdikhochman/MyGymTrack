import { store, uid } from '@/lib/db';
import type { PhotoCategory, ProgressPhoto } from '@/lib/db/types';

// Progress photos live in IndexedDB as Blobs. Before saving, images are redrawn on a canvas:
// this resizes them (smaller backups, less storage) and drops EXIF metadata such as GPS location and camera details.

export const MAX_SIDE = 1600;
export const QUALITY = 0.82;

export class QuotaError extends Error {}
export class InvalidImageError extends Error {}

export function scaledSize(width: number, height: number, max = MAX_SIDE) {
  const ratio = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

export async function compressImage(file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  if (!file.type.startsWith('image/')) throw new InvalidImageError();
  let bitmap: ImageBitmap;
  try {
    // Applies the EXIF orientation, then the pixels are copied without any metadata.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new InvalidImageError();
  }
  const { width, height } = scaledSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  if (!blob) throw new InvalidImageError();
  return { blob, width, height };
}

const isQuota = (e: unknown) =>
  e instanceof DOMException && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  || (e instanceof Error && /quota/i.test(`${e.name} ${e.message}`));

export async function addPhoto(file: Blob, meta: { date: string; category: PhotoCategory; notes?: string }) {
  const { blob, width, height } = await compressImage(file);
  const photo: ProgressPhoto = { id: uid(), blob, mime: 'image/jpeg', width, height, ...meta };
  try {
    await store().photos.put(photo);
  } catch (e) {
    if (isQuota(e)) throw new QuotaError();
    throw e;
  }
  return photo.id;
}

export async function updatePhoto(id: string, patch: Partial<Pick<ProgressPhoto, 'date' | 'category' | 'notes'>>) {
  const s = store();
  const p = await s.photos.get(id);
  if (p) await s.photos.put({ ...p, ...patch });
}

export const deletePhoto = (id: string) => store().photos.delete(id);
