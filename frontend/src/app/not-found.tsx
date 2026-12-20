import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 px-4">
      <h1 className="text-2xl font-semibold">Sayfa bulunamadı</h1>
      <p className="text-ink-muted">Adres yanlış yazılmış veya sayfa taşınmış olabilir.</p>
      <Link href="/" className={buttonClasses()}>
        Ana sayfaya dön
      </Link>
    </main>
  );
}
