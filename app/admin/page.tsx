// /admin: read-only internal dashboard ("daylight console": white header,
// tabs, the site's indigo). Locked behind the admin email + password
// (requireAdminPage). All data is read on the server with the service-role
// key and Stripe secret key (lib/admin/data.ts); only rendered HTML reaches
// the browser. Tabs and the time range are plain links (?tab=, ?range=), so
// the page works without JavaScript. Nothing here changes data except
// "Sign out".

import Image from "next/image";
import Link from "next/link";
import { requireAdminPage } from "@/lib/admin/guard";
import { loadAdminData, type AdminData, type Section } from "@/lib/admin/data";
import type { WindowValues } from "@/lib/admin/metrics";
import { parseExtraTestEmails, testReason } from "@/lib/admin/test-orders";
import {
  formatDate,
  formatDateTime,
  formatUsdCents,
  parsePage,
  type Label,
  type Tone,
} from "@/lib/admin/status";
import {
  ADMIN_RANGES,
  ADMIN_TABS,
  adminHref,
  parseRange,
  parseTab,
  pickWindow,
  rangeLong,
  realHealthIssues,
  type AdminRange,
} from "@/lib/admin/view";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// ---------------------------------------------------------------- Shared styles

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const linkClass = `rounded-sm font-semibold text-brand-deep underline underline-offset-2 hover:text-brand ${focusRing}`;
const buttonClass = `inline-flex min-h-[44px] items-center rounded-[10px] border-[1.5px] border-ink-200 bg-paper px-4 text-base font-semibold text-heading hover:border-brand hover:text-brand-deep ${focusRing}`;
const cardClass = "rounded-2xl border border-line bg-paper shadow-[0_10px_30px_-22px_rgba(14,19,48,0.35)]";
const thClass = "bg-tint px-4 py-3 text-left text-base font-semibold text-body";
const tdClass = "border-t border-line px-4 py-3 align-top text-base text-heading";

const TONE_CLASSES: Record<Tone, string> = {
  ok: "bg-green-50 text-green-800 ring-green-700/20",
  warn: "bg-amber-50 text-amber-900 ring-amber-700/25",
  bad: "bg-red-50 text-red-800 ring-red-700/25",
  neutral: "bg-tint2 text-body ring-ink-300/40",
};

const count = (n: number) => n.toLocaleString("en-US");

// ---------------------------------------------------------------- Small pieces

