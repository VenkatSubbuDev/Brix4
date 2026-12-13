import { createClient } from "@/lib/supabase/server";
import { LaunchButton } from "./launch-button";

export const metadata = { title: "Launch · Brix4 admin" };
export const dynamic = "force-dynamic";

export default async function LaunchPage() {
  const supabase = await createClient();
  const { data: launchedAt } = await supabase.rpc("site_launched_at");

  return (
    <section className="surface-panel mx-auto max-w-xl p-8 text-center">
      {launchedAt ? (
        <>
          <p className="text-5xl" aria-hidden>🎉</p>
          <h2 className="mt-4 font-heading text-2xl font-semibold">Brix4 is live</h2>
          <p className="mt-2 text-[color:var(--muted-foreground)]">
            Launched on{" "}
            {new Date(launchedAt as string).toLocaleString("en-IN", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Kolkata" })} IST.
          </p>
        </>
      ) : (
        <LaunchButton />
      )}
    </section>
  );
}
