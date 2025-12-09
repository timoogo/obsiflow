"use client";

import { CommandFocusControllerProvider } from "@/app/shared/command-focus.controller";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return <CommandFocusControllerProvider>{children}</CommandFocusControllerProvider>;
}
