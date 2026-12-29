'use client'

import { MessageCircle, Printer } from 'lucide-react'
import { primaryBtn, secondaryBtn } from './form-ui'

export function whatsappLink(phone: string | null, text: string) {
  const digits = (phone ?? '').replace(/\D/g, '')
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}?text=${encodeURIComponent(text)}`
}

/** The paper size is applied only while printing, so the same page serves A4 and an 80 mm roll. */
export function printAs(paper: 'a4' | 'thermal') {
  const style = document.createElement('style')
  style.textContent = paper === 'thermal' ? '@media print { @page { size: 80mm auto; margin: 3mm } .print-area { font-size: 11px } .print-area .thermal-hide { display: none } }' : '@media print { @page { size: A4; margin: 10mm } }'
  document.head.append(style)
  document.documentElement.dataset.paper = paper
  window.addEventListener('afterprint', () => { style.remove(); delete document.documentElement.dataset.paper }, { once: true })
  window.print()
}

export function PrintActions({ shareText, phone }: { shareText: string; phone: string | null }) {
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <button type="button" onClick={() => printAs('a4')} className={`${primaryBtn} flex-1`}><Printer className="size-5" aria-hidden="true" /> प्रिंट / PDF</button>
      <button type="button" onClick={() => printAs('thermal')} className={`${secondaryBtn} min-h-14 flex-1`}><Printer className="size-5" aria-hidden="true" /> छोटी रसीद</button>
      <a href={whatsappLink(phone, shareText)} target="_blank" rel="noopener noreferrer" className={`${secondaryBtn} min-h-14 flex-1`}><MessageCircle className="size-5" aria-hidden="true" /> WhatsApp</a>
    </div>
  )
}
