import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

/** Enough to read small print, at a few hundred kilobytes. */
const LONGEST_SIDE = 2000;

/** Opens the camera or the photo library. Returns JPEG files on this device, none when cancelled. */
export async function pickBillPhotos(
  source: "camera" | "library",
  limit: number,
): Promise<string[]> {
  if (
    source === "camera" &&
    !(await ImagePicker.requestCameraPermissionsAsync()).granted
  ) {
    throw new Error(
      "Chillar can't use the camera. Allow it in your phone's settings, or choose a photo instead.",
    );
  }
  const result =
    source === "camera"
      ? await ImagePicker.launchCameraAsync({ mediaTypes: "images" })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: "images",
          allowsMultipleSelection: limit > 1,
          selectionLimit: limit,
          orderedSelection: true,
        });
  if (result.canceled) return [];
  // Not every phone enforces the selection limit. One after another, because full photos use much memory.
  const photos: string[] = [];
  for (const asset of result.assets.slice(0, limit))
    photos.push(await toSmallJpeg(asset));
  return photos;
}

/** Saving the photo again also drops its metadata, such as where it was taken. */
async function toSmallJpeg({
  uri,
  width,
  height,
}: ImagePicker.ImagePickerAsset): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > LONGEST_SIDE)
    context.resize(
      width > height ? { width: LONGEST_SIDE } : { height: LONGEST_SIDE },
    );
  const image = await context.renderAsync();
  return (await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 }))
    .uri;
}
