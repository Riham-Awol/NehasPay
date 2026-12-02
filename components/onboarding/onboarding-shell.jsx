import { Logo } from "@/components/shared/logo";

export function OnboardingShell({ title, description, headerAction, children }) {
  return (
    <div className="bg-surface min-h-dvh">
      <header className="bg-background border-b">
        <div className="container-page flex h-16 items-center justify-between">
          <Logo />
          {headerAction}
        </div>
      </header>
      <main id="main-content" className="container-page max-w-5xl py-8 sm:py-12">
        <div className="mb-8">
          <h1 className="text-navy-950 text-2xl font-semibold tracking-tight sm:text-3xl">
            {title}
          </h1>
          {description && <p className="text-muted-foreground mt-2">{description}</p>}
        </div>
        <div className="bg-card rounded-2xl border p-5 shadow-xs sm:p-8">{children}</div>
      </main>
    </div>
  );
}
