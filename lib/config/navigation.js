import {
  BarChart3,
  BookOpen,
  CreditCard,
  FileText,
  KeyRound,
  LayoutDashboard,
  Plug,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";

/** @typedef {import("@/types").NavSection} NavSection */

export const marketingNav = [
  { title: "Product", href: "/#features" },
  { title: "How it works", href: "/#how-it-works" },
  { title: "Developers", href: "/#developers" },
  { title: "Pricing", href: "/#pricing" },
  { title: "Security", href: "/#security" },
];

/**
 * Dashboard navigation. `phase` marks modules not yet implemented so the UI
 * can label them honestly instead of showing fabricated data.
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
      { title: "Verifications", href: "/dashboard/verifications", icon: ShieldCheck, phase: 3 },
      { title: "Receipts", href: "/dashboard/receipts", icon: FileText, phase: 4 },
      { title: "Providers", href: "/dashboard/providers", icon: Plug, phase: 3 },
    ],
  },
  {
    title: "Developers",
    items: [
      { title: "API keys", href: "/dashboard/api-keys", icon: KeyRound, phase: 5 },
      { title: "API docs", href: "/dashboard/docs", icon: BookOpen, phase: 5 },
    ],
  },
  {
    title: "Account",
    items: [
      { title: "Usage & billing", href: "/dashboard/billing", icon: CreditCard, phase: 6 },
      { title: "Analytics", href: "/dashboard/analytics", icon: BarChart3, phase: 6 },
      { title: "Team", href: "/dashboard/team", icon: Users, phase: 2 },
      { title: "Settings", href: "/dashboard/settings", icon: Settings, phase: 2 },
    ],
  },
];

/** Flat lookup used by breadcrumbs and placeholder pages. */
export const dashboardRoutes = Object.fromEntries(
  dashboardNav.flatMap((section) => section.items.map((item) => [item.href, item])),
);
