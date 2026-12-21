/** Round profile photo, or initials. Plain <img>: photos come from Supabase Storage, already small. */
export function Avatar({ name, url, size = 36 }: { name: string; url?: string | null; size?: number }) {
  const initials = name
    .split(/[\s@]/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const style = { width: size, height: size, fontSize: Math.round(size * 0.36) };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} style={style} className="shrink-0 rounded-full object-cover" />;
  }
  return (
    <span style={style} aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full bg-[color:var(--brand-soft)] font-semibold text-[color:var(--brand)]">
      {initials || "?"}
    </span>
  );
}
