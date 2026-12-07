// Deal stages and commission maths. Import-free, so the browser can use it too.

export const DEAL_STATUSES = [
  { value: "token_received", label: "Token received" },
  { value: "agreement_signed", label: "Agreement signed" },
  { value: "registered", label: "Registered" },
  { value: "cancelled", label: "Cancelled" }
] as const;
export type DealStatus = (typeof DEAL_STATUSES)[number]["value"];
export const dealStatusLabel = (v: string) => DEAL_STATUSES.find((s) => s.value === v)?.label ?? v;

/** Total commission on the deal, and the agency's share after the co-broker's cut. */
export function commission(d: { deal_value: number | null; commission_pct: number | null; commission_amount: number | null; co_broker_share_pct: number | null }) {
  const total = d.commission_amount ?? (d.deal_value != null && d.commission_pct != null ? Math.round((d.deal_value * d.commission_pct) / 100) : null);
  const ours = total == null ? null : Math.round(total * (1 - (d.co_broker_share_pct ?? 0) / 100));
  return { total, ours };
}

export function paymentStatus(ours: number | null, received: number) {
  if (received <= 0) return "pending" as const;
  if (ours != null && received < ours) return "partial" as const;
  return "received" as const;
}
