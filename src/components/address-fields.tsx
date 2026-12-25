"use client";

import { useState } from "react";
import { LocateFixed, MapPin } from "lucide-react";
import { districtForCity, districtsOf, townsOf } from "@/lib/india-districts";
import { INDIA_STATES, canonicalCity, citySuggestions, stateByName, stateForCity } from "@/lib/india-locations";
import type { FoundAddress } from "@/lib/place-format";

const OTHER = "__other";

/**
 * Where a property is: Country, then its states, then that state's districts, then that district's towns (any other
 * town can be typed). "Use my current location" fills them all in and pins the property on the map.
 */
export function AddressFields({
  state: initialState,
  district: initialDistrict,
  city: initialCity,
  locality: initialLocality,
  pinned = false
}: {
  state?: string | null;
  district?: string | null;
  city?: string | null;
  locality?: string | null;
  /** The listing already has a place on the map. */
  pinned?: boolean;
}) {
  const [state, setState] = useState(initialState || stateForCity(initialCity ?? "")?.name || "");
  const code = stateByName(state)?.code;
  const [district, setDistrict] = useState(initialDistrict || (initialCity && districtForCity(code, initialCity)) || "");
  const [city, setCity] = useState(initialCity ?? "");
  const [locality, setLocality] = useState(initialLocality ?? "");
  const [typing, setTyping] = useState(false);
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  const towns = district ? townsOf(code, district) : state ? citySuggestions(state) : [];
  // A town that isn't in the list (typed before, or found on the map) shows in the box instead of the dropdown.
  const typed = typing || (!!city && !towns.includes(city));

  function pickState(name: string) {
    setState(name);
    setDistrict("");
    setCity("");
    setTyping(false);
  }

  function pickDistrict(name: string) {
    setDistrict(name);
    // Keep the town when it is in the new district; pick it when the district has only one.
    const list = townsOf(stateByName(state)?.code, name);
    setCity((c) => (!name || list.includes(c) ? c : list.length === 1 ? list[0] : ""));
    setTyping(false);
  }

  function pickCity(name: string) {
    if (name === OTHER) {
      setCity("");
      setTyping(true);
      return;
    }
    setCity(name);
    if (!district) setDistrict(districtForCity(code, name) ?? "");
  }

  function onTypedCity() {
    const clean = canonicalCity(city);
    setCity(clean);
    if (!clean) return setTyping(false);
    const known = stateForCity(clean);
    if (!state && known) setState(known.name);
    const home = districtForCity(known?.code ?? code, clean);
    if (home && !district) setDistrict(home);
    if (towns.includes(clean)) setTyping(false);
  }

  async function useMyLocation() {
    setNote(null);
    if (!navigator.geolocation) return setNote({ text: "This browser can't share your location. Choose the address below.", bad: true });
    setBusy(true);
    try {
      const pos = await new Promise<GeolocationPosition>((ok, no) =>
        navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 })
      );
      const { latitude: lat, longitude: lng } = pos.coords;
      const res = await fetch(`/api/address?lat=${lat.toFixed(4)}&lng=${lng.toFixed(4)}`).catch(() => null);
      const found = res?.ok ? ((await res.json()) as { address: FoundAddress | null }).address : null;
      setPin({ lat, lng });
      if (!found) return setNote({ text: "Pinned on the map, but we couldn't look up the address. Fill it in below." });
      setState(found.state);
      setDistrict(found.district ?? "");
      setCity(found.city ?? "");
      setTyping(false);
      if (found.locality) setLocality(found.locality);
      setNote({ text: "Pinned on the map and filled in. Check the area and city are right." });
    } catch (e) {
      const code = (e as GeolocationPositionError).code;
      setNote({
        text: code === 1 ? "Location is blocked for this site. Allow it in your browser, or choose the address below." : "Couldn't find your location. Try again, or choose the address below.",
        bad: true
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="grid gap-4 rounded-xl border border-[color:var(--border)] p-4 sm:col-span-2 sm:grid-cols-2">
      <legend className="px-1 text-sm font-semibold">Where is it?</legend>
      <div className="space-y-1.5 sm:col-span-2">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={useMyLocation} disabled={busy} className="btn-secondary">
            <LocateFixed className="h-4 w-4" /> {busy ? "Finding you…" : "Use my current location"}
          </button>
          {pin || pinned ? (
            <span className="inline-flex items-center gap-1 text-sm text-emerald-700 dark:text-emerald-300">
              <MapPin className="h-4 w-4" /> On the map
              {pin ? (
                <button type="button" onClick={() => { setPin(null); setNote(null); }} className="ml-1 text-xs text-[color:var(--muted-foreground)] underline">
                  Undo
                </button>
              ) : null}
            </span>
          ) : null}
        </div>
        <p role="status" className={`text-xs ${note?.bad ? "text-rose-600 dark:text-rose-300" : "text-[color:var(--muted-foreground)]"}`}>
          {note?.text ?? "Tap this only when you are at the property. It fills in the address, and buyers see the metro, schools and hospitals near it."}
        </p>
        {/* Sent only when it changed, so saving the form never touches a pin set elsewhere. */}
        {pin ? (
          <>
            <input type="hidden" name="latitude" value={pin.lat} />
            <input type="hidden" name="longitude" value={pin.lng} />
          </>
        ) : null}
      </div>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">Country</span>
        <select className="input-field" defaultValue="India">
          <option>India</option>
        </select>
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">State</span>
        <select name="state" required value={state} onChange={(e) => pickState(e.target.value)} className="input-field">
          <option value="">Choose state</option>
          {INDIA_STATES.map((s) => (
            <option key={s.code} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">District</span>
        <select name="district" value={district} onChange={(e) => pickDistrict(e.target.value)} disabled={!state} className="input-field">
          <option value="">{state ? "Choose district" : "Choose the state first"}</option>
          {districtsOf(code).map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">City or town</span>
        {typed ? (
          <input name="city" required value={city} onChange={(e) => { setTyping(true); setCity(e.target.value); }} onBlur={onTypedCity} autoFocus={typing} autoComplete="off" className="input-field" placeholder="Type the town or village" />
        ) : (
          <select name="city" required value={city} onChange={(e) => pickCity(e.target.value)} disabled={!state} className="input-field">
            <option value="">{state ? "Choose city or town" : "Choose the state first"}</option>
            {towns.map((t) => (
              <option key={t}>{t}</option>
            ))}
            <option value={OTHER}>Not in the list: type it</option>
          </select>
        )}
        {typed ? (
          <button type="button" onClick={() => { setTyping(false); setCity(""); }} className="text-xs text-[color:var(--brand)]">
            Choose from the list
          </button>
        ) : null}
      </label>
      <label className="block space-y-1.5 sm:col-span-2">
        <span className="text-sm font-medium">Locality / area</span>
        <input name="locality" value={locality} onChange={(e) => setLocality(e.target.value)} className="input-field" placeholder="Whitefield" />
      </label>
    </fieldset>
  );
}
