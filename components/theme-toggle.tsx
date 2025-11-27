"use client";

import { useCallback, useState } from "react";
import { Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";

type Theme = "light" | "dark";

const THEME_STORAGE_KEY = "obsiflow-theme";

function getPreferredTheme(): Theme {
  if (typeof window === "undefined") {
    return "dark";
  }

  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === "light" || stored === "dark") {
    return stored;
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyTheme(theme: Theme) {
  if (typeof document === "undefined") return;

  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.dataset.theme = theme;
}

function resolveInitialTheme(): Theme {
  if (typeof document === "undefined") {
    return "dark";
  }

  const existing = document.documentElement.dataset.theme;
  if (existing === "light" || existing === "dark") {
    return existing;
  }

  const preferred = getPreferredTheme();
  applyTheme(preferred);
  return preferred;
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => resolveInitialTheme());

  const handleToggle = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      if (typeof window !== "undefined") {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      }
      applyTheme(next);
      return next;
    });
  }, []);

  const iconClass =
    "size-4 transition-transform duration-200 ease-out text-foreground";

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      aria-label="Basculer le thème clair/sombre"
      onClick={handleToggle}
      className="border-border/60 bg-background/80 shadow-md backdrop-blur supports-[backdrop-filter]:backdrop-blur-lg"
    >
      {theme === "light" ? (
        <>
          <Sun className={iconClass} />
          <span className="text-xs font-medium text-foreground">Clair</span>
        </>
      ) : (
        <>
          <Moon className={iconClass} />
          <span className="text-xs font-medium text-foreground">Sombre</span>
        </>
      )}
    </Button>
  );
}
