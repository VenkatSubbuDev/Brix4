"use client";

import { useActionState, useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { ROLE_LABELS } from "@/lib/leads/constants";
import { changeRole, inviteMember, reassignLeads, removeMember, type TeamState } from "@/lib/team-actions";

function Message({ state }: { state: TeamState }) {
  if (state.error) return <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p>;
  if (state.message) return <p className="text-sm text-emerald-700 dark:text-emerald-300">{state.message}</p>;
  return null;
}

/** Copy the invite link, or open WhatsApp with it. Brix4 doesn't send email yet. */
export function InviteLink({ link, agency }: { link: string; agency: string }) {
  const [copied, setCopied] = useState(false);
  const text = `You're invited to join ${agency} on Brix4. Open this link to join: ${link}`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="max-w-full truncate rounded bg-[color:var(--surface-muted)] px-2 py-1 text-xs">{link}</code>
      <button
        type="button"
        className="btn-secondary px-2.5 py-1 text-xs"
        onClick={async () => {
          await navigator.clipboard.writeText(link);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy"}
      </button>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-secondary px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300"
      >
        <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
      </a>
    </div>
  );
}

export function InviteForm({ isOwner, agency }: { isOwner: boolean; agency: string }) {
  const [state, action, pending] = useActionState(inviteMember, {});
  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-wrap items-end gap-2">
        <label className="block min-w-[220px] flex-1 space-y-1.5">
          <span className="text-sm font-medium">Email</span>
          <input name="email" type="email" required className="input-field" placeholder="neha@gmail.com" />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Role</span>
          <select name="role" defaultValue="telecaller" className="input-field">
            {isOwner ? <option value="manager">Manager (sees all leads)</option> : null}
            <option value="telecaller">Telecaller (own leads)</option>
            <option value="field_agent">Field agent (own leads)</option>
          </select>
        </label>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Creating…" : "Create invite"}
        </button>
      </form>
      <Message state={state} />
      {state.link ? <InviteLink link={state.link} agency={agency} /> : null}
    </div>
  );
}

export function RoleForm({ userId, role }: { userId: string; role: string }) {
  const [state, action, pending] = useActionState(changeRole, {});
  return (
    <form action={action} className="flex items-center gap-1.5">
      <input type="hidden" name="user_id" value={userId} />
      <select
        name="role"
        defaultValue={role}
        className="input-field py-1 text-xs"
        disabled={pending}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        aria-label="Role"
      >
        {Object.entries(ROLE_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      {state.error ? <span className="text-xs text-rose-600">{state.error}</span> : null}
    </form>
  );
}

export function RemoveForm({ userId, name }: { userId: string; name: string }) {
  const [state, action, pending] = useActionState(removeMember, {});
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Remove ${name} from the agency? Their open leads become unassigned.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="user_id" value={userId} />
      <button type="submit" className="text-xs text-rose-600 hover:underline" disabled={pending}>
        Remove
      </button>
      {state.error ? <span className="ml-1 text-xs text-rose-600">{state.error}</span> : null}
    </form>
  );
}

export function ReassignForm({ members, unassigned }: { members: { id: string; name: string; open: number }[]; unassigned: number }) {
  const [state, action, pending] = useActionState(reassignLeads, {});
  const options = [{ id: "unassigned", name: "Unassigned", open: unassigned }, ...members];
  return (
    <div className="space-y-2">
      <form action={action} className="flex flex-wrap items-end gap-2">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Move open leads from</span>
          <select name="from" className="input-field" defaultValue={unassigned ? "unassigned" : members[0]?.id}>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.open})
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">to</span>
          <select name="to" className="input-field" defaultValue={members[0]?.id}>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn-secondary" disabled={pending}>
          {pending ? "Moving…" : "Move leads"}
        </button>
      </form>
      <Message state={state} />
    </div>
  );
}
