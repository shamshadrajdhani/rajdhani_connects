'use client'

import { useCallback, useEffect, useState, type RefObject } from 'react'

/**
 * Full screen without rebuilding anything inside. The same element grows by CSS, which is all iPhones
 * allow; where the browser has real full screen, that is asked for as well.
 */
export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false)
  const toggle = useCallback(() => {
    if (active) {
      setActive(false)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    } else {
      setActive(true)
      void ref.current?.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {})
    }
  }, [active, ref])
  useEffect(() => {
    if (!active) return
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // The phone's back gesture leaves native full screen without telling us any other way.
    const onChange = () => {
      if (!document.fullscreenElement) setActive(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActive(false)
    }
    document.addEventListener('fullscreenchange', onChange)
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('fullscreenchange', onChange)
      document.removeEventListener('keydown', onKey)
    }
  }, [active])
  return { active, toggle }
}
