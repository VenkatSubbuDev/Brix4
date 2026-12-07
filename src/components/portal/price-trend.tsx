import { formatINR } from "@/lib/format";
import type { TrendPoint } from "@/lib/portal";

const monthLabel = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });

/**
 * One-series monthly bar chart (server-rendered SVG). Bars sit on the baseline with 4px rounded tops; each bar has a
 * native hover title, and a table view below carries the same numbers.
 */
function Bars({ title, points, unit }: { title: string; points: { month: string; value: number | null; n: number }[]; unit: string }) {
  const shown = points.filter((p) => p.value != null);
  if (shown.length < 2) return null;
  const max = Math.max(...shown.map((p) => p.value as number));
  const W = 640;
  const H = 180;
  const pad = { l: 8, r: 8, t: 22, b: 22 };
  const slot = (W - pad.l - pad.r) / points.length;
  const bw = Math.max(4, Math.min(28, slot - 2));
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const first = shown[0];
  const last = shown[shown.length - 1];
  const change = first.value && last.value ? Math.round(((last.value - first.value) / first.value) * 100) : null;

  return (
    <figure className="surface-panel space-y-2">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-xs text-[color:var(--muted-foreground)]">
          {formatINR(last.value as number)}
          {unit} in {monthLabel(last.month)}
          {change != null && first !== last ? ` · ${change > 0 ? "+" : ""}${change}% since ${monthLabel(first.month)}` : ""}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${title} by month`}>
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="var(--border)" strokeWidth="1" />
        {points.map((p, i) => {
          const x = pad.l + i * slot + (slot - bw) / 2;
          if (p.value == null) return null;
          const top = y(p.value);
          const h = H - pad.b - top;
          const r = Math.min(4, bw / 2, h);
          return (
            <g key={p.month}>
              <path
                d={`M${x},${H - pad.b} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${H - pad.b} Z`}
                fill="var(--brand)"
              />
              {/* Larger invisible hit area for the hover title */}
              <rect x={pad.l + i * slot} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent">
                <title>{`${monthLabel(p.month)}: ${formatINR(p.value)}${unit} (${p.n} listings)`}</title>
              </rect>
            </g>
          );
        })}
        {[first, last].map((p) => {
          const i = points.indexOf(p);
          return (
            <text key={p.month} x={pad.l + i * slot + slot / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--muted-foreground)">
              {monthLabel(p.month)}
            </text>
          );
        })}
        <text x={pad.l + points.indexOf(last) * slot + slot / 2} y={y(last.value as number) - 6} textAnchor="middle" fontSize="11" fill="var(--foreground)">
          {formatINR(last.value as number)}
        </text>
      </svg>
      <details className="text-xs">
        <summary className="cursor-pointer text-[color:var(--muted-foreground)]">Show as a table</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-[color:var(--muted-foreground)]">
            <tr>
              <th className="py-1 font-medium">Month</th>
              <th className="py-1 text-right font-medium">Typical</th>
              <th className="py-1 text-right font-medium">Listings</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.month}>
                <td className="py-1">{monthLabel(p.month)}</td>
                <td className="py-1 text-right">
                  {formatINR(p.value as number)}
                  {unit}
                </td>
                <td className="py-1 text-right">{p.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

export function PriceTrend({ points }: { points: TrendPoint[] }) {
  const sale = points.map((p) => ({ month: p.month, value: p.sale_price_per_sqft, n: p.sale_listings }));
  const rent = points.map((p) => ({ month: p.month, value: p.median_rent, n: p.rent_listings }));
  const hasSale = sale.filter((p) => p.value != null).length >= 2;
  const hasRent = rent.filter((p) => p.value != null).length >= 2;
  return (
    <section className="space-y-3">
      <h2 className="font-heading text-xl font-semibold">Price trend</h2>
      {hasSale || hasRent ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Bars title="Typical sale price per sq ft" points={sale} unit="/sq ft" />
          <Bars title="Typical monthly rent" points={rent} unit="/mo" />
        </div>
      ) : (
        <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">
          Not enough listings yet to show a trend. It appears once there are at least 3 listings a month for two months.
        </p>
      )}
      <p className="text-xs text-[color:var(--muted-foreground)]">Middle value of homes listed on Brix4 each month. Not a valuation.</p>
    </section>
  );
}
