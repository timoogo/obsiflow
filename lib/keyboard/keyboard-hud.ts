// lib/keyboard/keyboard-hud.ts

export const KEY_LABELS: Record<string, string> = {
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",

  Escape: "Esc",
  Enter: "Enter",
  Tab: "Tab",
  Backspace: "Backspace",
  Delete: "Delete",

  " ": "Space",
  Spacebar: "Space",
  Space: "Space",

  Meta: "Cmd",
  Control: "Ctrl",
  Alt: "Alt",
  Shift: "Shift",
}

/** Normalise une touche pour l’affichage logique (Cmd, Ctrl, A, Space…) */
export function normalizeKeyboardKey(key: string): string {
  if (KEY_LABELS[key]) return KEY_LABELS[key]
  if (key.length === 1) return key.toUpperCase()
  return key
}

/** Formatte un event clavier en combo logique (Cmd+Shift+P, Ctrl+S, etc.) */
export function formatKeyboardCombo(event: KeyboardEvent): string {
  const parts: string[] = []
  if (event.ctrlKey) parts.push("Ctrl")
  if (event.metaKey) parts.push("Cmd")
  if (event.altKey) parts.push("Alt")
  if (event.shiftKey) parts.push("Shift")
  parts.push(normalizeKeyboardKey(event.key))
  return parts.join("+")
}

/** Split un combo formaté */
export function splitCombo(combo: string): string[] {
  return combo
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean)
}

/* ================= UI GLYPHS ================= */

export const KEY_GLYPHS: Record<string, string> = {
  Up: "↑",
  Down: "↓",
  Left: "←",
  Right: "→",

  Enter: "⏎",
  Esc: "Esc",
  Space: "␣",
  Tab: "⇥",
  Backspace: "⌫",
  Delete: "Del",

  Shift: "⇧",
  Ctrl: "Ctrl",
  Cmd: "⌘",
  Alt: "⌥",
}

/** Transforme une clé logique en glyph UI */
export function displayKey(part: string): string {
  return KEY_GLYPHS[part] ?? part
}
