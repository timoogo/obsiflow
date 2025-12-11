"use client";

import { CommandFocusControllerProvider } from "@/app/shared/command-focus.controller";
import { CommandShortcutRouterProvider } from "@/app/shared/command-shortcut.router";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <CommandFocusControllerProvider>
      <CommandShortcutRouterProvider>{children}</CommandShortcutRouterProvider>
    </CommandFocusControllerProvider>
  );
}
