import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { Calculator, Package, Users } from 'lucide-react'
import { ShopVoice } from '@/components/admin/retail/shop-voice'
import { listCustomers } from '@/lib/server/customers'
import { listSellableProducts } from '@/lib/server/retail-products'

export const metadata = { title: 'बोलें — Rajdhani Admin' }

const EXAMPLES = ['नया बिल बनाओ', 'आज की बिक्री दिखाओ', 'क्या खत्म हो गया?', 'कुल कितना उधार है?', 'व्हाइट मार्बल का भाव बताओ', 'मकान का हिसाब लगाओ']

const MANUAL = [
  { href: '/admin/billing', label: 'बिल बनाएं', icon: Calculator },
  { href: '/admin/products', label: 'सामान देखें', icon: Package },
  { href: '/admin/customers', label: 'ग्राहक', icon: Users },
]

export default async function VoicePage() {
  await requireAdmin()
  const [products, customers] = await Promise.all([listSellableProducts(), listCustomers()])

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
      <header className="text-center">
        <h1 className="text-balance text-3xl font-extrabold tracking-tight text-lux-ink">बोलकर काम करें</h1>
        <p className="mt-1 text-[15px] leading-relaxed text-lux-muted">बटन दबाएं और हिंदी में बोलें। पैसे या स्टॉक बदलने से पहले पूछा जाएगा।</p>
      </header>

      <ShopVoice hero products={products} customers={customers.map((c) => ({ id: c.id, name: c.name, mobile: c.mobile }))} examples={EXAMPLES} />

      <nav aria-labelledby="manual-heading" className="flex flex-col gap-2">
        <h2 id="manual-heading" className="px-1 text-[15px] font-extrabold text-lux-ink">बिना बोले करें</h2>
        <div className="grid grid-cols-3 gap-2">
          {MANUAL.map((item) => (
            <Link key={item.href} href={item.href} className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-[22px] border border-lux-line bg-lux-card p-3 text-center text-[14px] font-bold text-lux-ink hover:bg-lux-violet-soft focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-lux-violet">
              <item.icon className="size-6 text-lux-violet" aria-hidden="true" />
              {item.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  )
}
