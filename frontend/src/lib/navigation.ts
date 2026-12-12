import type { Role } from "@/types/users";

export interface NavItem {
  href: string;
  label: string;
  /** Roles that see the link. The backend enforces the real permissions. */
  roles: readonly Role[];
}

export interface NavGroup {
  label: string;
  items: readonly NavItem[];
}

const EVERYONE: readonly Role[] = ["ADMIN", "MANAGER", "WORKER"];
const MANAGERS: readonly Role[] = ["ADMIN", "MANAGER"];

const groups: readonly NavGroup[] = [
  {
    label: "Genel",
    items: [
      { href: "/dashboard", label: "Gösterge paneli", roles: MANAGERS },
      { href: "/reports", label: "Raporlar", roles: MANAGERS },
      { href: "/tasks", label: "Görevler", roles: EVERYONE },
    ],
  },
  {
    label: "Hayvancılık",
    items: [{ href: "/animals", label: "Hayvanlar", roles: EVERYONE }],
  },
  {
    label: "Tarım",
    items: [
      { href: "/fields", label: "Tarlalar", roles: EVERYONE },
      { href: "/crop-types", label: "Ürün türleri", roles: EVERYONE },
      { href: "/plantings", label: "Ekimler", roles: EVERYONE },
    ],
  },
  {
    label: "Depo",
    items: [{ href: "/inventory", label: "Envanter", roles: EVERYONE }],
  },
  {
    label: "Yönetim",
    items: [{ href: "/users", label: "Kullanıcılar", roles: ["ADMIN"] }],
  },
];

/** True for ADMIN and MANAGER roles that can create and edit records. */
export function isManager(role?: Role): boolean {
  return role === "ADMIN" || role === "MANAGER";
}

/** Menu for a role. */
export function getNavGroups(role: Role): NavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.roles.includes(role)),
    }))
    .filter((group) => group.items.length > 0);
}

/** First page after login. */
export function homePath(role: Role): string {
  return MANAGERS.includes(role) ? "/dashboard" : "/tasks";
}

/** Pages that send a worker to their tasks instead of showing "no permission". */
export function isManagerHome(pathname: string): boolean {
  return isActivePath(pathname, "/dashboard") || isActivePath(pathname, "/reports");
}

/** Whether a role may open a path. Paths outside the menu are open to everyone signed in. */
export function canOpen(role: Role, pathname: string): boolean {
  const item = groups.flatMap((group) => group.items).find((i) => isActivePath(pathname, i.href));
  return !item || item.roles.includes(role);
}

/** True on the page itself and on its detail pages (/plantings/123). */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
