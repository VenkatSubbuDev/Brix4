import type { Metadata } from "next";
import Link from "next/link";
import { PortalFooter } from "@/components/portal/portal-footer";
import { ProjectCard } from "@/components/portal/project-card";
import { getPortalCities, getPortalProjects } from "@/lib/portal";

type Props = { searchParams: Promise<{ city?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { city } = await searchParams;
  const where = city ? ` in ${city.slice(0, 60)}` : " across India";
  return { title: `New projects${where} | Brix4`, description: `New and under-construction projects${where}: unit types, prices, brochures and RERA numbers.` };
}

export default async function ProjectsListPage({ searchParams }: Props) {
  const { city: rawCity } = await searchParams;
  const city = rawCity?.slice(0, 60) || null;
  const [projects, cities] = await Promise.all([getPortalProjects(city, null, 60), getPortalCities()]);
  return (
    <main>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">New projects{city ? ` in ${city}` : ""}</h1>
        <nav className="flex flex-wrap gap-2" aria-label="Cities">
          <Link href="/projects" className={`rounded-full px-3 py-1 text-sm ${!city ? "bg-[color:var(--brand)] text-white" : "border border-[color:var(--border)]"}`}>
            All cities
          </Link>
          {cities.map((c) => (
            <Link
              key={c.city}
              href={`/projects?city=${encodeURIComponent(c.city)}`}
              className={`rounded-full px-3 py-1 text-sm ${city?.toLowerCase() === c.city.toLowerCase() ? "bg-[color:var(--brand)] text-white" : "border border-[color:var(--border)]"}`}
            >
              {c.city}
            </Link>
          ))}
        </nav>
        {projects.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </ul>
        ) : (
          <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">No new projects listed here yet.</p>
        )}
      </div>
      <PortalFooter />
    </main>
  );
}
