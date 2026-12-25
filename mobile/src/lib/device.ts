// Phone features: contacts, location, camera/photos. Each permission is asked only when the broker taps the
// feature that needs it, after a short in-app explanation (Google Play's "prominent disclosure" rule).
// Brix4 never reads the call log or SMS: Play only allows that for default dialer/SMS apps.
import { Contact, getPermissionsAsync as getContactsPermission, requestPermissionsAsync as requestContactsPermission } from "expo-contacts";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { Alert, Linking } from "react-native";
import { base64ToBytes, pickContactPhone, storagePathFromPublicUrl } from "./logic";
import { supabase } from "./supabase";

export const MAX_PHOTOS = 15;

/** Resolves true if the broker taps Continue. */
function explain(title: string, message: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: "Not now", style: "cancel", onPress: () => resolve(false) },
      { text: "Continue", onPress: () => resolve(true) }
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

/** After "Don't ask again" the system won't show the prompt, so offer the app's settings page. */
function deniedForever(what: string) {
  Alert.alert(`${what} is off`, `Turn on ${what.toLowerCase()} for Brix4 in your phone's settings to use this.`, [
    { text: "Cancel", style: "cancel" },
    { text: "Open settings", onPress: () => Linking.openSettings() }
  ]);
}

type Permission = { granted: boolean; canAskAgain: boolean };

async function ensure(
  what: string,
  get: () => Promise<Permission>,
  request: () => Promise<Permission>,
  disclosure: { title: string; message: string }
): Promise<boolean> {
  const current = await get();
  if (current.granted) return true;
  if (!current.canAskAgain) {
    deniedForever(what);
    return false;
  }
  if (!(await explain(disclosure.title, disclosure.message))) return false;
  const asked = await request();
  if (!asked.granted && !asked.canAskAgain) deniedForever(what);
  return asked.granted;
}

// ---------------------------------------------------------------------------
// Contacts
// ---------------------------------------------------------------------------

/** Opens the phone's contact picker and returns the chosen person's name and best number. */
export async function pickContact(): Promise<{ name: string; phone: string | null } | null> {
  const ok = await ensure("Contacts", getContactsPermission, requestContactsPermission, {
    title: "Pick from your contacts",
    message:
      "Brix4 opens your contacts so you can choose one person. Only that person's name and number are copied into the lead. Your address book is never uploaded."
  });
  if (!ok) return null;
  const contact = await Contact.presentPicker();
  if (!contact) return null;
  const [name, phones] = await Promise.all([contact.getFullName(), contact.getPhones()]);
  return { name: name?.trim() ?? "", phone: pickContactPhone(phones) };
}

// ---------------------------------------------------------------------------
// Location
// ---------------------------------------------------------------------------

/** Current position while the app is open. Never in the background. */
export async function currentLocation(): Promise<{
  latitude: number;
  longitude: number;
  locality: string | null;
  city: string | null;
  region: string | null;
  /** The district, as the phone's map names it. */
  district: string | null;
} | null> {
  const ok = await ensure("Location", Location.getForegroundPermissionsAsync, Location.requestForegroundPermissionsAsync, {
    title: "Save where this property is",
    message:
      "Brix4 uses your location once, now, to fill in the area and pin this listing on the map. It doesn't track you or use location in the background."
  });
  if (!ok) return null;
  if (!(await Location.hasServicesEnabledAsync())) {
    Alert.alert("Location is off", "Turn on location (GPS) on your phone and try again.");
    return null;
  }
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const { latitude, longitude } = pos.coords;
  let locality: string | null = null;
  let city: string | null = null;
  let region: string | null = null;
  let district: string | null = null;
  try {
    const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
    locality = place?.district || place?.subregion || place?.city || null;
    city = place?.city || place?.subregion || null;
    region = place?.region || null;
    district = place?.subregion || null;
  } catch {
    // Address lookup is a bonus; the pin is what matters.
  }
  return { latitude, longitude, locality, city, region, district };
}

export async function saveListingLocation(orgId: string, propertyId: string, latitude: number, longitude: number) {
  const { data, error } = await supabase
    .from("properties")
    .update({ latitude, longitude })
    .eq("id", propertyId)
    .eq("org_id", orgId)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("You can't edit this listing.");
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.6, base64: true, exif: false };

