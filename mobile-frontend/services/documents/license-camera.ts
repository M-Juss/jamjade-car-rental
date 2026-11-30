import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { getLicenseCrop, type CameraSize } from '@/lib/customer/license-camera';
import { MAX_IMAGE_UPLOAD_BYTES } from '@/lib/customer/image-picker';
import { discardLicensePhoto } from './license-photo-files';

export { discardLicensePhoto } from './license-photo-files';

export async function prepareLicensePhoto(image: CameraSize & { uri: string }, preview: CameraSize) {
  let resultUri: string | null = null;
  try {
    const crop = getLicenseCrop(image, preview);
    const context = ImageManipulator.manipulate(image.uri);
    try {
      context.crop(crop);
      if (crop.width > 1600) context.resize({ width: 1600 });
      const rendered = await context.renderAsync();
      let result;
      try {
        result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
      } finally {
        rendered.release();
      }
      resultUri = result.uri;
      if (new File(result.uri).size > MAX_IMAGE_UPLOAD_BYTES) {
        throw new Error('The photo exceeds 5 MB. Please retake it.');
      }
      return result.uri;
    } finally {
      context.release();
    }
  } catch (error) {
    discardLicensePhoto(resultUri);
    throw error;
  } finally {
    discardLicensePhoto(image.uri);
  }
}
