// Internal admin area. Never indexed. The password check itself happens in
// each page (requireAdminPage), not here, because the login page shares this
// layout.

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin | New Fee Schedule",
  robots: { index: false, follow: false, nocache: true },
  alternates: { canonical: null },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-canvas-tint text-ink-900">{children}</div>;
}
