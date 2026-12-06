"use client";

import { useState } from "react";

const presets = [
  { value: "1", label: "Tomorrow" },
  { value: "3", label: "In 3 days" },
  { value: "7", label: "Next week" },
  { value: "custom", label: "Pick date" },
  { value: "none", label: "No follow-up" }
];

/**
 * Next follow-up picker. Submits `follow_up_preset` (days, "custom" or "none") and, for custom,
 * `next_follow_up_at` as an IST datetime-local value. The server turns both into a timestamp.
 */
export function FollowUpFields({
  defaultPreset = "1",
  defaultCustom = "",
  allowNone = true
}: {
  defaultPreset?: string;
  defaultCustom?: string;
  allowNone?: boolean;
}) {
  const [preset, setPreset] = useState(defaultPreset);

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Next follow-up</legend>
      <div className="flex flex-wrap gap-1.5">
        {presets
          .filter((p) => allowNone || p.value !== "none")
          .map((p) => (
            <label
              key={p.value}
              className={`search-chip relative cursor-pointer py-1 text-xs ${preset === p.value ? "border-[color:var(--brand)] text-[color:var(--brand)]" : ""}`}
            >
              <input
                type="radio"
                name="follow_up_preset"
                value={p.value}
                checked={preset === p.value}
                onChange={() => setPreset(p.value)}
                className="sr-only"
              />
              {p.label}
            </label>
          ))}
      </div>
      {preset === "custom" ? (
        <input
          type="datetime-local"
          name="next_follow_up_at"
          defaultValue={defaultCustom}
          required
          className="input-field mt-2 max-w-xs py-1.5 text-sm"
        />
      ) : null}
    </fieldset>
  );
}
