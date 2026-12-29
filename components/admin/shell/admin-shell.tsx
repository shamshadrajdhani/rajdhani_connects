'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  BarChart3, Bell, Calculator, ChevronDown, ClipboardList, Gift, HardHat, House, LayoutDashboard, LayoutGrid, LogOut, Menu, Mic, Package,
  PackageCheck, PanelLeftClose, PanelLeftOpen, ScrollText, Search, Settings2, ShoppingCart, Smartphone, Trophy, UserCog, UserRound, Users, Volume2,
  Wallet, Warehouse, type LucideIcon,
} from 'lucide-react'
import { adminHelpFor } from '@/lib/admin-help'
import { speakHindi } from '@/lib/voice/use-speech'
import { Toaster } from '@/components/ui/sonner'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { REWARDS_BASE, rewardHref } from '@/lib/admin-nav'
import { cn } from '@/lib/utils'
import { useIosStatusBarFix } from '@/components/shared/ios-status-bar-fix'
import { BrandLogo } from '@/components/contractor/layout/brand-logo'
import { InstallPromptCard, SHOW_INSTALL_EVENT } from '@/components/contractor/layout/install-prompt'

const COLLAPSE_KEY = 'rts-admin-sidebar-collapsed'
const CONTRACTOR_BASE = '/admin/contractors'

type Alerts = { sales: number; redemptions: number; cartRequests: number }
type NavItem = { href: string; icon: LucideIcon; label: string; hint: string; badge?: number }

