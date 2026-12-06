"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ImagePlus, MapPin, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export const MAX_PHOTOS = 15;
const MAX_EDGE = 1600;

/** Shrinks a photo to at most 1600 px on the long edge as JPEG, so uploads stay small on Indian mobile data. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that image."))), "image/jpeg", 0.8)
  );
}

function storagePath(url: string) {
  const marker = "/storage/v1/object/public/property-media/";
  const at = url.indexOf(marker);
  return at === -1 ? null : decodeURIComponent(url.slice(at + marker.length).split("?")[0]);
}

export function ListingPhotos({
  orgId,
  propertyId,
  photos,
  latitude,
  longitude
}: {
  orgId: string;
  propertyId: string;
  photos: string[];
  latitude: number | null;
  longitude: number | null;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(urls: string[]) {
    const { error: saveError } = await createClient()
      .from("properties")
      .update({ media_urls: urls, hero_image_url: urls[0] ?? null })
      .eq("id", propertyId);
    if (saveError) throw saveError;
    router.refresh();
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) return setError(`A listing can have up to ${MAX_PHOTOS} photos.`);
    setBusy(true);
    try {
      const supabase = createClient();
      const added: string[] = [];
      for (const file of Array.from(files).slice(0, room)) {
        if (!file.type.startsWith("image/")) continue;
        const path = `${orgId}/${propertyId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error: upError } = await supabase.storage.from("property-media").upload(path, await shrink(file), { contentType: "image/jpeg" });
        if (upError) throw upError;
        added.push(supabase.storage.from("property-media").getPublicUrl(path).data.publicUrl);
      }
      await save([...photos, ...added]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove(url: string) {
    if (!window.confirm("Remove this photo from the listing and your site?")) return;
    setBusy(true);
    setError(null);
    try {
      await save(photos.filter((u) => u !== url));
      const path = storagePath(url);
      if (path) await createClient().storage.from("property-media").remove([path]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function makeCover(url: string) {
    setBusy(true);
    try {
      await save([url, ...photos.filter((u) => u !== url)]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface-panel space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">
          Photos <span className="font-normal text-[color:var(--muted-foreground)]">({photos.length}/{MAX_PHOTOS})</span>
        </h2>
        <button type="button" className="btn-secondary px-2.5 py-1 text-xs" disabled={busy} onClick={() => input.current?.click()}>
          <ImagePlus className="h-3.5 w-3.5" />
          {busy ? "Saving..." : "Add photos"}
        </button>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
      </div>

      {photos.length === 0 ? (
        <p className="text-sm text-[color:var(--muted-foreground)]">No photos yet. The first photo is the cover on your site and in shares.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((url, i) => (
            <li key={url} className="group relative overflow-hidden rounded-lg bg-[color:var(--surface-muted)]">
              {/* eslint-disable-next-line @next/next/no-img-element -- Supabase public URLs, not worth an image loader */}
              <img src={url} alt={`Photo ${i + 1}`} className="aspect-[4/3] w-full object-cover" loading="lazy" />
              {i === 0 ? (
                <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">Cover</span>
              ) : (
                <button
                  type="button"
                  onClick={() => makeCover(url)}
                  className="absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
                >
                  Make cover
                </button>
              )}
              <button
                type="button"
                onClick={() => remove(url)}
                aria-label={`Remove photo ${i + 1}`}
                className="absolute right-1 top-1 rounded bg-black/60 p-1 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {latitude != null && longitude != null ? (
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm text-[color:var(--brand)]"
        >
          <MapPin className="h-4 w-4" /> Open location in Google Maps
        </a>
      ) : (
        <p className="flex items-center gap-1.5 text-xs text-[color:var(--muted-foreground)]">
          <MapPin className="h-3.5 w-3.5" /> Pin the location from the Brix4 app when you&apos;re at the property.
        </p>
      )}
      {error ? <p className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
    </section>
  );
}
