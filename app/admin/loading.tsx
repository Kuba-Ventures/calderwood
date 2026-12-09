// Shown while /admin loads its numbers (one server round trip on first load;
// tab and range switches after that are instant, see admin-tabs.tsx).

export default function AdminLoading() {
  return (
    <div className="mx-auto max-w-wrap px-4 py-10 sm:px-8" role="status" aria-live="polite">
      <p className="text-lg font-semibold text-heading">Loading the latest numbers…</p>
      <div aria-hidden className="mt-6 h-36 animate-pulse rounded-2xl bg-tint2 motion-reduce:animate-none" />
      <div aria-hidden className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-2xl bg-tint2 motion-reduce:animate-none" />
        ))}
      </div>
    </div>
  );
}
