import type { Metadata } from "next";
import { NewPasswordForm } from "./new-password-form";

export const metadata: Metadata = { title: "New password | Brix4", robots: { index: false }, referrer: "no-referrer" };

// Password reset emails open this page. ?from=app: asked for in the phone app, so send them back there to log in.
export default async function NewPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { from } = await searchParams;
  return <NewPasswordForm fromApp={from === "app"} />;
}
