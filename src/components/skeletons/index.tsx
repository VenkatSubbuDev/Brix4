// Page-shaped placeholders for loading.tsx files. They mirror the real layouts so nothing jumps when data arrives.

export function Bone({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />;
}

function Loading({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      {children}
      <span className="sr-only">Loading…</span>
    </div>
  );
}

function PageHeader({ actions = 1 }: { actions?: number }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-2">
        <Bone className="h-7 w-48" />
        <Bone className="h-4 w-32" />
      </div>
      <div className="flex gap-2">
        {Array.from({ length: actions }, (_, i) => (
          <Bone key={i} className="h-10 w-28" />
        ))}
      </div>
    </div>
  );
}

function Rows({ count = 8, avatar = false }: { count?: number; avatar?: boolean }) {
  return (
    <div className="surface-panel divide-y divide-[color:var(--border)] p-0">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
          {avatar ? <Bone className="h-9 w-9 shrink-0 rounded-full" /> : null}
          <div className="min-w-0 flex-1 space-y-2">
            <Bone className={`h-4 ${["w-1/2", "w-2/5", "w-3/5"][i % 3]}`} />
            <Bone className="h-3 w-2/3" />
          </div>
          <Bone className="hidden h-6 w-20 sm:block" />
          <Bone className="h-8 w-8 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function Stats({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="surface-panel space-y-3">
          <Bone className="h-3 w-24" />
          <Bone className="h-7 w-16" />
        </div>
      ))}
    </div>
  );
}

function Tabs({ count = 6 }: { count?: number }) {
  return (
    <div className="flex gap-2 overflow-hidden">
      {Array.from({ length: count }, (_, i) => (
        <Bone key={i} className="h-8 w-24 shrink-0 rounded-full" />
      ))}
    </div>
  );
}

/** Today / home: counts, then follow-up lists. */
export function DashboardSkeleton() {
  return (
    <Loading>
      <PageHeader actions={2} />
      <Stats />
      <div className="grid gap-6 lg:grid-cols-2">
        <Rows count={5} avatar />
        <Rows count={5} avatar />
      </div>
    </Loading>
  );
}

/** Leads, listings, team, owners, visits: header, filters, rows. */
export function ListSkeleton({ tabs = true, avatar = true }: { tabs?: boolean; avatar?: boolean }) {
  return (
    <Loading>
      <PageHeader actions={2} />
      {tabs ? <Tabs /> : null}
      <div className="flex flex-wrap gap-2">
        <Bone className="h-10 w-full max-w-sm" />
        <Bone className="h-10 w-32" />
        <Bone className="h-10 w-32" />
      </div>
      <Rows avatar={avatar} />
    </Loading>
  );
}

/** Listing cards in a grid. */
export function CardGridSkeleton() {
  return (
    <Loading>
      <PageHeader actions={2} />
      <Tabs count={4} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="surface-panel space-y-3">
            <Bone className="aspect-[4/3] w-full" />
            <Bone className="h-4 w-3/4" />
            <Bone className="h-3 w-1/2" />
            <div className="flex gap-2">
              <Bone className="h-6 w-16" />
              <Bone className="h-6 w-16" />
            </div>
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** A lead or a listing: title, main column with timeline, side panel. */
export function DetailSkeleton() {
  return (
    <Loading>
      <Bone className="h-4 w-20" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Bone className="h-8 w-64" />
          <Bone className="h-4 w-40" />
        </div>
        <div className="flex gap-2">
          <Bone className="h-10 w-24" />
          <Bone className="h-10 w-28" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <div className="surface-panel space-y-3">
            <Bone className="h-5 w-40" />
            <Bone className="h-24 w-full" />
            <Bone className="h-10 w-28" />
          </div>
          <Rows count={4} avatar />
        </div>
        <div className="space-y-4">
          <div className="surface-panel space-y-3">
            <Bone className="h-4 w-24" />
            <Bone className="h-10 w-full" />
          </div>
          <div className="surface-panel space-y-3">
            <Bone className="h-4 w-32" />
            <Bone className="h-16 w-full" />
            <Bone className="h-16 w-full" />
          </div>
        </div>
      </div>
    </Loading>
  );
}

/** Reports and admin overview: counts and bar panels. */
export function ReportSkeleton() {
  return (
    <Loading>
      <PageHeader />
      <Stats />
      <div className="grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="surface-panel space-y-3">
            <Bone className="h-5 w-40" />
            {Array.from({ length: 5 }, (_, j) => (
              <div key={j} className="flex items-center gap-3">
                <Bone className="h-3 w-24" />
                <Bone className="h-3 flex-1" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** Forms: add/edit lead or listing, settings. */
export function FormSkeleton() {
  return (
    <Loading>
      <PageHeader actions={0} />
      <div className="surface-panel grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="space-y-2">
            <Bone className="h-3 w-24" />
            <Bone className="h-10 w-full" />
          </div>
        ))}
      </div>
    </Loading>
  );
}
