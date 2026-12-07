import Link from "next/link";
import { Plus } from "lucide-react";
import { formatDate, formatINR } from "@/lib/format";
import { projectStageLabel } from "@/lib/projects/constants";
import { getProjects } from "@/lib/projects/queries";
import { getSession } from "@/lib/session";

export const metadata = { title: "New projects · Brix4" };

export default async function ProjectsPage() {
  const session = await getSession();
  const projects = await getProjects(session.org.orgId);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">New projects</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            Builder projects you sell. Each gets its own page on brix4.com with unit types, prices, brochure and your listings in it.
          </p>
        </div>
        <Link href="/dashboard/projects/new" className="btn-primary inline-flex items-center gap-1">
          <Plus className="h-4 w-4" /> Add project
        </Link>
      </div>
      <div className="surface-panel overflow-x-auto p-0">
        <table className="data-table min-w-[720px]">
          <thead>
            <tr>
              <th>Project</th>
              <th>Location</th>
              <th>Stage</th>
              <th>Prices</th>
              <th className="text-right">Listings</th>
              <th>On brix4.com</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((p) => {
              const prices = p.unit_types.flatMap((u) => [u.price_min, u.price_max]).filter((v): v is number => !!v);
              return (
                <tr key={p.id}>
                  <td>
                    <Link href={`/dashboard/projects/${p.id}`} className="font-semibold hover:text-[color:var(--brand)]">
                      {p.name}
                    </Link>
                    {p.builder ? <p className="text-xs text-[color:var(--muted-foreground)]">{p.builder}</p> : null}
                  </td>
                  <td>{[p.locality, p.city].filter(Boolean).join(", ")}</td>
                  <td>
                    {projectStageLabel(p.stage)}
                    {p.possession_date ? <p className="text-xs text-[color:var(--muted-foreground)]">Possession {formatDate(p.possession_date)}</p> : null}
                  </td>
                  <td>{prices.length ? `${formatINR(Math.min(...prices))} – ${formatINR(Math.max(...prices))}` : "—"}</td>
                  <td className="text-right">{p.listings}</td>
                  <td>{p.is_public ? "Yes" : "Hidden"}</td>
                </tr>
              );
            })}
            {projects.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-[color:var(--muted-foreground)]">
                  No projects yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
