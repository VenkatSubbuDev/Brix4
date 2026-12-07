import Link from "next/link";
import { ProjectForm } from "@/components/projects/project-form";
import { getOrgProfile } from "@/lib/org";
import { createProject } from "@/lib/projects/actions";
import { getSession } from "@/lib/session";

export const metadata = { title: "Add project · Brix4" };

export default async function NewProjectPage() {
  const session = await getSession();
  const org = await getOrgProfile(session.org.orgId);
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/projects" className="text-sm font-medium text-[color:var(--brand)]">
        ← New projects
      </Link>
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Add project</h1>
      <ProjectForm action={createProject} submitLabel="Save project" defaultCity={org?.city ?? undefined} defaultState={org?.state ?? undefined} />
    </div>
  );
}
