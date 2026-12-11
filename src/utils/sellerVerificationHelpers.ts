import { DeviceItem, SellerVerificationRecord } from '../types/inventory';

/**
 * Compresses an uploaded/camera image file on a canvas so it can safely sync
 * inside Firestore records & collection bundles without exceeding the 1 MiB doc cap.
 * Target: max 520px dimension, JPEG quality 0.58 (~12-30 KB per photo).
 */
export async function compressVerificationPhoto(
  file: File,
  maxDimension = 520,
  quality = 0.58
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Empty image data.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid or unsupported image file.'));
      img.onload = () => {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        const scale = Math.min(1, maxDimension / Math.max(width, height));
        const targetWidth = Math.max(1, Math.round(width * scale));
        const targetHeight = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        try {
          const compressed = canvas.toDataURL('image/jpeg', quality);
          resolve(compressed);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function formatApproxPhotoKb(dataUrl?: string): string {
  if (!dataUrl) return '0 KB';
  const approxBytes = Math.round((dataUrl.length * 3) / 4);
  return `${Math.max(1, Math.round(approxBytes / 1024))} KB`;
}

export function buildDefaultTradeInAffidavitText(params: {
  shopName?: string;
  sellerName?: string;
  sellerCnic?: string;
  sellerPhone?: string;
  brand?: string;
  modelName?: string;
  imei1?: string;
  tradeInValue?: number;
  currencySymbol?: string;
  mode?: 'trade_in' | 'used_purchase';
}): string {
  const shop = params.shopName?.trim() || 'the Store';
  const seller = params.sellerName?.trim() || 'the undersigned seller';
  const cnic = params.sellerCnic?.trim() || 'provided on CNIC copy';
  const phone = params.sellerPhone?.trim() || 'on record';
  const deviceLabel =
    `${params.brand?.trim() || ''} ${params.modelName?.trim() || ''}`.trim() || 'the device';
  const imei = params.imei1?.trim() || 'recorded IMEI/Serial';
  const sym = params.currencySymbol || 'Rs.';
  const isUsedPurchase = params.mode === 'used_purchase';
  const valText =
    params.tradeInValue && params.tradeInValue > 0
      ? `${sym}${params.tradeInValue.toLocaleString()}`
      : isUsedPurchase
      ? 'the agreed purchase price'
      : 'the agreed trade-in value';

  if (isUsedPurchase) {
    return `I, ${seller} (CNIC: ${cnic}, Phone: ${phone}), hereby declare and confirm that I am the lawful and sole owner of ${deviceLabel} (IMEI/Serial: ${imei}) sold to ${shop} for ${valText}. I certify that this device is NOT stolen, lost, financed/locked, or subject to any legal dispute, and I accept full legal responsibility for its ownership prior to today's date.`;
  }

  return `I, ${seller} (CNIC: ${cnic}, Phone: ${phone}), hereby declare and confirm that I am the lawful and sole owner of ${deviceLabel} (IMEI/Serial: ${imei}) handed over to ${shop} under Trade-In / Exchange for ${valText}. I certify that this device is NOT stolen, lost, financed/locked, or subject to any legal dispute, and I accept full legal responsibility for its ownership prior to today's date.`;
}

export function buildDefaultUsedPurchaseAffidavitText(params: {
  shopName?: string;
  sellerName?: string;
  sellerCnic?: string;
  sellerPhone?: string;
  brand?: string;
  modelName?: string;
  imei1?: string;
  purchasePrice?: number;
  currencySymbol?: string;
}): string {
  return buildDefaultTradeInAffidavitText({
    ...params,
    tradeInValue: params.purchasePrice,
    mode: 'used_purchase'
  });
}

export function hasSellerVerificationData(device?: DeviceItem | null): boolean {
  if (!device) return false;
  const sv: SellerVerificationRecord | undefined = device.sellerVerification;
  return Boolean(
    sv &&
      (sv.sellerName ||
        sv.sellerCnic ||
        sv.sellerPhone ||
        sv.cnicFrontPhoto ||
        sv.cnicBackPhoto ||
        sv.customerPhoto ||
        sv.affidavitConfirmed ||
        sv.affidavitSignedName)
  ) || Boolean(device.sellerCnic || device.isTradeIn || device.tradeInCustomerName);
}

export function countSellerVerificationPhotos(sv?: SellerVerificationRecord | null): number {
  if (!sv) return 0;
  return (
    (sv.cnicFrontPhoto ? 1 : 0) +
    (sv.cnicBackPhoto ? 1 : 0) +
    (sv.customerPhoto ? 1 : 0)
  );
}
