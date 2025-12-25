"use client"

import { useEffect, useMemo, useRef, useState } from "react"

import { CommandBubble } from "@/components/CommandBubble"
import { Kbd } from "@/components/ui/kbd"
import { cn } from "@/lib/utils"
import { displayKey, splitCombo } from "@/lib/keyboard/keyboard-hud"
import { useKeyboardHudStore } from "@/store/keyboard-hud.store"

type KeyboardHudProps = {
  className?: string
}

function KeyboardHud({ className }: KeyboardHudProps) {
  const lastAction = useKeyboardHudStore((state) => state.lastAction)
  const [isIdle, setIsIdle] = useState(true)
  const [isWrapped, setIsWrapped] = useState(true)
  const [isPulsing, setIsPulsing] = useState(false)
  const pulseTimerRef = useRef<number | null>(null)
  const idleTimerRef = useRef<number | null>(null)
  const wrapTimerRef = useRef<number | null>(null)

  const IDLE_MS = 1500
  const WRAP_MS = 3000
  const PULSE_MS = 450

  useEffect(() => {
    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current)
      pulseTimerRef.current = null
    }
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current)
      idleTimerRef.current = null
    }
    if (wrapTimerRef.current !== null) {
      window.clearTimeout(wrapTimerRef.current)
      wrapTimerRef.current = null
    }

    if (!lastAction) {
      setIsIdle(true)
      setIsWrapped(true)
      setIsPulsing(false)
      return
    }

    setIsPulsing(true)
    setIsIdle(false)
    setIsWrapped(false)

    pulseTimerRef.current = window.setTimeout(() => setIsPulsing(false), PULSE_MS)
    idleTimerRef.current = window.setTimeout(() => setIsIdle(true), IDLE_MS)
    wrapTimerRef.current = window.setTimeout(() => setIsWrapped(true), WRAP_MS)

    return () => {
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current)
        pulseTimerRef.current = null
      }
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current)
        idleTimerRef.current = null
      }
      if (wrapTimerRef.current !== null) {
        window.clearTimeout(wrapTimerRef.current)
        wrapTimerRef.current = null
      }
    }
  }, [lastAction?.eventTimeStamp ?? lastAction?.ts])

  const comboParts = useMemo(() => {
    if (!lastAction?.combo) {
      return ["—"]
    }
    const parts = splitCombo(lastAction.combo)
    return parts.length > 0 ? parts : ["—"]
  }, [lastAction?.combo])

  if (isWrapped) {
    return <CommandBubble className={className} />
  }

  return (
    <div
      className={cn(
        "fixed bottom-4 right-4 z-50 pointer-events-none",
        className
      )}
    >
      <div
        className={cn(
          "pointer-events-auto inline-flex items-center gap-2 rounded-full border border-border/60 bg-background/90 px-3 py-2 text-xs shadow-lg backdrop-blur supports-[backdrop-filter]:backdrop-blur-md",
          isIdle ? "opacity-50" : "opacity-100",
          isPulsing ? "animate-pulse" : "transition-opacity duration-200"
        )}
      >
        <div className="flex items-center gap-1">
          {comboParts.map((part, index) => (
            <span key={`${part}-${index}`} className="flex items-center gap-1">
              <Kbd>{displayKey(part)}</Kbd>
              {index < comboParts.length - 1 && (
                <span className="text-[10px] text-muted-foreground">+</span>
              )}
            </span>
          ))}
        </div>

        <span className="text-[11px] text-muted-foreground">
          {lastAction?.label ?? "—"}
        </span>
      </div>
    </div>
  )
}

export { KeyboardHud }
