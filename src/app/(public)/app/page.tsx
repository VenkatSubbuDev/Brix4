import type { Metadata } from "next";
import { AppDownload } from "./app-download";

export const metadata: Metadata = {
  title: "Get the Brix4 app for Android",
  description: "Download Brix4 for Android: property search for home seekers and a CRM for brokers."
};

export default function AppPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">Brix4 for Android</h1>
      <p className="mt-2 text-[color:var(--muted-foreground)]">
        Search homes and talk straight to the agent, or run your brokerage: leads, follow-ups, site visits and deals on your phone.
      </p>
      <AppDownload />
    </main>
  );
}
