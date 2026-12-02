"use client";

import { createContext, useContext } from "react";

export const SidebarContext = createContext(null);

/** Access dashboard sidebar state. Must be used inside <SidebarProvider>. */
export function useSidebar() {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error("useSidebar must be used within <SidebarProvider>");
  return ctx;
}
