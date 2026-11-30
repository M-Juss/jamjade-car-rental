export const LICENSE_ASPECT_RATIO = 1.586;
export type CameraSize = { width: number; height: number };
export type CameraRect = CameraSize & { x: number; y: number };

export function getLicenseGuide(size: CameraSize): CameraRect {
  if (size.width <= 0 || size.height <= 0) throw new Error('Camera is not ready.');
  const width = Math.min(size.width * 0.88, size.height * 0.8 * LICENSE_ASPECT_RATIO);
  const height = width / LICENSE_ASPECT_RATIO;
  return { width, height, x: (size.width - width) / 2, y: (size.height - height) / 2 };
}

// Map a centered, aspect-fit preview into the upright captured image coordinates.
export function getLicenseCrop(image: CameraSize, preview: CameraSize) {
  if (image.width <= 0 || image.height <= 0) throw new Error('Invalid camera image.');
  const guide = getLicenseGuide(preview);
  const scale = Math.min(preview.width / image.width, preview.height / image.height);
  const originX = Math.round((guide.x + (image.width * scale - preview.width) / 2) / scale);
  const originY = Math.round((guide.y + (image.height * scale - preview.height) / 2) / scale);
  if (originX < 0 || originY < 0 || guide.width / scale > image.width + 1 || guide.height / scale > image.height + 1) {
    throw new Error('The camera image does not match the guide. Please retake it.');
  }
  return {
    originX, originY,
    width: Math.min(image.width - originX, Math.round(guide.width / scale)),
    height: Math.min(image.height - originY, Math.round(guide.height / scale)),
  };
}
