"use client";

import { useCallback } from "react";
import { DetailsForm } from "@/components/portal/details-form";

export function DetailsStep({ next, name, phone }: { next: string; name: string; phone: string }) {
  const done = useCallback(() => window.location.assign(next), [next]);
  return (
    <main className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-md items-center px-4 py-10">
      <section className="surface-panel w-full space-y-4 p-6 sm:p-8">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Your name and mobile number</h1>
          <p className="mt-1.5 text-sm text-[color:var(--muted-foreground)]">
            Owners and agents get these only when you contact them, so they can call you back.
          </p>
        </div>
        <DetailsForm name={name} phone={phone} onSaved={done} submitLabel="Save and continue" />
        <a href={next} className="block text-center text-sm font-medium text-[color:var(--muted-foreground)] hover:underline">
          Skip for now
        </a>
      </section>
    </main>
  );
}
