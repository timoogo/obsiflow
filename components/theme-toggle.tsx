"use client";

import { Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "./ui/button";

type Theme = "light" | "dark";

const THEME_STORAGE_KEY = "obsiflow-theme";

function getStoredTheme(): Theme | null {
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return stored === "light" || stored === "dark" ? stored : null;
}

function getPreferredTheme(): Theme {
  if (typeof window === "undefined") return "dark";

  const stored = getStoredTheme();
  if (stored) return stored;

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

export function ThemeToggle() {
  // État initial FIXE = "dark" → identique SSR / 1er rendu client
  const [theme, setTheme] = useState<Theme>("dark");
  const [mounted, setMounted] = useState(false);

  // Une fois monté côté client, on synchronise avec les vraies préférences
  useEffect(() => {
    const initial = getPreferredTheme();
    applyTheme(initial);
    setTheme(initial);
    setMounted(true);
  }, []);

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

  // Tant qu’on n’est pas monté, on rend un bouton neutre/stable.
  // SSR et 1er rendu client => même HTML, donc zéro mismatch.
  if (!mounted) {
    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-label="Basculer le thème clair/sombre"
        className="border-border/60 bg-background/80 shadow-md backdrop-blur supports-[backdrop-filter]:backdrop-blur-lg"
        // onClick ignore, on ne veut pas de toggle avant la synchro
        disabled
      >
        <Sun className={iconClass} />
        <span className="text-xs font-medium text-foreground">Thème</span>
      </Button>
    );
  }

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
