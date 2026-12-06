// Client-safe: used by visit forms.
export const VISIT_TABS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "feedback", label: "Needs feedback" },
  { value: "done", label: "Done" },
  { value: "all", label: "All" }
] as const;

export const FEEDBACK = [
  { value: "liked", label: "Liked it" },
  { value: "maybe", label: "Maybe" },
  { value: "not_liked", label: "Didn't like it" }
] as const;
