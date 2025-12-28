"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";

import { cn } from "@/lib/utils";
type ResourcesNavEntry = {
  typePath: string;
  label: string;
};

type ResourcesNavProps = {
  entries: ResourcesNavEntry[];
};

export default function ResourcesNav({ entries }: ResourcesNavProps) {
  const activeSegment = useSelectedLayoutSegment();

  return (
    <nav className="flex flex-wrap items-center gap-2">
      {entries.map((entry) => {
        const isActive = activeSegment === entry.typePath;
        return (
          <Link
            key={entry.typePath}
            href={`/resources/${entry.typePath}`}
            className={cn(
              "rounded-full border px-3 py-1 text-sm font-medium transition",
              isActive
                ? "border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-400/60 dark:bg-emerald-400/10 dark:text-emerald-100"
                : "border-border/70 text-muted-foreground hover:border-emerald-400/70 hover:text-emerald-700 dark:hover:text-emerald-200"
            )}
          >
            {entry.label}
          </Link>
        );
      })}
    </nav>
  );
}
