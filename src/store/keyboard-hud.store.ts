  "use client"

  import { create } from "zustand"

  export type KeyboardHudAction = {
    combo: string
    label: string
    ts: number
    scope?: string
    eventTimeStamp?: number
  }

  const DEDUPE_WINDOW_MS = 150


  type KeyboardHudState = {
    lastAction: KeyboardHudAction | null
    history: KeyboardHudAction[]
    pushAction: (action: KeyboardHudAction) => void
  }


  const MAX_HISTORY = 50

  const isDuplicateAction = (
    previous: KeyboardHudAction | null,
    next: KeyboardHudAction,
  ) => {
    if (!previous) {
      return false
    }
    const previousScope = previous.scope ?? "global"
    const nextScope = next.scope ?? "global"
    if (
      typeof previous.eventTimeStamp === "number" &&
      typeof next.eventTimeStamp === "number" &&
      previous.eventTimeStamp === next.eventTimeStamp &&
      previousScope === nextScope
    ) {
      return true
    }
    const samePayload =
      previous.combo === next.combo &&
      previous.label === next.label &&
      previousScope === nextScope
    if (!samePayload) {
      return false
    }
      return Math.abs(next.ts - previous.ts) <= DEDUPE_WINDOW_MS
  }

  export const useKeyboardHudStore = create<KeyboardHudState>((set, get) => ({
    lastAction: null,
    history: [],
    pushAction: (action: KeyboardHudAction) => {
      const prev = get().lastAction
      if (prev && isDuplicateAction(prev, action)) return
    
      set((state) => ({
        lastAction: action,
        history: [action, ...state.history].slice(0, MAX_HISTORY),
      }))
    },
    
  }))

  export const pushKeyboardHudAction = (action: KeyboardHudAction) => {
    useKeyboardHudStore.getState().pushAction(action)
  }
