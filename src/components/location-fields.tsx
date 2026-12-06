"use client";

import { useId, useState } from "react";
import { INDIA_STATES, canonicalCity, citySuggestions, stateForCity } from "@/lib/india-locations";

/**
 * State dropdown + city box that suggests that state's cities (any town can still be typed) + optional locality.
 * Picking a known city fills in its state; "bangalore" is saved as "Bengaluru".
 */
export function LocationFields({
  city: initialCity,
  state: initialState,
  locality,
  showLocality = true,
  cityRequired = false
}: {
  city?: string | null;
  state?: string | null;
  locality?: string | null;
  showLocality?: boolean;
  cityRequired?: boolean;
}) {
  const listId = useId();
  const [state, setState] = useState(initialState ?? stateForCity(initialCity ?? "")?.name ?? "");
  const [city, setCity] = useState(initialCity ?? "");

  function onCityBlur() {
    const clean = canonicalCity(city);
    setCity(clean);
    const known = stateForCity(clean);
    if (known && known.name !== state) setState(known.name);
  }

  return (
    <>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">State</span>
        <select name="state" value={state} onChange={(e) => setState(e.target.value)} className="input-field">
          <option value="">Choose state</option>
          {INDIA_STATES.map((s) => (
            <option key={s.code} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">City</span>
        <input
          name="city"
          list={listId}
          required={cityRequired}
          value={city}
          onChange={(e) => setCity(e.target.value)}
          onBlur={onCityBlur}
          autoComplete="off"
          className="input-field"
          placeholder={state ? citySuggestions(state)[0] : "Bengaluru"}
        />
        <datalist id={listId}>
          {citySuggestions(state).map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>
      {showLocality ? (
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-sm font-medium">Locality / area</span>
          <input name="locality" defaultValue={locality ?? ""} className="input-field" placeholder="Whitefield, Sector 62, Banjara Hills…" />
        </label>
      ) : null}
    </>
  );
}
