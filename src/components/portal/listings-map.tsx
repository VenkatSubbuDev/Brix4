"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { formatINR } from "@/lib/format";

export type MapPin = { id: string; lat: number; lng: number; price: number; kind: string; title: string; place: string; image: string | null };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Price pins on an OpenStreetMap map. Leaflet loads only in the browser. */
export function ListingsMap({ pins }: { pins: MapPin[] }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: import("leaflet").Map | null = null;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current) return;
      map = L.map(box.current, { scrollWheelZoom: false });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      const bounds = L.latLngBounds([]);
      for (const p of pins) {
        const label = `${formatINR(p.price)}${p.kind === "rent" ? "/mo" : ""}`;
        const icon = L.divIcon({
          className: "",
          html: `<span style="display:inline-block;white-space:nowrap;transform:translate(-50%,-100%);background:#1d3a8a;color:#fff;font:600 12px/1 system-ui;padding:5px 7px;border-radius:999px;box-shadow:0 1px 4px rgba(0,0,0,.3)">${esc(label)}</span>`
        });
        const popup = `<a href="/property/${p.id}" style="display:block;width:200px;color:inherit;text-decoration:none">${
          p.image ? `<img src="${esc(p.image)}" alt="" style="width:100%;height:110px;object-fit:cover;border-radius:6px"/>` : ""
        }<b style="display:block;margin-top:6px">${esc(label)}</b><span>${esc(p.title)}</span><br/><small>${esc(p.place)}</small></a>`;
        L.marker([p.lat, p.lng], { icon, title: p.title }).addTo(map).bindPopup(popup);
        bounds.extend([p.lat, p.lng]);
      }
      if (pins.length) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
      else map.setView([20.6, 78.9], 4); // India
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [pins]);

  return <div ref={box} className="h-[65vh] min-h-80 w-full overflow-hidden rounded-xl border border-[color:var(--border)]" role="region" aria-label="Map of listings" />;
}
