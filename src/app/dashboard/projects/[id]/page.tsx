import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { BrochureUpload, ProjectForm } from "@/components/projects/project-form";
import { ListingPhotos } from "@/components/properties/listing-photos";
import { deleteProject, updateProject } from "@/lib/projects/actions";
import { getProject } from "@/lib/projects/queries";
import { getSession } from "@/lib/session";
import { portalUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Project · Brix4" };

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ added?: string }> }) {
  const [{ id }, { added }] = await Promise.all([params, searchParams]);
  const session = await getSession();
  const project = await getProject(session.org.orgId, id);
  if (!project) notFound();
  const supabase = await createClient();
  const { data: listings } = await supabase.from("properties").select("id, title, status").eq("project_id", id).order("created_at", { ascending: false });
  const canDelete = session.canSeeAllLeads;

  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/projects" className="text-sm font-medium text-[color:var(--brand)]">
        ← New projects
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{project.name}</h1>
        {project.is_public ? (
          <a href={portalUrl(`/project/${project.id}`)} target="_blank" rel="noreferrer" className="btn-secondary inline-flex items-center gap-1 text-sm">
            <ExternalLink className="h-4 w-4" /> View on brix4.com
          </a>
        ) : null}
      </div>
      {added ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200">Project saved. Add photos and a brochure below.</p> : null}

      <ListingPhotos orgId={session.org.orgId} propertyId={project.id} photos={project.media_urls} latitude={null} longitude={null} table="projects" />
      <BrochureUpload orgId={session.org.orgId} projectId={project.id} url={project.brochure_url} />

      <section className="surface-panel space-y-2">
        <h2 className="font-semibold">Listings in this project ({listings?.length ?? 0})</h2>
        {listings?.length ? (
          <ul className="space-y-1 text-sm">
            {listings.map((l) => (
              <li key={l.id}>
                <Link href={`/dashboard/properties/${l.id}`} className="hover:text-[color:var(--brand)]">
                  {l.title}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[color:var(--muted-foreground)]">Pick this project on a listing&apos;s form to show it here and on the project page.</p>
        )}
      </section>

      <ProjectForm action={updateProject.bind(null, project.id)} project={project} submitLabel="Save changes" />

      {canDelete ? (
        <form action={deleteProject.bind(null, project.id)}>
          <button type="submit" className="text-sm font-medium text-rose-600 hover:underline">
            Delete project
          </button>
        </form>
      ) : null}
    </div>
  );
}
