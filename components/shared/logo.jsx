import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="32" height="32" rx="8" className="fill-brand" />
      <path
        d="M16 6.5 8.5 9.4v6.1c0 4.7 3.1 8.6 7.5 10 4.4-1.4 7.5-5.3 7.5-10V9.4L16 6.5Z"
        className="stroke-lime fill-white/10"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="m12.4 15.9 2.5 2.5 4.9-5"
        fill="none"
        className="stroke-lime"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ href = "/", className, inverted = false, showText = true }) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5 rounded-md", className)}
      aria-label="PaySure home"
    >
      <LogoMark />
      {showText && (
        <span
          className={cn(
            "text-lg font-semibold tracking-tight",
            inverted ? "text-white" : "text-navy-950",
            "font-bold tracking-wide uppercase",
          )}
        >
          PaySure
        </span>
      )}
    </Link>
  );
}
