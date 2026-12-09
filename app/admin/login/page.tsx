// /admin/login: the sign-in form for the internal admin page (design B, light
// card in the public site's colors). A plain HTML form (works without
// JavaScript) that posts work email + password to /api/admin/login.

import Image from "next/image";
import { redirect } from "next/navigation";
import { hasAdminSession } from "@/lib/admin/guard";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const MESSAGES: Record<string, string> = {
  wrong: "That email and password did not work. Please check both and try again.",
  setup: "Admin access is not set up on this site yet.",
};

const fieldClass =
  "mt-2 block min-h-[48px] w-full rounded-[10px] border-[1.5px] border-ink-200 bg-paper px-4 py-3 text-lg text-heading placeholder:text-ink-400 focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2";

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
    <main className="flex min-h-screen items-center justify-center bg-tint px-5 py-12">
      <div className="w-full max-w-[420px] rounded-[18px] border border-line bg-paper px-6 py-8 shadow-[0_12px_40px_rgba(14,19,48,0.08)] sm:px-8 sm:py-10">
        <div className="text-center">
          <Image src="/logo.png" alt="New Fee Schedule logo" width={41} height={48} className="mx-auto h-12 w-auto" priority />
          <h1 className="mt-4 text-3xl font-bold tracking-tightish text-heading">Admin sign in</h1>
          <p className="mt-2 text-base text-body">New Fee Schedule team only</p>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-6 rounded-[10px] border-2 border-red-700 bg-red-50 px-4 py-3 text-base font-medium text-red-900"
          >
            {error}
          </p>
        )}
        {signedOut && !error && (
          <p role="status" className="mt-6 rounded-[10px] border border-line bg-tint px-4 py-3 text-base text-heading">
            You are signed out.
          </p>
        )}

        <form method="post" action="/api/admin/login" className="mt-7 space-y-5">
          <div>
            <label htmlFor="email" className="block text-base font-semibold text-heading">
              Work email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="username"
              autoFocus
              inputMode="email"
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-base font-semibold text-heading">
              Admin password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className={fieldClass}
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[10px] bg-brand px-5 py-3 text-lg font-semibold text-white transition hover:bg-brand-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
          >
            Sign in
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-body">Signups, orders and report health.</p>
      </div>
    </main>
  );
}
