// /admin: read-only internal dashboard. Locked behind the admin password
// (requireAdminPage). All data is read on the server with the service-role
// key and Stripe secret key (lib/admin/data.ts); only rendered HTML reaches
// the browser. No buttons here change anything except "Sign out".

import Link from "next/link";
import { requireAdminPage } from "@/lib/admin/guard";
import { loadAdminData, type Section } from "@/lib/admin/data";
import type { WindowValues } from "@/lib/admin/metrics";
import {
  formatDate,
  formatDateTime,
  formatUsdCents,
  parsePage,
  type Label,
  type Tone,
} from "@/lib/admin/status";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const TONE_CLASSES: Record<Tone, string> = {
  ok: "border-green-700 bg-green-50 text-green-900",
  warn: "border-amber-700 bg-amber-50 text-amber-950",
  bad: "border-red-700 bg-red-50 text-red-900",
  neutral: "border-ink-300 bg-canvas-tint2 text-ink-800",
};

function Badge({ label }: { label: Label }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded border px-2 py-0.5 text-base font-medium ${TONE_CLASSES[label.tone]}`}
    >
      {label.text}
    </span>
  );
}

function TestBadge({ reason }: { reason: string | null }) {
  if (!reason) return null;
  return (
    <span
      title={reason}
      className="ml-2 inline-block whitespace-nowrap rounded border border-ink-400 bg-canvas-tint2 px-2 py-0.5 text-sm font-semibold uppercase tracking-wide text-ink-800"
    >
      Test<span className="sr-only">: {reason}</span>
    </span>
  );
}

function SectionError({ section }: { section: Section<unknown> }) {
  if (section.ok) return null;
  return (
    <p role="alert" className="rounded-md border-2 border-red-700 bg-red-50 px-4 py-3 text-base text-red-900">
      Could not load this section: {section.error}
    </p>
  );
}

function SectionHeading({ id, title, intro }: { id: string; title: string; intro: string }) {
  return (
    <div className="mb-5">
      <h2 id={id} className="scroll-mt-6 text-2xl font-semibold tracking-tightish text-ink-900">
        {title}
      </h2>
      <p className="mt-1 max-w-prose text-lg leading-relaxed text-ink-700">{intro}</p>
    </div>
  );
}

function Tile({
  title,
  meaning,
  values,
  test,
  format,
}: {
  title: string;
  meaning: string;
  values: WindowValues;
  test: WindowValues;
  format: (n: number) => string;
}) {
  const cells: Array<[string, number | null]> = [
    ["Last 7 days", values.d7],
    ["Last 30 days", values.d30],
    ["All time", values.all],
  ];
  return (
    <div className="rounded-lg border border-canvas-border bg-canvas p-5 shadow-sm">
      <h3 className="text-xl font-semibold text-ink-900">{title}</h3>
      <p className="mt-1 text-base leading-snug text-ink-700">{meaning}</p>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        {cells.map(([label, value]) => (
          <div key={label}>
            <dt className="text-base font-medium text-ink-700">{label}</dt>
            <dd className="mt-1 font-data text-2xl font-semibold text-ink-900 sm:text-3xl">
              {value === null ? (
                <span className="text-base font-medium text-ink-700">Not recorded</span>
              ) : (
                format(value)
              )}
            </dd>
          </div>
        ))}
      </dl>
      {test.all > 0 && (
        <p className="mt-4 border-t border-canvas-border pt-3 text-base text-ink-700">
          Not counted above: {format(test.all)} from team and test accounts (all time).
        </p>
      )}
    </div>
  );
}

const count = (n: number) => n.toLocaleString("en-US");

function unlockLabel(kind: "paid" | "promo" | "none"): Label {
  if (kind === "paid") return { text: "Paid", tone: "ok" };
  if (kind === "promo") return { text: "Promo ($0)", tone: "ok" };
  return { text: "Not unlocked", tone: "neutral" };
}

const linkClass =
  "rounded-sm font-medium text-accent underline underline-offset-2 hover:text-accent-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-900";

const thClass = "px-3 py-3 text-left text-base font-semibold text-ink-900";
const tdClass = "px-3 py-3 align-top text-base text-ink-800";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined };
}) {
  requireAdminPage();

  const page = parsePage(searchParams.page);
  const data = await loadAdminData(page);
  const health = data.health;

  return (
    <div>
      <header className="border-b border-canvas-border bg-canvas">
        <div className="mx-auto flex max-w-wrap flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <div>
            <p className="text-base font-semibold text-ink-700">New Fee Schedule</p>
            <h1 className="text-3xl font-semibold tracking-tightish text-ink-900">Admin</h1>
          </div>
          <form method="post" action="/api/admin/logout">
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center rounded-md border-2 border-ink-900 bg-canvas px-4 py-2 text-base font-semibold text-ink-900 hover:bg-canvas-tint focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-900"
            >
              Sign out
            </button>
          </form>
        </div>
        <nav aria-label="Admin sections" className="mx-auto max-w-wrap px-4 pb-3 sm:px-8">
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-lg">
            {[
              ["#numbers", "Numbers"],
              ["#practices", "Practices"],
              ["#orders", "Orders"],
              ["#health", "Health"],
            ].map(([href, label]) => (
              <li key={href}>
                <a href={href} className={`inline-block py-2 ${linkClass}`}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="mx-auto max-w-wrap space-y-14 px-4 py-8 sm:px-8">
        <p className="text-base text-ink-700">
          Read only. Loaded {formatDateTime(data.generatedAt)}. Reload the page for fresh numbers.
          {data.stripe.mode === "test" && " Stripe on this deployment is in test mode."}
        </p>

        {data.setupError && (
          <p role="alert" className="rounded-md border-2 border-red-700 bg-red-50 px-4 py-3 text-lg text-red-900">
            The database is not connected on this deployment: {data.setupError}
          </p>
        )}

        {/* ------------------------------------------------ Numbers */}
        <section aria-labelledby="numbers">
          <SectionHeading
            id="numbers"
            title="Numbers"
            intro="Real customers only. Team accounts, seed data and Stripe test orders are left out and shown on their own line under each number."
          />
          <SectionError section={data.tiles} />
          {data.tiles.ok && (
            <>
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                <Tile
                  title="Revenue"
                  meaning="Money collected for reports."
                  values={data.tiles.data.tiles.real.revenueCents}
                  test={data.tiles.data.tiles.test.revenueCents}
                  format={formatUsdCents}
                />
                <Tile
                  title="Paid reports"
                  meaning="Reports unlocked with a card payment."
                  values={data.tiles.data.tiles.real.paid}
                  test={data.tiles.data.tiles.test.paid}
                  format={count}
                />
                <Tile
                  title="Promo redemptions"
                  meaning="Reports unlocked for $0 with a promo code."
                  values={data.tiles.data.tiles.real.promos}
                  test={data.tiles.data.tiles.test.promos}
                  format={count}
                />
                <Tile
                  title="Signups"
                  meaning="Practices that created an account."
                  values={data.tiles.data.tiles.real.signups}
                  test={data.tiles.data.tiles.test.signups}
                  format={count}
                />
                <Tile
                  title="Reports generated"
                  meaning="Practices with a finished report. The database does not record when a report was made, so only the total is shown."
                  values={data.tiles.data.tiles.real.reports}
                  test={data.tiles.data.tiles.test.reports}
                  format={count}
                />
              </div>
              <ul className="mt-5 max-w-prose list-disc space-y-1 pl-6 text-base leading-relaxed text-ink-700">
                <li>Paid, promo and revenue count from the day the report was unlocked.</li>
                {data.tiles.data.tiles.revenueEstimated && (
                  <li>Some revenue uses the $199 list price because Stripe had no amount for that order.</li>
                )}
                {data.stripe.note && <li>{data.stripe.note}</li>}
                {data.tiles.data.capped && <li>Counts cover the newest 5,000 practices only.</li>}
              </ul>
            </>
          )}
        </section>

        {/* ------------------------------------------------ Practices */}
        <section aria-labelledby="practices">
          <SectionHeading
            id="practices"
            title="Practices"
            intro="Every signup, newest first. Report links open the stored PDF in a new tab."
          />
          <SectionError section={data.practices} />
          {data.practices.ok && (
            <>
              {data.practices.data.rows.length === 0 ? (
                <p className="text-lg text-ink-800">No practices on this page.</p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-canvas-border bg-canvas">
                  <table className="min-w-[1000px] w-full border-collapse">
                    <caption className="sr-only">Practices, newest first</caption>
                    <thead className="border-b-2 border-canvas-border bg-canvas-tint">
                      <tr>
                        <th scope="col" className={thClass}>Practice</th>
                        <th scope="col" className={thClass}>Email</th>
                        <th scope="col" className={thClass}>ZIP</th>
                        <th scope="col" className={thClass}>Signed up</th>
                        <th scope="col" className={thClass}>Upload</th>
                        <th scope="col" className={thClass}>Report</th>
                        <th scope="col" className={thClass}>Paid or promo</th>
                        <th scope="col" className={thClass}>Report link</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.practices.data.rows.map((r) => (
                        <tr key={r.id} className="border-b border-canvas-border last:border-0">
                          <td className={`${tdClass} font-medium text-ink-900`}>
                            {r.name ?? "No name"}
                            <TestBadge reason={r.test} />
                          </td>
                          <td className={`${tdClass} break-all`}>{r.email}</td>
                          <td className={`${tdClass} font-data`}>{r.zip}</td>
                          <td className={`${tdClass} whitespace-nowrap`}>{formatDate(r.signedUp)}</td>
                          <td className={tdClass}><Badge label={r.upload} /></td>
                          <td className={tdClass}><Badge label={r.report} /></td>
                          <td className={tdClass}><Badge label={unlockLabel(r.unlock)} /></td>
                          <td className={tdClass}>
                            {r.pdfUrl ? (
                              <a href={r.pdfUrl} target="_blank" rel="noreferrer" className={linkClass}>
                                Open PDF<span className="sr-only"> for {r.name ?? r.email} (opens in a new tab)</span>
                              </a>
                            ) : (
                              <span className="text-ink-700">No report</span>
                            )}
                            {r.shareToken && (
                              <>
                                <br />
                                <a href={`/r/${r.shareToken}`} target="_blank" rel="noreferrer" className={linkClass}>
                                  Shared view<span className="sr-only"> (opens in a new tab)</span>
                                </a>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Pager
                page={data.practices.data.page}
                pageSize={data.practices.data.pageSize}
                total={data.practices.data.total}
              />
            </>
          )}
        </section>

        {/* ------------------------------------------------ Orders */}
        <section aria-labelledby="orders">
          <SectionHeading
            id="orders"
            title="Orders"
            intro="The 50 most recent unlocks: card payments and $0 promo codes. Test orders are labeled and are not in the revenue numbers."
          />
          <SectionError section={data.orders} />
          {data.orders.ok &&
            (data.orders.data.length === 0 ? (
              <p className="text-lg text-ink-800">No orders yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-canvas-border bg-canvas">
                <table className="min-w-[820px] w-full border-collapse">
                  <caption className="sr-only">Recent orders, newest first</caption>
                  <thead className="border-b-2 border-canvas-border bg-canvas-tint">
                    <tr>
                      <th scope="col" className={thClass}>Date</th>
                      <th scope="col" className={thClass}>Practice</th>
                      <th scope="col" className={thClass}>Type</th>
                      <th scope="col" className={`${thClass} text-right`}>Amount</th>
                      <th scope="col" className={thClass}>Stripe reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.orders.data.map((o) => (
                      <tr key={o.practiceId} className="border-b border-canvas-border last:border-0">
                        <td className={`${tdClass} whitespace-nowrap`}>{formatDateTime(o.paidAt)}</td>
                        <td className={tdClass}>
                          <span className="font-medium text-ink-900">{o.name ?? "No name"}</span>
                          <TestBadge reason={o.test} />
                          <br />
                          <span className="break-all">{o.email}</span>
                        </td>
                        <td className={tdClass}><Badge label={unlockLabel(o.kind)} /></td>
                        <td className={`${tdClass} whitespace-nowrap text-right font-data text-lg font-semibold text-ink-900`}>
                          {formatUsdCents(o.amountCents)}
                          {o.amountEstimated && <span className="block text-sm font-normal text-ink-700">list price</span>}
                        </td>
                        <td className={`${tdClass} break-all font-data text-ink-700`}>{o.reference ?? "None"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
        </section>

        {/* ------------------------------------------------ Health */}
        <section aria-labelledby="health">
          <SectionHeading
            id="health"
            title="Health"
            intro="Things that may need a look: uploads that did not read well, reports flagged Check upload, stuck reports, AI service checks and payments that did not unlock a report."
          />
          {health === null ? (
            <p className="text-lg text-ink-800">Health checks need the database connection.</p>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <HealthCard title="AI service (PDF reading)" section={health.ai}>
                {(d) =>
                  d.latest.length === 0 ? (
                    <Empty text="No checks in the last 24 hours. The 10 minute health check may not be running." />
                  ) : (
                    <ul className="space-y-3">
                      {d.latest.map((c) => (
                        <li key={c.service} className="text-base text-ink-800">
                          <Badge
                            label={{
                              text: c.status === "working" ? "Working" : c.status === "down" ? "Down" : "Unknown",
                              tone: c.status === "working" ? "ok" : c.status === "down" ? "bad" : "warn",
                            }}
                          />{" "}
                          <span className="font-medium text-ink-900">{c.service}</span>, checked{" "}
                          {formatDateTime(c.checkedAt)}
                          {c.failureKind && <span className="block">Reason: {c.failureKind.replace(/_/g, " ")}</span>}
                          {c.failureDetail && <span className="block break-words text-ink-700">{c.failureDetail}</span>}
                        </li>
                      ))}
                      <li className="text-base text-ink-700">Failed checks in the last 24 hours: {d.downLast24h}</li>
                    </ul>
                  )
                }
              </HealthCard>

              <HealthCard title="Reports flagged Check upload" section={health.flagged}>
                {(d) => (
                  <>
                    <p className="mb-3 text-base text-ink-700">
                      The fees look like averages or contracted rates, so the report hides its dollar teaser.
                      Checked {d.scanned} report{d.scanned === 1 ? "" : "s"}
                      {d.capped ? " (the limit)" : ""}.
                    </p>
                    {d.reports.length === 0 ? (
                      <Empty text="No flagged reports." />
                    ) : (
                      <ul className="space-y-2">
                        {d.reports.map((r) => (
                          <li key={r.practiceId} className="text-base text-ink-800">
                            <span className="font-medium text-ink-900">{r.name ?? "No name"}</span>{" "}
                            <span className="break-all">{r.email ?? "unknown email"}</span>
                            {r.pdfUrl && (
                              <>
                                {" "}
                                <a href={r.pdfUrl} target="_blank" rel="noreferrer" className={linkClass}>
                                  Open PDF<span className="sr-only"> (opens in a new tab)</span>
                                </a>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </HealthCard>

              <HealthCard title="Uploads that did not read well" section={health.parseProblems}>
                {(d) =>
                  d.length === 0 ? (
                    <Empty text="No failed or low-confidence uploads." />
                  ) : (
                    <ul className="space-y-3">
                      {d.map((p, i) => (
                        <li key={i} className="text-base text-ink-800">
                          <Badge
                            label={{
                              text: p.confidence === "failed" ? "Failed" : "Low confidence",
                              tone: p.confidence === "failed" ? "bad" : "warn",
                            }}
                          />{" "}
                          {p.file}, <span className="break-all">{p.email ?? "unknown practice"}</span>,{" "}
                          {formatDate(p.at)}
                          {p.notes && <span className="block break-words text-ink-700">{p.notes}</span>}
                        </li>
                      ))}
                    </ul>
                  )
                }
              </HealthCard>

              <HealthCard title="Reports still building" section={health.stuck}>
                {(d) => (
                  <>
                    <p className="mb-3 text-base text-ink-700">
                      A report normally finishes in under a minute. One that stays here likely failed part way.
                    </p>
                    {d.length === 0 ? (
                      <Empty text="Nothing stuck." />
                    ) : (
                      <ul className="space-y-2">
                        {d.map((s) => (
                          <li key={s.email} className="text-base text-ink-800">
                            <span className="font-medium text-ink-900">{s.name ?? "No name"}</span>{" "}
                            <span className="break-all">{s.email}</span>,{" "}
                            {s.status === "parsing" ? "building report" : "building PDF"}, signed up{" "}
                            {formatDate(s.signedUp)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </HealthCard>

              <HealthCard title="Pipeline error log" section={health.pipelineErrors}>
                {(d) =>
                  d.length === 0 ? (
                    <Empty text="No errors logged. Note: the app does not write to this log yet, so this stays empty." />
                  ) : (
                    <ul className="space-y-3">
                      {d.map((e, i) => (
                        <li key={i} className="text-base text-ink-800">
                          <span className="font-medium text-ink-900">{e.phase}</span>, {formatDateTime(e.at)}
                          {e.email && <span className="break-all">, {e.email}</span>}
                          <span className="block break-words text-ink-700">{e.message}</span>
                        </li>
                      ))}
                    </ul>
                  )
                }
              </HealthCard>

              <div className="rounded-lg border border-canvas-border bg-canvas p-5">
                <h3 className="text-xl font-semibold text-ink-900">Payments that did not unlock a report</h3>
                <p className="mb-3 mt-1 text-base text-ink-700">
                  Completed Stripe checkouts whose practice is not marked paid. Usually means the Stripe webhook failed.
                </p>
                {health.unmatchedStripe.length === 0 ? (
                  <Empty text={data.stripe.note ? "Nothing found in the Stripe data we could read." : "None."} />
                ) : (
                  <ul className="space-y-2">
                    {health.unmatchedStripe.map((s) => (
                      <li key={s.sessionId} className="text-base text-ink-800">
                        <Badge label={{ text: "Not unlocked", tone: "bad" }} />{" "}
                        <span className="break-all">{s.email ?? "unknown email"}</span>,{" "}
                        {s.amountTotalCents !== null ? formatUsdCents(s.amountTotalCents) : "amount unknown"},{" "}
                        {formatDateTime(s.createdIso)}
                        {!s.livemode && " (test mode)"}
                        <span className="block break-all font-data text-ink-700">{s.sessionId}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="text-base text-ink-800">{text}</p>;
}

function HealthCard<T>({
  title,
  section,
  children,
}: {
  title: string;
  section: Section<T>;
  children: (data: T) => React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-canvas-border bg-canvas p-5">
      <h3 className="mb-2 text-xl font-semibold text-ink-900">{title}</h3>
      {section.ok ? children(section.data) : <SectionError section={section} />}
    </div>
  );
}

function Pager({ page, pageSize, total }: { page: number; pageSize: number; total: number }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  const buttonClass =
    "inline-flex min-h-[44px] items-center rounded-md border-2 border-ink-900 bg-canvas px-4 py-2 text-base font-semibold text-ink-900 hover:bg-canvas-tint focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-900";
  return (
    <nav aria-label="Practices pages" className="mt-4 flex flex-wrap items-center gap-4">
      <p className="text-base text-ink-800">
        Showing {first} to {last} of {total.toLocaleString("en-US")}
      </p>
      {page > 1 && (
        <Link href={`/admin?page=${page - 1}#practices`} className={buttonClass}>
          Newer
        </Link>
      )}
      {page < pages && (
        <Link href={`/admin?page=${page + 1}#practices`} className={buttonClass}>
          Older
        </Link>
      )}
    </nav>
  );
}
