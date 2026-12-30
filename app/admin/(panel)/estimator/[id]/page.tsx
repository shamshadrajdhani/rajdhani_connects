import { requireAdmin } from '@/lib/server/auth'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { EstimatorWorkspace } from '@/components/admin/retail/estimator-workspace'
import { listCustomers } from '@/lib/server/customers'
import { getHouseProject } from '@/lib/server/estimator'
import { listSellableProducts } from '@/lib/server/retail-products'

export default async function SavedEstimatorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ revise?: string }> }) {
  await requireAdmin()
  const { id } = await params
  const projectId = Number(id)
  if (!Number.isInteger(projectId) || projectId <= 0) notFound()
  const [project, products, customers] = await Promise.all([getHouseProject(projectId), listSellableProducts(), listCustomers()])
  if (!project) notFound()
  const revising = (await searchParams).revise === '1' && project.status === 'quotation' && project.latestId === project.id
  if (project.status !== 'draft' && !revising) redirect(`/admin/estimator/${project.id}/quotation`)

  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/estimator" className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-full px-2 text-[14px] font-bold text-lux-muted hover:bg-lux-gold-soft hover:text-lux-ink">
        <ArrowLeft className="size-4" aria-hidden="true" /> नया हिसाब
      </Link>
      {revising && <p className="rounded-2xl border border-lux-gold p-4 text-[15px] font-bold text-lux-ink">संशोधन {project.revisionNo + 1} बन रहा है। पुराने कोटेशन में कोई बदलाव नहीं होगा।</p>}
      <EstimatorWorkspace
        key={`${project.id}-${revising}`}
        reviseIssued={revising}
        products={products}
        config={project.config}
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

