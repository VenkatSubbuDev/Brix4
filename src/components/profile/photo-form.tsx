"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "./avatar";

const SIZE = 512;

/** Centre-crops the chosen image to a square and shrinks it to 512 px JPEG before upload. */
async function squareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that image."))), "image/jpeg", 0.85));
}

const pathOf = (url: string) => {
  const marker = "/storage/v1/object/public/avatars/";
  const at = url.indexOf(marker);
  return at === -1 ? null : decodeURIComponent(url.slice(at + marker.length).split("?")[0]);
};

/**
 * Set or change your profile photo. Uploads with your own session to avatars/<your id>/ (storage rules
 * let each user write only their own folder) and saves the link on your profile.
 */
export function ProfilePhotoForm({ userId, name, url }: { userId: string; name: string; url: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState(url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      if (!file.type.startsWith("image/")) throw new Error("Choose a photo (JPG or PNG).");
      const blob = await squareJpeg(file);
      const supabase = createClient();
      const path = `${userId}/${Date.now()}.jpg`;
      const { error: upError } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg" });
      if (upError) throw upError;
      const next = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      const { error: saveError } = await supabase.from("profiles").update({ avatar_url: next }).eq("id", userId);
      if (saveError) throw saveError;
      const old = current ? pathOf(current) : null;
      if (old) await supabase.storage.from("avatars").remove([old]);
      setCurrent(next);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  async function remove() {
    if (!current) return;
    setBusy(true);
    const supabase = createClient();
    const { error: saveError } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", userId);
    if (saveError) setError(saveError.message);
    else {
      const old = pathOf(current);
      if (old) await supabase.storage.from("avatars").remove([old]);
      setCurrent(null);
      router.refresh();
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar name={name} url={current} size={72} />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary px-3 py-1.5 text-sm" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Uploading…" : current ? "Change photo" : "Add a photo"}
          </button>
          {current ? (
            <button type="button" className="px-2 text-sm text-rose-600 hover:underline" disabled={busy} onClick={remove}>
              Remove
            </button>
          ) : null}
        </div>
        <p className="text-xs text-[color:var(--muted-foreground)]">Cropped to a square. Your team sees it next to your name.</p>
        {error ? <p className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
      </div>
      {/* capture lets phones offer the camera as well as the gallery */}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Profile photo"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) upload(f);
        }}
      />
    </div>
  );
}