function Pill({ label }: { label: Label }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-3 py-0.5 text-base font-semibold ring-1 ring-inset ${TONE_CLASSES[label.tone]}`}
    >
      {label.text}
    </span>
  );
}

function TestPill({ reason }: { reason: string | null }) {
  if (!reason) return null;
  return (
    <span
      title={reason}
      className="ml-2 inline-block whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-sm font-semibold text-amber-900 ring-1 ring-inset ring-amber-700/25"
    >
      Test<span className="sr-only">: {reason}</span>
    </span>
  );
}

function SectionError({ section }: { section: Section<unknown> }) {
  if (section.ok) return null;
  return (
    <p role="alert" className="rounded-xl border-2 border-red-700 bg-red-50 px-4 py-3 text-base text-red-900">
      Could not load this section: {section.error}
    </p>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="text-base text-body">{text}</p>;
}

function unlockLabel(kind: "paid" | "promo" | "none"): Label {
  if (kind === "paid") return { text: "Paid", tone: "ok" };
  if (kind === "promo") return { text: "Promo ($0)", tone: "ok" };
  return { text: "Not unlocked", tone: "neutral" };
}

function PageHead({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 id={id} className="text-3xl font-bold tracking-tighter2 text-heading">
          {title}
        </h2>
        <p className="mt-2 max-w-prose text-lg leading-relaxed text-body">{intro}</p>
      </div>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- Page

export default async function AdminPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined };
}) {
  const email = requireAdminPage();

  const tab = parseTab(searchParams.tab);
  const range = parseRange(searchParams.range);
  const page = parsePage(searchParams.page);
  const data = await loadAdminData(page);
  const extraTestEmails = parseExtraTestEmails(process.env.ADMIN_TEST_EMAILS);
  const issues = realHealthIssues(data.health, extraTestEmails);

  return (
    <div>
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-wrap flex-wrap items-center justify-between gap-4 px-4 pt-5 sm:px-8">
          <Link href="/admin" className={`flex items-center gap-3 rounded-md ${focusRing}`}>
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-tint2">
              <Image src="/logo.png" alt="" width={24} height={28} className="h-7 w-auto" />
            </span>
            <span className="text-xl font-bold text-heading">
              New Fee Schedule admin
            </span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <span className="hidden text-base text-body md:inline">{email}</span>
            <a href="/" className={buttonClass}>
              Site
            </a>
            <form method="post" action="/api/admin/logout">
              <button type="submit" className={buttonClass}>
                Sign out
              </button>
            </form>
          </div>
        </div>
        <nav aria-label="Admin sections" className="mx-auto max-w-wrap overflow-x-auto px-2 sm:px-6">
          <ul className="mt-3 flex gap-1">
            {ADMIN_TABS.map((t) => {
              const on = t.id === tab;
              return (
                <li key={t.id} className="flex-none">
                  <Link
                    href={adminHref({ tab: t.id, range })}
                    aria-current={on ? "page" : undefined}
                    className={`inline-flex min-h-[48px] items-center gap-2 border-b-[3px] px-3 text-lg ${focusRing} ${
                      on
                        ? "border-brand font-bold text-heading"
                        : "border-transparent font-medium text-body hover:text-heading"
                    }`}
                  >
                    {t.label}
                    {t.id === "health" && issues !== null && issues > 0 && (
                      <span className="rounded-full bg-amber-100 px-2 text-base font-semibold text-amber-900">
                        {issues}
                        <span className="sr-only"> {issues === 1 ? "issue" : "issues"}</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>

      <main className="mx-auto max-w-wrap px-4 py-6 sm:px-8 sm:py-8">
        {data.setupError && (
          <p role="alert" className="mb-6 rounded-xl border-2 border-red-700 bg-red-50 px-4 py-3 text-lg text-red-900">
            The database is not connected on this deployment: {data.setupError}
          </p>
        )}

        {tab === "numbers" && <NumbersTab data={data} range={range} issues={issues} />}
        {tab === "practices" && <PracticesTab data={data} range={range} />}
        {tab === "orders" && <OrdersTab data={data} />}
        {tab === "health" && <HealthTab data={data} extraTestEmails={extraTestEmails} />}

        <p className="mt-10 text-base text-body">
          Read only. Loaded {formatDateTime(data.generatedAt)}. Reload the page for fresh numbers.
          {data.stripe.mode === "test" && " Stripe on this deployment is in test mode."}
        </p>
      </main>
    </div>
  );
}

// ---------------------------------------------------------------- Numbers

function RangeSwitch({ range }: { range: AdminRange }) {
  return (
    <nav aria-label="Time range" className="flex rounded-xl border-[1.5px] border-line bg-paper p-1">
      {ADMIN_RANGES.map((r) => {
        const on = r.id === range;
        return (
          <Link
            key={r.id}
            href={adminHref({ tab: "numbers", range: r.id })}
            aria-current={on ? "true" : undefined}
            className={`inline-flex min-h-[44px] items-center rounded-lg px-4 text-base font-semibold ${focusRing} ${
              on ? "bg-brand text-white" : "text-body hover:text-heading"
            }`}
          >
            {r.label}
          </Link>
        );
      })}
    </nav>
  );
}

function StatTile({
  title,
  meaning,
  values,
  test,
  range,
  format,
}: {
  title: string;
  meaning: string;
  values: WindowValues;
  test: WindowValues;
  range: AdminRange;
  format: (n: number) => string;
}) {
  const value = pickWindow(values, range);
  const testValue = pickWindow(test, range) ?? test.all;
  return (
    <div className={`${cardClass} p-5`}>
      <h3 className="text-base font-semibold text-body">{title}</h3>
      <p className="mt-1 text-3xl font-extrabold tracking-tightish text-heading">
        {format(value ?? values.all)}
      </p>
      <p className="mt-1 text-base leading-snug text-body">
        {value === null ? "All time. The database does not record when." : meaning}
      </p>
      {testValue > 0 && (
        <p className="mt-3 border-t border-line pt-2 text-base text-body">
          +{format(testValue)} test, not counted
        </p>
      )}
    </div>
  );
}

function NumbersTab({ data, range, issues }: { data: AdminData; range: AdminRange; issues: number | null }) {
  const when = rangeLong(range);
  return (
    <section aria-labelledby="numbers-title">
      <PageHead
        id="numbers-title"
        title="Numbers"
        intro="Real customers only. Team accounts, seed data and Stripe test orders are left out."
      >
        <RangeSwitch range={range} />
      </PageHead>

      <SectionError section={data.tiles} />
      {data.tiles.ok &&
        (() => {
          const { real, test, revenueEstimated } = data.tiles.data.tiles;
          const revenue = pickWindow(real.revenueCents, range) ?? 0;
          const paid = pickWindow(real.paid, range) ?? 0;
          const promos = pickWindow(real.promos, range) ?? 0;
          const signups = pickWindow(real.signups, range) ?? 0;
          const compare =
            range === "all"
              ? `${formatUsdCents(real.revenueCents.d30 ?? 0)} in the last 30 days`
              : `${formatUsdCents(real.revenueCents.all)} all time`;
          return (
            <>
              <div className="grid gap-6 rounded-2xl bg-gradient-to-br from-brand to-brand-deep px-6 py-6 text-white sm:px-8 md:grid-cols-[1.2fr_1fr] md:items-end">
                <div>
                  <p className="text-lg font-semibold text-indigo-100">
                    Revenue, {range === "all" ? "all time" : when.replace("the last", "last")}
                  </p>
                  <p className="mt-2 text-5xl font-extrabold leading-none tracking-tighter2 sm:text-[56px]">
                    {formatUsdCents(revenue)}
                  </p>
                  <p className="mt-3 text-lg text-indigo-100">{compare}</p>
                </div>
                <p className="text-lg leading-relaxed text-white [text-wrap:balance]">
                  {count(paid)} paid {paid === 1 ? "report" : "reports"} and {count(promos)} promo{" "}
                  {promos === 1 ? "unlock" : "unlocks"} from {count(signups)} {signups === 1 ? "signup" : "signups"}
                  {range === "all" ? " so far." : ` in ${when}.`}
                </p>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatTile title="Paid reports" meaning="Unlocked with a card payment." values={real.paid} test={test.paid} range={range} format={count} />
                <StatTile title="Promo redemptions" meaning="Unlocked for $0 with a promo code." values={real.promos} test={test.promos} range={range} format={count} />
                <StatTile title="Signups" meaning="Practices that created an account." values={real.signups} test={test.signups} range={range} format={count} />
                <StatTile title="Reports generated" meaning="Practices with a finished report." values={real.reports} test={test.reports} range={range} format={count} />
              </div>

              <ul className="mt-4 max-w-prose list-disc space-y-1 pl-6 text-base leading-relaxed text-body">
                <li>Paid, promo and revenue count from the day the report was unlocked.</li>
                {test.revenueCents.all > 0 && (
                  <li>
                    Not counted in revenue: {formatUsdCents(test.revenueCents.all)} from team and test orders (all
                    time).
                  </li>
                )}
                {revenueEstimated && <li>Some revenue uses the $199 list price because Stripe had no amount for that order.</li>}
                {data.stripe.note && <li>{data.stripe.note}</li>}
                {data.tiles.data.capped && <li>Counts cover the newest 5,000 practices only.</li>}
              </ul>
            </>
          );
        })()}

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[2fr_1fr]">
        <div className={`${cardClass} p-5 sm:p-6`}>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-xl font-bold text-heading">Newest practices</h3>
            <Link href={adminHref({ tab: "practices", range })} className={linkClass}>
              See all practices
            </Link>
          </div>
          <SectionError section={data.practices} />
          {data.practices.ok &&
            (data.practices.data.rows.length === 0 ? (
              <Empty text="No practices yet." />
            ) : (
              <ul>
                {data.practices.data.rows.slice(0, 5).map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-3 first:border-0"
                  >
                    <span>
                      <span className="font-semibold text-heading">{r.name ?? "No name"}</span>
                      <TestPill reason={r.test} />
                      <span className="block text-base text-body">Signed up {formatDate(r.signedUp)}</span>
                    </span>
                    <Pill label={unlockLabel(r.unlock)} />
                  </li>
                ))}
              </ul>
            ))}
        </div>

        <div className={`${cardClass} p-5 sm:p-6`}>
          <h3 className="text-xl font-bold text-heading">Health</h3>
          {issues === null ? (
            <p className="mt-2 text-base text-body">Health checks need the database connection.</p>
          ) : (
            <p className="mt-2 flex items-center gap-2 text-lg text-heading">
              <span aria-hidden className={`h-3 w-3 flex-none rounded-full ${issues === 0 ? "bg-green-600" : "bg-amber-500"}`} />
              {issues === 0
                ? "All clear. Nothing needs a look."
                : `${issues} ${issues === 1 ? "thing needs" : "things need"} a look.`}
            </p>
          )}
          <Link href={adminHref({ tab: "health", range })} className={`mt-4 inline-block ${linkClass}`}>
            Open health checks
          </Link>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Practices

function PracticesTab({ data, range }: { data: AdminData; range: AdminRange }) {
  return (
    <section aria-labelledby="practices-title">
      <PageHead
        id="practices-title"
        title="Practices"
        intro="Every signup, newest first. Report links open the stored PDF in a new tab."
      />
      <SectionError section={data.practices} />
      {data.practices.ok && (
        <>
          {data.practices.data.rows.length === 0 ? (
            <Empty text="No practices on this page." />
          ) : (
            <div className={`${cardClass} overflow-x-auto`}>
              <table className="w-full min-w-[1000px] border-collapse">
                <caption className="sr-only">Practices, newest first</caption>
                <thead>
                  <tr>
                    <th scope="col" className={`${thClass} min-w-[13rem]`}>Practice</th>
                    <th scope="col" className={thClass}>Email</th>
                    <th scope="col" className={thClass}>ZIP</th>
                    <th scope="col" className={thClass}>Signed up</th>
                    <th scope="col" className={thClass}>Upload</th>
                    <th scope="col" className={thClass}>Report</th>
                    <th scope="col" className={thClass}>Paid or promo</th>
                    <th scope="col" className={`${thClass} whitespace-nowrap`}>Report link</th>
                  </tr>
                </thead>
                <tbody>
                  {data.practices.data.rows.map((r) => (
                    <tr key={r.id}>
                      <td className={`${tdClass} font-semibold`}>
                        {r.name ?? "No name"}
                        <TestPill reason={r.test} />
                      </td>
                      <td className={`${tdClass} whitespace-nowrap`}>{r.email}</td>
                      <td className={`${tdClass} font-data`}>{r.zip}</td>
                      <td className={`${tdClass} whitespace-nowrap`}>{formatDate(r.signedUp)}</td>
                      <td className={tdClass}><Pill label={r.upload} /></td>
                      <td className={tdClass}><Pill label={r.report} /></td>
                      <td className={tdClass}><Pill label={unlockLabel(r.unlock)} /></td>
                      <td className={tdClass}>
                        {r.pdfUrl ? (
                          <a href={r.pdfUrl} target="_blank" rel="noreferrer" className={`whitespace-nowrap ${linkClass}`}>
                            Open PDF<span className="sr-only"> for {r.name ?? r.email} (opens in a new tab)</span>
                          </a>
                        ) : (
                          <span className="text-body">No report</span>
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
            range={range}
          />
        </>
      )}
    </section>
  );
}

function Pager({ page, pageSize, total, range }: { page: number; pageSize: number; total: number; range: AdminRange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const firstRow = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastRow = Math.min(total, page * pageSize);
  return (
    <nav aria-label="Practices pages" className="mt-4 flex flex-wrap items-center gap-4">
      <p className="text-base text-body">
        Showing {firstRow} to {lastRow} of {total.toLocaleString("en-US")}
      </p>
      {page > 1 && (
        <Link href={adminHref({ tab: "practices", range, page: page - 1 })} className={buttonClass}>
          Newer
        </Link>
      )}
      {page < pages && (
        <Link href={adminHref({ tab: "practices", range, page: page + 1 })} className={buttonClass}>
          Older
        </Link>
      )}
    </nav>
  );
}

// ---------------------------------------------------------------- Orders

function OrdersTab({ data }: { data: AdminData }) {
  return (
    <section aria-labelledby="orders-title">
      <PageHead
        id="orders-title"
        title="Orders"
        intro="The 50 most recent unlocks: card payments and $0 promo codes. Test orders are labeled and are not in the revenue numbers."
      />
      <SectionError section={data.orders} />
      {data.orders.ok &&
        (data.orders.data.length === 0 ? (
          <Empty text="No orders yet." />
        ) : (
          <div className={`${cardClass} overflow-x-auto`}>
            <table className="w-full min-w-[820px] border-collapse">
              <caption className="sr-only">Recent orders, newest first</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>Date</th>
                  <th scope="col" className={`${thClass} min-w-[13rem]`}>Practice</th>
                  <th scope="col" className={thClass}>Type</th>
                  <th scope="col" className={`${thClass} text-right`}>Amount</th>
                  <th scope="col" className={thClass}>Stripe reference</th>
                </tr>
              </thead>
              <tbody>
                {data.orders.data.map((o) => (
                  <tr key={o.practiceId}>
                    <td className={`${tdClass} whitespace-nowrap`}>{formatDateTime(o.paidAt)}</td>
                    <td className={tdClass}>
                      <span className="font-semibold">{o.name ?? "No name"}</span>
                      <TestPill reason={o.test} />
                      <span className="block break-all text-body">{o.email}</span>
                    </td>
                    <td className={tdClass}><Pill label={unlockLabel(o.kind)} /></td>
                    <td className={`${tdClass} whitespace-nowrap text-right font-data text-lg font-bold`}>
                      {formatUsdCents(o.amountCents)}
                      {o.amountEstimated && <span className="block text-sm font-normal text-body">list price</span>}
                    </td>
                    <td className={`${tdClass} break-all font-data text-body`}>{o.reference ?? "None"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </section>
  );
}

// ---------------------------------------------------------------- Health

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
    <div className={`${cardClass} p-5 sm:p-6`}>
      <h3 className="mb-2 text-xl font-bold text-heading">{title}</h3>
      {section.ok ? children(section.data) : <SectionError section={section} />}
    </div>
  );
}

function HealthTab({ data, extraTestEmails }: { data: AdminData; extraTestEmails: string[] }) {
  const health = data.health;
  return (
    <section aria-labelledby="health-title">
      <PageHead
        id="health-title"
        title="Health"
        intro="Things that may need a look: uploads that did not read well, reports flagged Check upload, stuck reports, AI service checks and payments that did not unlock a report. Items labeled Test are ours and are left out of the Health count."
      />
      {health === null ? (
        <Empty text="Health checks need the database connection." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <HealthCard title="AI service (PDF reading)" section={health.ai}>
            {(d) =>
              d.latest.length === 0 ? (
                <Empty text="No checks in the last 24 hours. The 10 minute health check may not be running." />
              ) : (
                <ul className="space-y-3">
                  {d.latest.map((c) => (
                    <li key={c.service} className="text-base text-heading">
                      <Pill
                        label={{
                          text: c.status === "working" ? "Working" : c.status === "down" ? "Down" : "Unknown",
                          tone: c.status === "working" ? "ok" : c.status === "down" ? "bad" : "warn",
                        }}
                      />{" "}
                      <span className="font-semibold">{c.service}</span>, checked {formatDateTime(c.checkedAt)}
                      {c.failureKind && <span className="block">Reason: {c.failureKind.replace(/_/g, " ")}</span>}
                      {c.failureDetail && <span className="block break-words text-body">{c.failureDetail}</span>}
                    </li>
                  ))}
                  <li className="text-base text-body">Failed checks in the last 24 hours: {d.downLast24h}</li>
                </ul>
              )
            }
          </HealthCard>

          <HealthCard title="Reports flagged Check upload" section={health.flagged}>
            {(d) => (
              <>
                <p className="mb-3 text-base text-body">
                  The fees look like averages or contracted rates, so the report hides its dollar teaser. Checked{" "}
                  {d.scanned} report{d.scanned === 1 ? "" : "s"}
                  {d.capped ? " (the limit)" : ""}.
                </p>
                {d.reports.length === 0 ? (
                  <Empty text="No flagged reports." />
                ) : (
                  <ul className="space-y-2">
                    {d.reports.map((r) => (
                      <li key={r.practiceId} className="text-base text-heading">
                        <span className="font-semibold">{r.name ?? "No name"}</span>{" "}
                        <span className="break-all">{r.email ?? "unknown email"}</span>
                        <TestPill reason={testReason({ email: r.email }, extraTestEmails)} />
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
                    <li key={i} className="text-base text-heading">
                      <Pill
                        label={{
                          text: p.confidence === "failed" ? "Failed" : "Low confidence",
                          tone: p.confidence === "failed" ? "bad" : "warn",
                        }}
                      />{" "}
                      {p.file}, <span className="break-all">{p.email ?? "unknown practice"}</span>, {formatDate(p.at)}
                      <TestPill reason={testReason({ email: p.email }, extraTestEmails)} />
                      {p.notes && <span className="block break-words text-body">{p.notes}</span>}
                    </li>
                  ))}
                </ul>
              )
            }
          </HealthCard>

          <HealthCard title="Reports still building" section={health.stuck}>
            {(d) => (
              <>
                <p className="mb-3 text-base text-body">
                  A report normally finishes in under a minute. One that stays here likely failed part way.
                </p>
                {d.length === 0 ? (
                  <Empty text="Nothing stuck." />
                ) : (
                  <ul className="space-y-2">
                    {d.map((s) => (
                      <li key={s.email} className="text-base text-heading">
                        <span className="font-semibold">{s.name ?? "No name"}</span>{" "}
                        <span className="break-all">{s.email}</span>
                        <TestPill reason={testReason({ email: s.email }, extraTestEmails)} />,{" "}
                        {s.status === "parsing" ? "building report" : "building PDF"}, signed up {formatDate(s.signedUp)}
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
                    <li key={i} className="text-base text-heading">
                      <span className="font-semibold">{e.phase}</span>, {formatDateTime(e.at)}
                      {e.email && <span className="break-all">, {e.email}</span>}
                      <span className="block break-words text-body">{e.message}</span>
                    </li>
                  ))}
                </ul>
              )
            }
          </HealthCard>

          <div className={`${cardClass} p-5 sm:p-6`}>
            <h3 className="text-xl font-bold text-heading">Payments that did not unlock a report</h3>
            <p className="mb-3 mt-1 text-base text-body">
              Completed Stripe checkouts whose practice is not marked paid. Usually means the Stripe webhook failed.
            </p>
            {health.unmatchedStripe.length === 0 ? (
              <Empty text={data.stripe.note ? "Nothing found in the Stripe data we could read." : "None."} />
            ) : (
              <ul className="space-y-2">
                {health.unmatchedStripe.map((s) => (
                  <li key={s.sessionId} className="text-base text-heading">
                    <Pill label={{ text: "Not unlocked", tone: "bad" }} />{" "}
                    <span className="break-all">{s.email ?? "unknown email"}</span>
                    <TestPill reason={testReason({ email: s.email, livemode: s.livemode }, extraTestEmails)} />,{" "}
                    {s.amountTotalCents !== null ? formatUsdCents(s.amountTotalCents) : "amount unknown"},{" "}
                    {formatDateTime(s.createdIso)}
                    {!s.livemode && " (test mode)"}
                    <span className="block break-all font-data text-body">{s.sessionId}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
