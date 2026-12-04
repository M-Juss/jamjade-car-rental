type ImageSize = { width: number; height: number };

export function fitDocumentPreview(image: ImageSize | null, maxWidth: number, maxHeight: number): ImageSize | null {
  if (!image || ![image.width, image.height, maxWidth, maxHeight].every(value => Number.isFinite(value) && value > 0)) return null;
  const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
  return { width: image.width * scale, height: image.height * scale };
}
