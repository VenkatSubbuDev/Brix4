"use client";

/** Deletes a listing for good, so it asks first. */
export function DeleteListingButton({ title, action }: { title: string; action: () => Promise<void> }) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Delete "${title}"? This can't be undone. To only hide it, mark it rented or sold instead.`)) e.preventDefault();
      }}
    >
      <button type="submit" className="text-sm text-rose-600 hover:underline dark:text-rose-300">
        Delete this listing
      </button>
    </form>
  );
}
