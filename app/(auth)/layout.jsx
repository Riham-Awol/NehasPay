import { CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/shared/logo";

const highlights = [
  "Verify payments with authorized provider integrations",
  "Upload receipts and extract details automatically",
  "Role-based access for your whole team",
];

export default function AuthLayout({ children }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <aside className="bg-navy-950 relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col">
        <div className="bg-brand/30 pointer-events-none absolute -top-32 -left-32 size-[28rem] rounded-full blur-3xl" />
        <Logo inverted className="relative" />
        <div className="relative mt-auto max-w-md">
          <h2 className="text-3xl font-semibold tracking-tight">
            Confidence in every transaction.
          </h2>
          <ul className="mt-8 space-y-4">
            {highlights.map((item) => (
              <li key={item} className="text-sidebar-foreground flex items-start gap-3">
                <CheckCircle2
                  className="text-sidebar-primary mt-0.5 size-5 shrink-0"
                  aria-hidden="true"
                />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sidebar-muted relative mt-12 text-xs">
          © {new Date().getFullYear()} PaySure
        </p>
      </aside>
      <main id="main-content" className="flex flex-col px-4 py-8 sm:px-8">
        <Logo className="lg:hidden" />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          {/* Pages render inside a narrow column; see (onboarding) for the wide wizard. */}
          {children}
        </div>
      </main>
    </div>
  );
}
