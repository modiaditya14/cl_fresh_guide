/** Browser code for attaching pictures, shared by /contribute/ and /events/add/. */

/** The file's bytes as base64 text, which is how they are sent. */
export const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Redraws a picture as a JPEG: smaller, and without the location and camera details. */
export async function shrink(file: File, maxBytes: number) {
  const picture = await createImageBitmap(file);
  for (let side = 2000; side > 400; side *= 0.75) {
    const scale = Math.min(1, side / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const paint = canvas.getContext('2d')!;
    paint.fillStyle = '#fff'; // see-through parts would otherwise turn black
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.82));
    if (blob && blob.size <= maxBytes) return blob;
  }
  return null;
}
