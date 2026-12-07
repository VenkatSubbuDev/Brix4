import Link from "next/link";
import { Building } from "lucide-react";
import { formatDate, formatINR } from "@/lib/format";
import type { PortalProjectCard } from "@/lib/portal";
import { projectStageLabel } from "@/lib/projects/constants";

export function priceRange(min: number | null, max: number | null) {
  if (!min && !max) return null;
  if (min && max && max > min) return `${formatINR(min)} – ${formatINR(max)}`;
  return formatINR((min ?? max) as number);
}

export function ProjectCard({ project: p }: { project: PortalProjectCard }) {
  const price = priceRange(p.price_min, p.price_max);
  return (
    <li className="overflow-hidden rounded-xl border border-[color:var(--border)] bg-[color:var(--surface)]">
      <Link href={`/project/${p.id}`} className="block">
        {p.hero_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- Supabase public URL
          <img src={p.hero_image_url} alt="" className="aspect-[16/10] w-full object-cover" />
        ) : (
          <div className="flex aspect-[16/10] items-center justify-center bg-[color:var(--surface-muted)]">
            <Building className="h-10 w-10 opacity-40" />
          </div>
        )}
        <div className="space-y-1 p-4">
          <p className="text-xs font-medium text-[color:var(--muted-foreground)]">
            {projectStageLabel(p.stage)}
            {p.possession_date ? ` · possession ${formatDate(p.possession_date)}` : ""}
          </p>
          <h3 className="font-semibold">{p.name}</h3>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            {[p.builder, [p.locality, p.city].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
          </p>
          {price ? <p className="font-semibold">{price}</p> : null}
          {p.bhks.length ? <p className="text-xs text-[color:var(--muted-foreground)]">{p.bhks.join(", ")} BHK</p> : null}
        </div>
      </Link>
    </li>
  );
}

export function ProjectGrid({ projects, title }: { projects: PortalProjectCard[]; title: string }) {
  if (!projects.length) return null;
  return (
    <section className="space-y-4">
      <h2 className="font-heading text-xl font-semibold">{title}</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <ProjectCard key={p.id} project={p} />
        ))}
      </ul>
    </section>
  );
}
