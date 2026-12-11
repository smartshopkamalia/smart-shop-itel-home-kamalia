/**
 * Validates and sanitizes product photo URLs / Data URLs.
 * Rejects executable schemes (javascript:, vbscript:, data:text/html) while allowing
 * safe http(s) URLs and standard raster data:image/* URLs.
 */
export function sanitizeProductImageUrl(raw?: string | null): string {
  const val = (raw || '').trim();
  if (!val) return '';
  const lower = val.toLowerCase();
  if (lower.startsWith('data:image/png;base64,') || lower.startsWith('data:image/jpeg;base64,') || lower.startsWith('data:image/webp;base64,') || lower.startsWith('data:image/jpg;base64,')) {
    return val;
  }
  if (lower.startsWith('https://') || lower.startsWith('http://') || val.startsWith('/')) {
    return val;
  }
  return '';
}

/**
 * Compresses a selected image File into a compact JPEG Data URL (max 340px)
 * suitable for localStorage, Firestore document budgets, and high-DPI catalog PDF printing.
 */
export async function compressProductPhotoFile(file: File, maxDimension = 340, quality = 0.76): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPG, WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Empty image data.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
