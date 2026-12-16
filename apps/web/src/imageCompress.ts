// Nen anh tren trinh duyet truoc khi tai len: ve lai qua canvas (bo EXIF / GPS), xuat WebP, giam chat luong den khi <= maxBytes
export const MAX_IMAGE_BYTES = 500 * 1024;

export async function compressImage(file: File, maxSide = 800, maxBytes = MAX_IMAGE_BYTES): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Chỉ nhận ảnh JPG, PNG hoặc WebP.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  for (let q = 0.85; q >= 0.5; q -= 0.05) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/webp', q));
    if (blob && blob.size <= maxBytes) return blob;
  }
  throw new Error('Ảnh quá lớn, không nén được xuống dưới 500 KB. Hãy chọn ảnh khác.');
}
