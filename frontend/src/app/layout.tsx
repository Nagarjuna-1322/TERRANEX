import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "TerraNex — AI Flood Intelligence & Road Accessibility",
  description: "Know the Road. Avoid the Risk. Reach Safely. Real-time flood intelligence and road accessibility platform.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#071224",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased">
        <AuthProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
            <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
              <span>TerraNex &mdash; Know the Road. Avoid the Risk. Reach Safely.</span>
              <span>
                Confidence scores measure information reliability, not guaranteed physical road safety. Always obey local authority advisories.
              </span>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
