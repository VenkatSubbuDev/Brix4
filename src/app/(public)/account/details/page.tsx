import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/viewer";
import { DetailsStep } from "./details-step";

export const metadata: Metadata = { title: "Your details | Brix4", robots: { index: false } };

/** Asked once, after the first sign-in, when the account has no name or mobile number. */
export default async function DetailsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { next } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/account";
  const viewer = await getViewer();
  if (!viewer) redirect(`/account/login?next=${encodeURIComponent(safeNext)}`);
  return <DetailsStep next={safeNext} name={viewer.name} phone={viewer.phone} />;
}
