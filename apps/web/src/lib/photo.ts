import { PHOTO_MAX_BYTES, PHOTO_MAX_SIDE } from '@jcoms/domain';
import { ApiError } from '@/lib/api';

/**
 * Item photos (ORD-2, D32): shrunk here to at most 1600 px on the long side as a JPEG of about
 * 300 KB, then sent to the shop PC straight away, while the rest of the order is typed.
 */

/** The size to draw a photo at: the long side at most `max`, never enlarged. */
export function fitWithin(width: number, height: number, max = PHOTO_MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** A photo from the camera or the library, shrunk to a JPEG. Upright, whichever way the iPad was held. */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new ApiError(0, 'not_a_photo', "This photo can't be read. Take it again, or pick another.");
  }
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  for (const quality of [0.82, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= PHOTO_MAX_BYTES) return blob;
  }
  throw new ApiError(0, 'too_big', 'This photo is too large. Take it again a little further away.');
}

/** Sends a shrunk photo; the answer is its id, which the order's save then uses. */
export async function sendPhoto(photo: Blob): Promise<number> {
  let response: Response;
  try {
    response = await fetch('/api/v1/photos', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'image/jpeg' }, body: photo });
  } catch {
    throw new ApiError(0, 'offline', "Can't reach the shop PC. Add the photo again when it's back.");
  }
  const data = (await response.json().catch(() => ({}))) as { photo?: { id: number }; error?: string; message?: string };
  if (!response.ok || !data.photo) throw new ApiError(response.status, data.error ?? 'error', data.message ?? 'The photo was not saved. Try again.');
  return data.photo.id;
}

export const photoUrl = (id: number) => `/api/v1/photos/${id}`;
