import Link from "next/link";
import { Logo } from "@/components/shared/logo";
import { siteConfig } from "@/lib/config/site";

const columns = [
  {
    title: "Product",
    links: [
      { label: "Transaction verification", href: "/#features" },
      { label: "Receipt OCR", href: "/#features" },
      { label: "Developer API", href: "/#developers" },
      { label: "Pricing", href: "/#pricing" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Security", href: "/#security" },
      { label: "Contact", href: `mailto:${siteConfig.supportEmail}` },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Sign in", href: "/login" },
      { label: "Create account", href: "/register" },
      { label: "Dashboard", href: "/dashboard" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="bg-navy-950 text-sidebar-foreground border-t">
      <div className="container-page grid gap-10 py-14 md:grid-cols-[1.5fr_repeat(3,1fr)]">
        <div className="max-w-xs">
          <Logo inverted />
          <p className="text-sidebar-muted mt-4 text-sm leading-relaxed">{siteConfig.tagline}.</p>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <h3 className="text-sm font-semibold text-white">{col.title}</h3>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="text-sidebar-muted text-sm transition-colors hover:text-white"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-sidebar-border border-t">
        <div className="container-page text-sidebar-muted flex flex-col gap-2 py-6 text-xs sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} PaySure. All rights reserved.</p>
          <p>Built for Ethiopia. Designed for global scale.</p>
        </div>
      </div>
    </footer>
  );
}