/** Take a photo, or choose up to `limit` from the gallery. Returns base64 JPEGs. */
export async function choosePhotos(source: "camera" | "gallery", limit: number): Promise<string[]> {
  if (source === "camera") {
    const ok = await ensure("Camera", ImagePicker.getCameraPermissionsAsync, ImagePicker.requestCameraPermissionsAsync, {
      title: "Take listing photos",
      message: "Brix4 uses the camera only when you take a photo for a listing. Photos are added to that listing for your team and your site."
    });
    if (!ok) return [];
    const res = await ImagePicker.launchCameraAsync(PICKER_OPTIONS);
    return res.canceled ? [] : res.assets.map((a) => a.base64).filter((b): b is string => !!b);
  }
  // The Android photo picker needs no permission; only the photos chosen are shared with Brix4.
  const res = await ImagePicker.launchImageLibraryAsync({ ...PICKER_OPTIONS, allowsMultipleSelection: true, selectionLimit: limit });
  return res.canceled ? [] : res.assets.map((a) => a.base64).filter((b): b is string => !!b);
}

/** Uploads photos to property-media/<org>/<property>/ and appends them to the listing. Returns the new list. */
export async function addListingPhotos(orgId: string, propertyId: string, existing: string[], photos: string[]) {
  const urls: string[] = [];
  for (const b64 of photos) {
    const path = `${orgId}/${propertyId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const { error } = await supabase.storage.from("property-media").upload(path, base64ToBytes(b64), { contentType: "image/jpeg" });
    if (error) throw new Error(`Photo upload failed: ${error.message}`);
    urls.push(supabase.storage.from("property-media").getPublicUrl(path).data.publicUrl);
  }
  return setListingPhotos(orgId, propertyId, [...existing, ...urls]);
}

export async function removeListingPhoto(orgId: string, propertyId: string, existing: string[], url: string) {
  const next = await setListingPhotos(orgId, propertyId, existing.filter((u) => u !== url));
  const path = storagePathFromPublicUrl(url);
  if (path) await supabase.storage.from("property-media").remove([path]); // best effort
  return next;
}

/** The first photo is the cover (hero) shown on the agent site and in shares. */
async function setListingPhotos(orgId: string, propertyId: string, urls: string[]) {
  const { data, error } = await supabase
    .from("properties")
    .update({ media_urls: urls, hero_image_url: urls[0] ?? null })
    .eq("id", propertyId)
    .eq("org_id", orgId)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("You can't edit this listing.");
  return urls;
}

// ---------------------------------------------------------------------------
// Profile photo
// ---------------------------------------------------------------------------

/** Take or choose one photo, cropped to a square by the system editor. Returns a base64 JPEG. */
export async function chooseProfilePhoto(source: "camera" | "gallery"): Promise<string | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.7, base64: true, exif: false, allowsEditing: true, aspect: [1, 1] };
  if (source === "camera") {
    const ok = await ensure("Camera", ImagePicker.getCameraPermissionsAsync, ImagePicker.requestCameraPermissionsAsync, {
      title: "Take your profile photo",
      message: "Brix4 uses the camera only for the photo you take now. It's shown to your team and on messages you send from Brix4."
    });
    if (!ok) return null;
    const res = await ImagePicker.launchCameraAsync({ ...options, cameraType: ImagePicker.CameraType.front });
    return res.canceled ? null : (res.assets[0]?.base64 ?? null);
  }
  const res = await ImagePicker.launchImageLibraryAsync(options);
  return res.canceled ? null : (res.assets[0]?.base64 ?? null);
}

/**
 * Uploads to avatars/<user id>/<time>.jpg (storage rules only let you write your own folder), saves the link
 * on your profile and deletes the old photo. A new file name each time so phones don't show a cached old photo.
 */
export async function uploadProfilePhoto(userId: string, base64: string, oldUrl: string | null): Promise<string> {
  const path = `${userId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from("avatars").upload(path, base64ToBytes(base64), { contentType: "image/jpeg" });
  if (error) throw new Error(`Photo upload failed: ${error.message}`);
  const url = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  const { error: saveError } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", userId);
  if (saveError) throw saveError;
  const old = oldUrl ? storagePathFromPublicUrl(oldUrl, "avatars") : null;
  if (old) await supabase.storage.from("avatars").remove([old]); // best effort
  return url;
}

export async function removeProfilePhoto(userId: string, url: string) {
  const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", userId);
  if (error) throw error;
  const path = storagePathFromPublicUrl(url, "avatars");
  if (path) await supabase.storage.from("avatars").remove([path]);
}
