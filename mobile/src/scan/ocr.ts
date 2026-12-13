import { registerPlugin } from "@capacitor/core";
import { isNative } from "../lib/platform";

interface ReceiptOcrPlugin {
  recognize(options: { image: string; devanagari?: boolean }): Promise<{ text: string }>;
}

const ReceiptOcr = registerPlugin<ReceiptOcrPlugin>("ReceiptOcr");

export const canReadBills = isNative;

/** Reads the text on a bill photo on the phone. Returns null in the browser or if reading fails. */
export async function readBillText(image: string, devanagari = false): Promise<string | null> {
  if (!isNative()) return null;
  try {
    const { text } = await ReceiptOcr.recognize({ image, devanagari });
    return text || null;
  } catch (e) {
    console.warn("Bill reading failed:", e);
    return null;
  }
}

/** Scales a photo down to at most `maxSide` px and re-encodes it as JPEG (about 200 KB for a bill). */
export function compressImage(dataUrl: string, maxSide = 1600, quality = 0.72): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(dataUrl);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
