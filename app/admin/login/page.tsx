// /admin/login: the password form for the internal admin page. A plain HTML
// form (works without JavaScript) that posts to /api/admin/login.

import { redirect } from "next/navigation";
import { hasAdminSession } from "@/lib/admin/guard";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const MESSAGES: Record<string, string> = {
  wrong: "That password did not work. Please try again.",
  setup: "Admin access is not set up on this site yet (ADMIN_PASSWORD is missing).",
};

export default function AdminLoginPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined };
}) {
  if (hasAdminSession()) redirect("/admin");

  const errorKey = typeof searchParams.error === "string" ? searchParams.error : "";
  const error = MESSAGES[errorKey] ?? null;
  const signedOut = searchParams.signed_out === "1";

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-12">
      <h1 className="text-3xl font-semibold tracking-tightish text-ink-900">Admin sign in</h1>
      <p className="mt-3 text-lg leading-relaxed text-ink-700">
        This page is for the New Fee Schedule team. Enter the admin password to see signups,
        orders and report health.
      </p>

      {error && (
        <p
          role="alert"
          className="mt-6 rounded-md border-2 border-red-700 bg-red-50 px-4 py-3 text-base font-medium text-red-900"
        >
          {error}
        </p>
      )}
      {signedOut && !error && (
        <p role="status" className="mt-6 rounded-md border border-canvas-border bg-canvas px-4 py-3 text-base text-ink-800">
          You are signed out.
        </p>
      )}

      <form method="post" action="/api/admin/login" className="mt-8 space-y-5">
        <div>
          <label htmlFor="password" className="block text-lg font-medium text-ink-900">
            Admin password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            autoFocus
            className="mt-2 block min-h-[48px] w-full rounded-md border-2 border-ink-300 bg-canvas px-4 py-3 text-lg text-ink-900 focus:border-ink-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-900 focus-visible:ring-offset-2"
          />
        </div>
        <button
          type="submit"
          className="inline-flex min-h-[48px] w-full items-center justify-center rounded-md bg-ink-900 px-5 py-3 text-lg font-semibold text-white transition hover:bg-ink-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-900"
        >
          Sign in
        </button>
      </form>
    </main>
  );
}
