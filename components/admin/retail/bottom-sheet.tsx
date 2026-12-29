'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

/** Full-width sheet on phones, centred dialog on larger screens. Native dialog: focus and Escape work. */
export function BottomSheet({ open, title, onClose, children, footer }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-[28px] bg-lux-card p-0 text-lux-ink backdrop:bg-lux-ink/50 sm:m-auto sm:max-w-2xl sm:rounded-[28px]"
    >
      {open ? (
        <div className="flex max-h-[92dvh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-lux-line px-5 py-3">
            <h2 className="text-[20px] font-extrabold">{title}</h2>
            <button type="button" onClick={onClose} aria-label="बंद करें" className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-lux-canvas">
              <X className="size-6" aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
          {footer ? <div className="border-t border-lux-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  )
}
