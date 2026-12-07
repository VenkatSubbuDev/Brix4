// Shared by the dashboard form and the portal; keep import-free.
export const PROJECT_STAGES = [
  { value: "upcoming", label: "Upcoming launch" },
  { value: "under_construction", label: "Under construction" },
  { value: "ready", label: "Ready to move" }
] as const;

export const projectStageLabel = (v: string) => PROJECT_STAGES.find((s) => s.value === v)?.label ?? v;
