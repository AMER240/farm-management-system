import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import { SessionProvider } from "@/lib/auth/session";
import "./globals.css";

// latin-ext carries the Turkish letters ğ, ş, ı and İ.
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: { default: "Çiftlik Yönetim Sistemi", template: "%s | Çiftlik Yönetim Sistemi" },
  description: "Hayvan, tarla, envanter ve görev yönetimi",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={figtree.variable}>
      <body>
        <SessionProvider>
          <ToastProvider>{children}</ToastProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
