"use client";

import {
  ChartColumn,
  ClipboardList,
  Gauge,
  type LucideIcon,
  Map as MapIcon,
  PawPrint,
  Sprout,
  Users,
  Warehouse,
  Wheat,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/lib/cx";
import { getNavGroups, isActivePath } from "@/lib/navigation";
import type { Role } from "@/types/users";

const icons: Record<string, LucideIcon> = {
  "/dashboard": Gauge,
  "/reports": ChartColumn,
  "/tasks": ClipboardList,
  "/animals": PawPrint,
  "/fields": MapIcon,
  "/crop-types": Wheat,
  "/plantings": Sprout,
  "/inventory": Warehouse,
  "/users": Users,
};

export function NavLinks({ role, onNavigate }: { role?: Role; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Ana menü" className="flex flex-col gap-5">
      {getNavGroups(role).map((group) => (
        <div key={group.label}>
          <p className="px-3 pb-1.5 text-xs font-medium text-soil-muted">{group.label}</p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map(({ href, label }) => {
              const Icon = icons[href];
              const isActive = isActivePath(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={isActive ? "page" : undefined}
                    className={cx(
                      "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium focus-visible:outline-wheat lg:min-h-10",
                      isActive
                        ? "bg-soil-hover text-white [&>svg]:text-wheat"
                        : "text-soil-ink hover:bg-soil-hover [&>svg]:text-soil-muted",
                    )}
                  >
                    {Icon && <Icon aria-hidden className="size-4.5 shrink-0" />}
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
