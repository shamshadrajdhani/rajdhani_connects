import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { EstimatorWorkspace } from '@/components/admin/retail/estimator-workspace'
import { listCustomers } from '@/lib/server/customers'
import { getHouseProject } from '@/lib/server/estimator'
import { listSellableProducts } from '@/lib/server/retail-products'
import { getRetailSettings } from '@/lib/server/retail-settings'

export default async function SavedEstimatorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const projectId = Number(id)
  if (!Number.isInteger(projectId) || projectId <= 0) notFound()
  const [project, products, settings, customers] = await Promise.all([getHouseProject(projectId), listSellableProducts(), getRetailSettings(), listCustomers()])
  if (!project) notFound()

  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/estimator" className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-full px-2 text-[14px] font-bold text-lux-muted hover:bg-lux-gold-soft hover:text-lux-ink">
        <ArrowLeft className="size-4" aria-hidden="true" /> नया हिसाब
      </Link>
      <EstimatorWorkspace
        products={products}
        config={settings.estimate}
        customers={customers.map((c) => ({ id: c.id, name: c.name, mobile: c.mobile }))}
        initial={{
          id: project.id,
          projectNumber: project.projectNumber,
          title: project.title,
          customerId: project.customerId,
          customerName: project.customerName,
          customerMobile: project.customerMobile,
          siteLocation: project.siteLocation,
          houseLengthFt: project.houseLengthFt,
          houseWidthFt: project.houseWidthFt,
          floors: project.floors,
          wastagePct: project.wastagePct,
          status: project.status,
          convertedInvoiceId: project.convertedInvoiceId,
          createdAt: project.createdAt,
          spaces: project.spaces,
        }}
      />
    </div>
  )
}
