export interface CompressedImageResult {
  base64: string;
  mimeType: string;
  previewUrl: string;
  sizeKb: number;
}

export function localIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function readRawAsBase64(file: Blob): Promise<CompressedImageResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Could not read image data URL'));
        return;
      }
      const header = dataUrl.slice(0, commaIdx);
      const mimeMatch = header.match(/data:([^;]+);base64/i);
      const mimeType = mimeMatch?.[1] || file.type || 'image/jpeg';
      const base64 = dataUrl.slice(commaIdx + 1);
      resolve({
        base64,
        mimeType,
        previewUrl: dataUrl,
        sizeKb: Math.max(1, Math.round((base64.length * 0.75) / 1024)),
      });
    };
    reader.onerror = () => reject(new Error('Failed reading image file'));
    reader.readAsDataURL(file);
  });
}

function loadBitmapOrImage(
  file: Blob
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width || 1280,
        height: img.naturalHeight || img.height || 720,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Image decode failed'));
    };
    img.src = objectUrl;
  });
}

/**
 * Resizes and compresses field photos client-side to <= maxDim px JPEG so large
 * smartphone camera shots stay fast and safely below serverless request caps.
 */
export async function compressImageFile(
  file: Blob,
  maxDim = 1280,
  quality = 0.82
): Promise<CompressedImageResult> {
  try {
    const loaded = await loadBitmapOrImage(file);
    try {
      const longestSide = Math.max(loaded.width, loaded.height, 1);
      const scale = longestSide > maxDim ? maxDim / longestSide : 1;
      const targetWidth = Math.max(1, Math.round(loaded.width * scale));
      const targetHeight = Math.max(1, Math.round(loaded.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return await readRawAsBase64(file);
      }

      loaded.draw(ctx, targetWidth, targetHeight);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) {
        return await readRawAsBase64(file);
      }
      const base64 = dataUrl.slice(commaIdx + 1);
      return {
        base64,
        mimeType: 'image/jpeg',
        previewUrl: dataUrl,
        sizeKb: Math.max(1, Math.round((base64.length * 0.75) / 1024)),
      };
    } finally {
      loaded.cleanup();
    }
  } catch {
    return await readRawAsBase64(file);
  }
}
