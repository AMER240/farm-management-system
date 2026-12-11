import { EmptyState } from "@/components/ui/states";
import { PageHeader } from "./page-header";

/** Stands in for module pages that are not built yet, so that menu links work. */
export function ComingSoon({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="rounded-lg border border-line bg-surface">
        <EmptyState title="Bu sayfa hazırlanıyor" />
      </div>
    </>
  );
}
