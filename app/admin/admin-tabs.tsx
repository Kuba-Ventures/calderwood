"use client";

// Instant tab and time-range switching for /admin. The server renders every
// panel once (all tabs, all three ranges of Numbers); this only chooses which
// one shows and keeps the URL in step, so clicks need no server round trip.
// Every link keeps a real href (?tab=, ?range=), so the page still works
// without JavaScript, and links without data-tab/data-range (the practices
// pager, Open PDF) navigate normally.

import { useCallback, useEffect, useState } from "react";
import { ADMIN_TABS, adminHref, parseRange, parseTab, type AdminRange, type AdminTab } from "@/lib/admin/view";

type Panels = {
  numbers: Record<AdminRange, React.ReactNode>;
  practices: React.ReactNode;
  orders: React.ReactNode;
  health: React.ReactNode;
};

export function AdminTabs({
  initialTab,
  initialRange,
  page,
  issues,
  top,
  panels,
  footer,
}: {
  initialTab: AdminTab;
  initialRange: AdminRange;
  page: number;
  issues: number | null;
  top: React.ReactNode;
  panels: Panels;
  footer: React.ReactNode;
}) {
  const [tab, setTab] = useState(initialTab);
  const [range, setRange] = useState(initialRange);

  const go = useCallback(
    (next: { tab?: AdminTab; range?: AdminRange }) => {
      const t = next.tab ?? tab;
      const r = next.range ?? range;
      setTab(t);
      setRange(r);
      window.history.pushState(null, "", adminHref({ tab: t, range: r, page: t === "practices" ? page : 1 }));
      if (next.tab) window.scrollTo({ top: 0 });
    },
    [tab, range, page],
  );

  // Back and forward buttons.
  useEffect(() => {
    const onPop = () => {
      const q = new URLSearchParams(window.location.search);
      setTab(parseTab(q.get("tab") ?? undefined));
      setRange(parseRange(q.get("range") ?? undefined));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // One click handler for every tab and range link on the page.
  const onClick = (e: React.MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[data-tab], a[data-range]");
    if (!a) return;
    e.preventDefault();
    go({
      tab: a.dataset.tab ? parseTab(a.dataset.tab) : undefined,
      range: a.dataset.range ? parseRange(a.dataset.range) : undefined,
    });
  };

  const focusRing =
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

  return (
    <div onClick={onClick}>
      <header className="border-b border-line bg-paper">
        {top}
        <nav aria-label="Admin sections" className="mx-auto max-w-wrap overflow-x-auto px-2 sm:px-6">
          <ul className="mt-2 flex gap-1">
            {ADMIN_TABS.map((t) => {
              const on = t.id === tab;
              return (
                <li key={t.id} className="flex-none">
                  <a
                    href={adminHref({ tab: t.id, range })}
                    data-tab={t.id}
                    aria-current={on ? "page" : undefined}
                    className={`inline-flex min-h-[44px] items-center gap-2 border-b-[3px] px-3 text-base ${focusRing} ${
                      on
                        ? "border-brand font-bold text-heading"
                        : "border-transparent font-medium text-body hover:text-heading"
                    }`}
                  >
                    {t.label}
                    {t.id === "health" && issues !== null && issues > 0 && (
                      <span className="rounded-full bg-amber-100 px-2 text-sm font-semibold text-amber-900">
                        {issues}
                        <span className="sr-only"> {issues === 1 ? "issue" : "issues"}</span>
                      </span>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>

      <main className="mx-auto max-w-wrap px-4 py-6 sm:px-8">
        {tab === "numbers" ? panels.numbers[range] : panels[tab]}
        {footer}
      </main>
    </div>
  );
}
