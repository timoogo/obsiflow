import type { ReactNode } from "react";

import ResourcesNav from "./ResourcesNav";
import { listResourceRegistryEntries } from "@/lib/resources/resources.registry";

type ResourcesLayoutProps = {
  children: ReactNode;
};

export default function ResourcesLayout({ children }: ResourcesLayoutProps) {
  const entries = listResourceRegistryEntries().map((entry) => ({
    typePath: entry.typePath,
    label: entry.label,
  }));

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Obsiflow
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">Resources</h1>
          </div>
          <ResourcesNav entries={entries} />
        </header>
        <main>{children}</main>
      </div>
    </div>
  );
}
