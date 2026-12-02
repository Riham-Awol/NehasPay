import {
  BarChart3,
  BookOpen,
  Building2,
  CreditCard,
  FileText,
  KeyRound,
  LayoutDashboard,
  Plug,
  ScrollText,
  Settings,
  ShieldCheck,
  UserCircle,
  Users,
} from "lucide-react";
import { PERMISSIONS as P } from "@/lib/auth/permissions";

/** @typedef {import("@/types").NavSection} NavSection */

export const marketingNav = [
  { title: "Product", href: "/#features" },
  { title: "How it works", href: "/#how-it-works" },
  { title: "Developers", href: "/#developers" },
  { title: "Pricing", href: "/#pricing" },
  { title: "Security", href: "/#security" },
];

/**
 * Dashboard navigation. `permission` hides items the member can't use (the
 * pages enforce it again server-side). `phase` marks modules not yet built.
 * @type {NavSection[]}
 */
export const dashboardNav = [
  {
    title: "Overview",
    items: [{ title: "Dashboard", href: "/dashboard", icon: LayoutDashboard }],
  },
  {
    title: "Verification",
    items: [
      {
        title: "Verifications",
        href: "/dashboard/verifications",
        icon: ShieldCheck,
        permission: P.VERIFICATIONS_READ,
      },
      {
        title: "Receipts",
        href: "/dashboard/receipts",
        icon: FileText,
        permission: P.VERIFICATIONS_READ,
      },
      {
        title: "Providers",
        href: "/dashboard/providers",
        icon: Plug,
        permission: P.VERIFICATIONS_READ,
      },
    ],
  },
  {
    title: "Developers",
    items: [
      {
        title: "API keys",
        href: "/dashboard/api-keys",
        icon: KeyRound,
        phase: 5,
        permission: P.API_KEYS_READ,
      },
      {
        title: "API docs",
        href: "/dashboard/docs",
        icon: BookOpen,
        phase: 5,
        permission: P.API_KEYS_READ,
      },
    ],
  },
  {
    title: "Business",
    items: [
      {
        title: "Business profile",
        href: "/dashboard/business",
        icon: Building2,
        permission: P.BUSINESS_READ,
      },
      { title: "Team", href: "/dashboard/team", icon: Users, permission: P.MEMBERS_READ },
      {
        title: "Usage & billing",
        href: "/dashboard/billing",
        icon: CreditCard,
        phase: 6,
        permission: P.BILLING_READ,
      },
      {
        title: "Analytics",
        href: "/dashboard/analytics",
        icon: BarChart3,
        phase: 6,
        permission: P.VERIFICATIONS_READ,
      },
      {
        title: "Audit log",
        href: "/dashboard/audit-log",
        icon: ScrollText,
        permission: P.AUDIT_READ,
      },
      {
        title: "Settings",
        href: "/dashboard/settings",
        icon: Settings,
        permission: P.BUSINESS_READ,
      },
    ],
  },
  {
    title: "You",
    items: [{ title: "Account & security", href: "/dashboard/account", icon: UserCircle }],
  },
];

/** Filters navigation to what the member's permissions allow. */
export function navForPermissions(permissions) {
  const set = new Set(permissions);
  return dashboardNav
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !item.permission || set.has(item.permission)),
    }))
    .filter((section) => section.items.length > 0);
}

/**
 * Resolves a breadcrumb entry for any dashboard path, falling back to the
 * closest registered ancestor (e.g. /dashboard/verifications/<id> → "Details").
 */
export function routeForPath(pathname) {
  if (dashboardRoutes[pathname]) return dashboardRoutes[pathname];
  const parts = pathname.split("/");
  for (let i = parts.length - 1; i > 2; i--) {
    const parent = parts.slice(0, i).join("/");
    if (dashboardRoutes[parent]) return { title: "Details", href: pathname, parent };
  }
  return null;
}

/** Flat lookup used by breadcrumbs and placeholder pages. */
export const dashboardRoutes = {
  ...Object.fromEntries(
    dashboardNav.flatMap((section) => section.items.map((item) => [item.href, item])),
  ),
  "/dashboard/team/roles": {
    title: "Roles & permissions",
    href: "/dashboard/team/roles",
    parent: "/dashboard/team",
  },
  "/dashboard/receipts/upload": {
    title: "Upload",
    href: "/dashboard/receipts/upload",
    parent: "/dashboard/receipts",
  },
  "/dashboard/receipts/review": {
    title: "Review queue",
    href: "/dashboard/receipts/review",
    parent: "/dashboard/receipts",
  },
  "/dashboard/verifications/new": {
    title: "New verification",
    href: "/dashboard/verifications/new",
    parent: "/dashboard/verifications",
  },
};
