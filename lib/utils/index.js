import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merges Tailwind class names, resolving conflicts (shadcn/ui convention). */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export * from "./format";
