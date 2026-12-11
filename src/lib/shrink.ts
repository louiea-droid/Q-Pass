/**
 * Shrinks an image in the browser to at most `max` px on its longer side, under 950 KB (uploads stop at 1 MB).
 * JPEG for photos (backgrounds); PNG keeps a logo's see-through parts, and is tried smaller if it's too big.
 */
export async function shrink(file: File, max: number, type: 'image/jpeg' | 'image/png'): Promise<Blob> {
  let img: ImageBitmap
  try {
    img = await createImageBitmap(file)
  } catch {
    throw new Error('This image can’t be opened here. Use a JPG or PNG.')
  }
  for (const [side, quality] of [[max, 0.85], [max, 0.7], [max * 0.75, 0.55], [max * 0.5, 0.4]]) {
    const scale = Math.min(1, side / img.width, side / img.height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality))
    if (blob && blob.size < 950_000) return blob
  }
  throw new Error('That image is too detailed to upload. Try another one.')
}
