import { formatDate } from "@/lib/format";
import { getUsers, requestTime, timeAgo } from "@/lib/admin";

export const metadata = { title: "Users · Admin · Brix4" };

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; active?: string }> }) {
  const { q = "", active = "" } = await searchParams;
  const all = await getUsers();
  const now = requestTime();
  const days = Number(active) || 0;
  const needle = q.trim().toLowerCase();
  const users = all.filter(
    (u) =>
      (!days || (u.last_seen_at && now - new Date(u.last_seen_at).getTime() < days * 86400000)) &&
      (!needle || [u.full_name, u.email, u.agencies, u.last_city].some((v) => v?.toLowerCase().includes(needle)))
  );

  return (
    <div className="space-y-4">
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search name, email, agency, city" className="input-field max-w-xs py-1.5 text-sm" />
        <select name="active" defaultValue={active} className="input-field w-auto py-1.5 text-sm">
          <option value="">Everyone</option>
          <option value="1">Active today</option>
          <option value="7">Active this week</option>
          <option value="30">Active in 30 days</option>
        </select>
        <button type="submit" className="btn-secondary py-1.5 text-sm">
          Filter
        </button>
      </form>

      <p className="text-sm text-[color:var(--muted-foreground)]">
        {users.length} of {all.length} users. City is approximate, from the network they signed in from.
      </p>

      <div className="surface-panel overflow-x-auto p-0">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-[color:var(--border)] text-xs text-[color:var(--muted-foreground)]">
            <tr>
              <th className="px-4 py-2.5 font-medium">User</th>
              <th className="px-4 py-2.5 font-medium">Agency</th>
              <th className="px-4 py-2.5 font-medium">City</th>
              <th className="px-4 py-2.5 font-medium">App</th>
              <th className="px-4 py-2.5 font-medium">Last active</th>
              <th className="px-4 py-2.5 font-medium">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[color:var(--border)]">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-2.5">
                  <p className="font-medium">
                    {u.full_name || "—"}
                    {u.is_admin ? (
                      <span className="ml-2 rounded-full bg-[color:var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--brand-strong)]">ADMIN</span>
                    ) : null}
                  </p>
                  <p className="text-xs text-[color:var(--muted-foreground)]">{u.email}</p>
                </td>
                <td className="px-4 py-2.5">
                  <p>{u.agencies || "—"}</p>
                  <p className="text-xs capitalize text-[color:var(--muted-foreground)]">{u.roles?.replaceAll("_", " ")}</p>
                </td>
                <td className="px-4 py-2.5">{[u.last_city, u.last_region].filter(Boolean).join(", ") || "—"}</td>
                <td className="px-4 py-2.5 capitalize">{u.last_platform || "—"}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">{timeAgo(u.last_seen_at, now)}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(u.created_at)}</td>
              </tr>
            ))}
            {users.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-[color:var(--muted-foreground)]">
                  No users match.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