const isUnder = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`)

function navGroups(rewardAlerts: number): { title: string; items: NavItem[] }[] {
  return [
    {
      title: 'रोज़ का काम',
      items: [
        { href: '/admin/dashboard', icon: LayoutDashboard, label: 'होम', hint: 'Dashboard' },
        { href: '/admin/voice', icon: Mic, label: 'बोलें', hint: 'Voice' },
        { href: '/admin/billing', icon: Calculator, label: 'नया बिल', hint: 'Billing' },
        { href: '/admin/bills', icon: ScrollText, label: 'पुराने बिल', hint: 'Bills' },
        { href: '/admin/estimator', icon: House, label: 'मकान का हिसाब', hint: 'Estimator' },
      ],
    },
    {
      title: 'सामान',
      items: [
        { href: '/admin/products', icon: Package, label: 'सामान और दाम', hint: 'Products' },
        { href: '/admin/inventory', icon: Warehouse, label: 'स्टॉक', hint: 'Inventory' },
      ],
    },
    {
      title: 'पैसा और ग्राहक',
      items: [
        { href: '/admin/customers', icon: Users, label: 'ग्राहक', hint: 'Customers' },
        { href: '/admin/accounts', icon: Wallet, label: 'पैसे का हिसाब', hint: 'Accounts' },
        { href: '/admin/reports', icon: BarChart3, label: 'रिपोर्ट', hint: 'Reports' },
      ],
    },
    {
      title: 'ठेकेदार',
      items: [
        { href: CONTRACTOR_BASE, icon: HardHat, label: 'ठेकेदार', hint: 'Contractors' },
        { href: REWARDS_BASE, icon: Trophy, label: 'इनाम', hint: 'Rewards', badge: rewardAlerts || undefined },
      ],
    },
    {
      title: 'दुकान की सेटिंग',
      items: [{ href: '/admin/settings', icon: Settings2, label: 'सेटिंग', hint: 'Settings' }],
    },
  ]
}

const BOTTOM_TABS: NavItem[] = [
  { href: '/admin/dashboard', icon: House, label: 'होम', hint: 'Home' },
  { href: '/admin/accounts', icon: Wallet, label: 'खाते', hint: 'Accounts' },
  { href: CONTRACTOR_BASE, icon: HardHat, label: 'ठेकेदार', hint: 'Contractors' },
  { href: '/admin/all', icon: LayoutGrid, label: 'सारे काम', hint: 'All features' },
]

function NavLink({ item, active, collapsed, onNavigate }: { item: NavItem; active: boolean; collapsed?: boolean; onNavigate?: () => void }) {
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      className={cn(
        'group relative flex min-h-12 items-center gap-3 rounded-2xl px-3 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-rc-accent',
        collapsed && 'justify-center px-0',
        active ? 'bg-rc-primary text-white' : 'text-rc-ink hover:bg-rc-accent-soft',
      )}
    >
      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', active ? 'bg-white/10 text-rc-accent' : 'bg-rc-bg text-rc-secondary group-hover:bg-rc-card')}>
        <Icon className="size-[18px]" aria-hidden="true" />
      </span>
      <span className={cn('flex min-w-0 flex-1 flex-col leading-tight', collapsed && 'sr-only')}>
        <span className="truncate text-[16px]">{item.label}</span>
        <span className={cn('truncate text-[11px] font-medium', active ? 'text-white/60' : 'text-rc-muted')}>{item.hint}</span>
      </span>
      {item.badge ? (
        <span className={cn('rounded-full bg-rc-error px-2 py-0.5 text-[11px] font-bold tabular-nums text-white', collapsed && 'absolute -right-1 -top-1 px-1.5')}>
          {item.badge}
          <span className="sr-only"> waiting</span>
        </span>
      ) : null}
    </Link>
  )
}

function Sidebar({ alerts, collapsed, onNavigate }: { alerts: Alerts; collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname()
  const groups = navGroups(alerts.sales + alerts.redemptions + alerts.cartRequests)
  return (
    <nav aria-label="Admin modules" className={cn('flex h-full flex-col gap-4 overflow-y-auto pb-6 pt-3 [scrollbar-width:thin]', collapsed ? 'px-3' : 'px-4')}>
      {groups.map((group) => (
        <div key={group.title} className="flex flex-col gap-1">
          <p className={cn('px-3 pb-1 text-[12px] font-bold text-rc-accent-ink', collapsed && 'sr-only')}>{group.title}</p>
          {group.items.map((item) => (
            <NavLink key={item.href} item={item} active={isUnder(pathname, item.href)} collapsed={collapsed} onNavigate={onNavigate} />
          ))}
        </div>
      ))}
    </nav>
  )
}

function Brand({ brand, logoUrl }: { brand: string; logoUrl?: string }) {
  const [first, ...rest] = brand.split(' ')
  return (
    <Link href="/admin/dashboard" className="flex min-w-0 items-center gap-2.5">
      {logoUrl ? (
        <BrandLogo className="size-10 shrink-0" src={logoUrl} />
      ) : (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-rc-primary text-lg font-black text-rc-accent" aria-hidden="true">
          {first?.[0]?.toUpperCase() ?? 'R'}
        </span>
      )}
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-[16px] font-extrabold tracking-tight text-rc-ink">{first}</span>
        <span className="block truncate text-[11px] font-bold uppercase tracking-[0.2em] text-rc-accent-ink">{rest.join(' ') || 'Admin'}</span>
      </span>
    </Link>
  )
}

/** Presses the page's own microphone (billing, estimator, voice screen), otherwise opens the shared voice screen. */
export function useOpenVoice() {
  const router = useRouter()
  return () => {
    const mic = document.querySelector<HTMLButtonElement>('[data-voice-primary]')
    if (mic) {
      mic.scrollIntoView({ behavior: 'smooth', block: 'center' })
      mic.click()
    } else {
      router.push('/admin/voice')
    }
  }
}

function BottomTab({ tab, active }: { tab: NavItem; active: boolean }) {
  return (
    <Link
      href={tab.href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[13px] font-bold focus-visible:outline-2 focus-visible:outline-rc-secondary',
        active ? 'text-rc-primary' : 'text-rc-muted',
      )}
    >
      <span className={cn('flex h-8 w-14 items-center justify-center rounded-full transition-colors', active && 'bg-rc-accent-soft')}>
        <tab.icon className="size-6" strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
      </span>
      {tab.label}
      {active ? <span className="sr-only"> (खुला है)</span> : null}
    </Link>
  )
}

function BottomBar() {
  const pathname = usePathname()
  const openVoice = useOpenVoice()
  const [left, right] = [BOTTOM_TABS.slice(0, 2), BOTTOM_TABS.slice(2)]
  return (
    <nav
      aria-label="मुख्य काम"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-rc-line bg-rc-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_-18px_rgba(28,32,84,0.35)] backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto flex h-[72px] max-w-lg items-center gap-1 px-2">
        {left.map((tab) => (
          <BottomTab key={tab.href} tab={tab} active={isUnder(pathname, tab.href)} />
        ))}
        <div className="flex flex-1 flex-col items-center">
          <button
            type="button"
            onClick={openVoice}
            aria-label="बोलें — आवाज़ से काम करें"
            aria-current={isUnder(pathname, '/admin/voice') ? 'page' : undefined}
            className="-mt-8 flex size-[68px] items-center justify-center rounded-full bg-rc-primary text-rc-accent shadow-[0_12px_28px_-10px_rgba(28,32,84,0.7)] ring-[6px] ring-rc-bg transition-transform active:scale-95 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-rc-secondary"
          >
            <Mic className="size-8" aria-hidden="true" />
          </button>
          <span className="mt-1 text-[13px] font-bold text-rc-primary" aria-hidden="true">बोलें</span>
        </div>
        {right.map((tab) => (
          <BottomTab key={tab.href} tab={tab} active={isUnder(pathname, tab.href)} />
        ))}
      </div>
    </nav>
  )
}

export function AdminShell({
  brand,
  logoUrl,
  adminName,
  adminRole,
  alerts = { sales: 0, redemptions: 0, cartRequests: 0 },
  logoutAction,
  children,
}: {
  brand: string
  /** Logo uploaded in App Content Control ('' = built-in). */
  logoUrl?: string
  adminName: string
  adminRole: string
  alerts?: Alerts
  logoutAction: () => Promise<void>
  children: ReactNode
}) {
  useIosStatusBarFix()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const help = adminHelpFor(pathname)
  // Contractor Management keeps its original look; every other admin screen gets Heritage Emerald.
  const heritage = !isUnder(pathname, CONTRACTOR_BASE)

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === '1')
  }, [])

  const updateCollapsed = (value: boolean) => {
    setCollapsed(value)
    window.localStorage.setItem(COLLAPSE_KEY, value ? '1' : '0')
  }
  const alertCount = alerts.sales + alerts.redemptions + alerts.cartRequests
  const alertItems = [
    { label: 'बिक्री मंज़ूर करनी है', count: alerts.sales, href: rewardHref('activities', { status: 'submitted' }), icon: ClipboardList },
    { label: 'गिफ्ट की माँग', count: alerts.redemptions, href: rewardHref('redemptions', { status: 'new' }), icon: PackageCheck },
    { label: 'कार्ट की माँग', count: alerts.cartRequests, href: rewardHref('cart-requests'), icon: ShoppingCart },
  ]
  const initials = adminName
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  const roleLabel = adminRole.replace(/_/g, ' ')

  return (
    <div className="admin-lux min-h-dvh bg-rc-bg text-rc-ink">
      {/* On the iPhone home-screen app the page runs under the status bar, so the header leaves that space free (--sa-top, see globals.css). */}
      <header
        className="sticky top-0 z-30 border-b border-rc-line bg-rc-bg/90 pt-[var(--sa-top)] backdrop-blur-xl"
        style={{ boxShadow: 'inset 0 env(safe-area-inset-top) 0 0 #192822' }}
      >
        <div className="flex h-[72px] items-center gap-2 px-3 sm:gap-3 sm:px-4 lg:px-6">
          <div className={cn('flex min-w-0 items-center gap-2 transition-[width] duration-200', collapsed ? 'lg:w-[180px]' : 'lg:w-[264px]')}>
            <button
              type="button"
              onClick={() => updateCollapsed(!collapsed)}
              className="hidden size-10 shrink-0 items-center justify-center rounded-full text-rc-muted hover:bg-rc-accent-soft hover:text-rc-ink lg:flex"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-pressed={collapsed}
            >
              {collapsed ? <PanelLeftOpen className="size-[18px]" aria-hidden="true" /> : <PanelLeftClose className="size-[18px]" aria-hidden="true" />}
            </button>
            <Brand brand={brand} logoUrl={logoUrl} />
          </div>

          <form action={CONTRACTOR_BASE} role="search" className="hidden flex-1 md:block">
            <label htmlFor="admin-search" className="sr-only">ठेकेदार खोजें</label>
            <div className="relative max-w-xl">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-rc-muted" aria-hidden="true" />
              <input
                id="admin-search"
                name="q"
                type="search"
                placeholder="ठेकेदार का नाम, फ़ोन या कोड..."
                className="h-12 w-full rounded-full border border-rc-line bg-rc-card pl-12 pr-4 text-[15px] text-rc-ink placeholder:text-rc-muted focus:border-rc-secondary focus:outline-none focus:ring-4 focus:ring-rc-secondary/15"
              />
            </div>
          </form>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {help ? (
              <button
                type="button"
                onClick={() => speakHindi(help)}
                aria-label="यह पेज क्या है, सुनें"
                className="flex size-11 items-center justify-center rounded-full bg-rc-accent-soft text-rc-accent-ink hover:bg-rc-accent hover:text-rc-primary"
              >
                <Volume2 className="size-5" aria-hidden="true" />
              </button>
            ) : null}

            <DropdownMenu>
              <DropdownMenuTrigger
                className="relative flex size-11 items-center justify-center rounded-full border border-rc-line bg-rc-card outline-none hover:bg-rc-accent-soft focus-visible:ring-2 focus-visible:ring-rc-secondary"
                aria-label={alertCount > 0 ? `सूचना, ${alertCount} काम बाकी` : 'सूचना, कोई काम बाकी नहीं'}
              >
                <Bell className="size-5" aria-hidden="true" />
                {alertCount > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-rc-error px-1 text-[11px] font-bold tabular-nums text-white" aria-hidden="true">
                    {alertCount > 99 ? '99+' : alertCount}
                  </span>
                ) : null}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72 rounded-2xl">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="py-2 text-sm font-bold text-rc-ink">ये काम बाकी हैं</DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                {alertItems.map((item) => (
                  <DropdownMenuItem key={item.label} render={<Link href={item.href} />} className="min-h-11 justify-between gap-3">
                    <span className="flex items-center gap-2">
                      <item.icon className="size-4" aria-hidden="true" />
                      {item.label}
                    </span>
                    <span className={cn('min-w-6 rounded-full px-2 py-0.5 text-center text-xs font-bold tabular-nums', item.count > 0 ? 'bg-rc-error/10 text-rc-error' : 'bg-rc-bg text-rc-muted')}>
                      {item.count}
                    </span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem render={<Link href={rewardHref('notifications')} />}>
                  <Bell className="size-4" aria-hidden="true" />
                  ठेकेदारों को सूचना
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 rounded-full border border-rc-line bg-rc-card py-1 pl-1 pr-1 outline-none hover:bg-rc-accent-soft focus-visible:ring-2 focus-visible:ring-rc-secondary sm:pr-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-rc-secondary text-sm font-bold text-rc-accent" aria-hidden="true">
                  {initials}
                </span>
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block max-w-32 truncate text-[14px] font-bold">{adminName}</span>
                  <span className="block text-[11px] capitalize text-rc-muted">{roleLabel}</span>
                </span>
                <ChevronDown className="hidden size-4 text-rc-muted sm:block" aria-hidden="true" />
                <span className="sr-only">Open profile menu</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-2xl">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="flex flex-col gap-0.5 py-2">
                    <span className="text-sm font-bold text-rc-ink">{adminName}</span>
                    <span className="text-xs capitalize text-rc-muted">{roleLabel}</span>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem render={<Link href="/admin/profile" />}>
                  <UserRound className="size-4" aria-hidden="true" />
                  मेरी प्रोफ़ाइल
                </DropdownMenuItem>
                {adminRole === 'super_admin' ? (
                  <DropdownMenuItem render={<Link href="/admin/admins" />}>
                    <UserCog className="size-4" aria-hidden="true" />
                    एडमिन लोग
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem render={<Link href={rewardHref('configuration')} />}>
                  <Gift className="size-4" aria-hidden="true" />
                  इनाम की सेटिंग
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => window.dispatchEvent(new Event(SHOW_INSTALL_EVENT))}>
                  <Smartphone className="size-4" aria-hidden="true" />
                  फ़ोन पर ऐप लगाएँ
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <form action={logoutAction}>
                  <DropdownMenuItem render={<button type="submit" className="w-full" />} variant="destructive">
                    <LogOut className="size-4" aria-hidden="true" />
                    लॉग आउट
                  </DropdownMenuItem>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>

            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex size-11 shrink-0 items-center justify-center rounded-full border border-rc-line bg-rc-card lg:hidden"
              aria-label="पूरा मेन्यू खोलें"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside
          className={cn(
            'sticky top-[calc(72px+var(--sa-top))] hidden h-[calc(100dvh-72px-var(--sa-top))] shrink-0 border-r border-rc-line bg-rc-card transition-[width] duration-200 ease-out lg:block',
            collapsed ? 'w-[88px]' : 'w-[288px]',
          )}
        >
          <Sidebar alerts={alerts} collapsed={collapsed} />
        </aside>
        <main className={cn('min-w-0 flex-1 px-3 pb-36 pt-5 sm:px-6 lg:px-8 lg:pb-28 lg:pt-8', heritage && 'admin-heritage')}>
          <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-6">{children}</div>
        </main>
      </div>

      <BottomBar />

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[300px] max-w-[85vw] border-0 bg-rc-card p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">पूरा मेन्यू</SheetTitle>
          <div className="flex h-full flex-col pt-[var(--sa-top)]">
            <div className="flex h-[72px] shrink-0 items-center px-4">
              <Brand brand={brand} logoUrl={logoUrl} />
            </div>
            <div className="min-h-0 flex-1">
              <Sidebar alerts={alerts} onNavigate={() => setOpen(false)} />
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <Toaster position="top-right" theme="light" richColors closeButton />
      <InstallPromptCard
        appName={`${brand} Admin`}
        logoUrl={logoUrl}
        description="होम स्क्रीन से एक बार दबाकर एडमिन खोलें, ऐप जैसा।"
        storageKey="rc_admin_install_dismissed_until"
        className="bottom-[calc(10rem+env(safe-area-inset-bottom))] sm:right-6 sm:left-auto sm:mx-0 lg:bottom-28"
      />
    </div>
  )
}
