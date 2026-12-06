"use client";

import { useActionState, useState } from "react";
import { submitKeepingValues } from "@/components/leads/submit";
import { LocationFields } from "@/components/location-fields";
import { saveTemplate, updateAgencyProfile, type SettingsState } from "@/lib/settings-actions";
import { ROOT_DOMAIN, toSlug } from "@/lib/site";
import type { OrgProfile } from "@/lib/org";

function Message({ state }: { state: SettingsState }) {
  if (state.error) return <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p>;
  if (state.message) return <p className="text-sm text-emerald-700 dark:text-emerald-300">{state.message}</p>;
  return null;
}

export function AgencyProfileForm({ org, canEdit }: { org: OrgProfile; canEdit: boolean }) {
  const [state, action, pending] = useActionState(updateAgencyProfile, {});
  const [slug, setSlug] = useState(org.slug ?? "");

  return (
    <form onSubmit={submitKeepingValues(action)} className="grid gap-4 sm:grid-cols-2">
      <fieldset disabled={!canEdit} className="contents">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Agency name</span>
          <input name="name" required defaultValue={org.name} className="input-field" />
        </label>
        <span className="hidden sm:block" />
        <LocationFields city={org.city} state={org.state} showLocality={false} />
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-sm font-medium">Your site address</span>
          <div className="flex items-center gap-1">
            <input
              name="slug"
              value={slug}
              onChange={(e) => setSlug(toSlug(e.target.value))}
              className="input-field max-w-[220px]"
              placeholder={toSlug(org.name) || "ravi"}
            />
            <span className="text-sm text-[color:var(--muted-foreground)]">.{ROOT_DOMAIN}</span>
          </div>
          <span className="block text-xs text-[color:var(--muted-foreground)]">
            Your own page with your listings and an enquiry form. Enquiries arrive as leads in Brix4.
          </span>
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Phone for buyers</span>
          <input name="phone" type="tel" defaultValue={org.phone ?? ""} className="input-field" />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">WhatsApp number</span>
          <input name="whatsapp_number" type="tel" defaultValue={org.whatsapp_number ?? ""} className="input-field" />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">RERA agent number</span>
          <input name="rera_agent_number" defaultValue={org.rera_agent_number ?? ""} className="input-field" />
        </label>
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-sm font-medium">About your agency</span>
          <textarea name="about" rows={3} maxLength={1000} defaultValue={org.about ?? ""} className="input-field" placeholder="Areas you cover, years in business, what you specialise in." />
          <span className="block text-xs text-[color:var(--muted-foreground)]">Shown on your profile page on {ROOT_DOMAIN}.</span>
        </label>
      </fieldset>
      <div className="flex items-center gap-3 sm:col-span-2">
        {canEdit ? (
          <button type="submit" disabled={pending} className="btn-primary">
            {pending ? "Saving…" : "Save"}
          </button>
        ) : (
          <p className="text-sm text-[color:var(--muted-foreground)]">Only the agency owner can change these.</p>
        )}
        <Message state={state} />
      </div>
    </form>
  );
}

export function NewTemplateForm() {
  const [state, action, pending] = useActionState(saveTemplate, {});
  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-2">
      <input name="name" placeholder="Template name, e.g. Site visit reminder" className="input-field" />
      <textarea
        name="body"
        rows={3}
        placeholder="Hi {name}, this is {agent} from {agency}…"
        className="input-field"
      />
      <p className="text-xs text-[color:var(--muted-foreground)]">
        Use {"{name}"} for the lead&apos;s first name, {"{agent}"} for yours, {"{agency}"}, {"{property}"} and {"{site}"} for your site link.
      </p>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="btn-secondary">
          {pending ? "Adding…" : "Add template"}
        </button>
        <Message state={state} />
      </div>
    </form>
  );
}
