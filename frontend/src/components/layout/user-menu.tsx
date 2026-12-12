"use client";

import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/auth/session";
import { roleLabels } from "@/lib/labels";

export function UserMenu() {
  const { user, logout } = useSession();
  if (!user) return null;
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 text-right text-sm leading-tight">
        <p className="max-w-36 truncate font-medium sm:max-w-64">{user.name}</p>
        <p className="text-xs text-ink-muted">{roleLabels[user.role]}</p>
      </div>
      <Button variant="secondary" size="sm" onClick={logout} aria-label="Çıkış yap">
        <LogOut aria-hidden className="size-4" />
        <span className="hidden sm:inline">Çıkış yap</span>
      </Button>
    </div>
  );
}
