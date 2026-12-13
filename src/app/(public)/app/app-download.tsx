"use client";

import { useEffect, useState } from "react";

// The app is published as a GitHub release ("Publish release" is the launch click). Until then there's
// no published release and this page says "coming soon".
const REPO = "VenkatSubbuDev/Brix4";
const APK = "brix4.apk";

type Release = { name: string; size: number; url: string } | null;

export function AppDownload() {
  const [release, setRelease] = useState<Release | undefined>(undefined);

  useEffect(() => {
    fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const asset = d?.assets?.find((a: { name: string }) => a.name === APK);
        setRelease(asset ? { name: d.name || d.tag_name, size: asset.size, url: asset.browser_download_url } : null);
      })
      .catch(() => setRelease(null));
  }, []);

  if (release === undefined) return <p className="mt-8 text-sm text-[color:var(--muted-foreground)]">Checking for the latest version…</p>;

  if (!release) {
    return (
      <div className="surface-panel mt-8 p-6">
        <p className="font-heading text-lg font-semibold">Coming very soon</p>
        <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">The Android app is almost ready. Check back in a day or two.</p>
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-6">
      <a href={release.url} className="btn-primary inline-flex items-center gap-2 px-6 py-3 text-base">
        Download for Android
        <span className="text-sm opacity-80">({(release.size / 1e6).toFixed(0)} MB)</span>
      </a>
      <p className="text-sm text-[color:var(--muted-foreground)]">{release.name}</p>
      <section className="surface-panel space-y-2 p-5 text-sm">
        <h2 className="font-heading text-base font-semibold">How to install</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Tap Download and open the file when it finishes.</li>
          <li>If your phone asks, allow installing apps from your browser (only needed once).</li>
          <li>Tap Install, then open Brix4.</li>
        </ol>
        <p className="text-[color:var(--muted-foreground)]">Brix4 is coming to Google Play soon too.</p>
      </section>
    </div>
  );
}
