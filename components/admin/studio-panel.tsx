import { requireAdmin } from '@/lib/server/auth'
import { shared,settings } from '@/lib/server/studio'
import { studioSettings } from '@/app/contractor/studio-actions'
import type { ProductRow } from '@/lib/server/catalogue-admin'
export async function StudioPanel({products}:{products:ProductRow[]}){
  if((await requireAdmin()).role!=='super_admin')return null
  const data=await Promise.all([settings(),shared()]).catch(()=>null)
  if(!data)return <p>Studio storage unavailable. Check database permissions.</p>
  const [{specs,templates},plans]=data
  const hits=new Map<string,number>()
  for(const row of plans)for(const f of Object.values(row.plan.finishes) as any[])if(f.mode==='tile')hits.set(f.productId,(hits.get(f.productId)??0)+1)
  const name=(id:string)=>products.find(p=>String(p.id)===id)?.name??'Archived product'
  return <details className="rounded-xl border bg-white p-4 text-sm [&_input]:rounded [&_input]:border [&_input]:p-2 [&_select]:border [&_select]:p-2 [&_button]:rounded-lg [&_button]:bg-slate-900 [&_button]:p-2 [&_button]:text-white">
    <summary className="cursor-pointer font-semibold">Visualizer · Materials, templates & shared designs</summary>
    <p className="my-3">Top materials by tiled surface in the latest {plans.length} shared room designs (up to 250)</p>
    {[...hits].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([id,n])=><p key={id}>{name(id)} · {n}</p>)}
    {plans.map(p=><details key={p.contractor_id+'-'+p.room}><summary>Contractor #{p.contractor_id} · {p.room} · {p.updated}</summary>
      <p>{p.plan.dimensions.width} × {p.plan.dimensions.depth} ft</p>
      {Object.entries(p.plan.finishes).map(([k,f]:[string,any])=><p key={k}>{k} · {f.mode==='tile'?name(f.productId)+' / '+f.layout:f.color}</p>)}</details>)}
    <h3 className="mt-4 font-semibold">Room templates · {templates.length} active</h3>
    <form action={studioSettings} className="my-3 flex flex-wrap items-center gap-2">
      <input type="hidden" name="kind" value="preset"/><label>Replace slot <input name="id" type="number" min="1" max="12" required defaultValue="1"/></label>
      <input name="preset" type="file" accept=".json"/><button>Upload room JSON</button><button name="remove" value="1">Clear slot</button>
    </form>
    <p>Use “Export room template” in the contractor studio. Slots 1–12 replace the corresponding preset.</p>
    {products.filter(p=>p.texture_url).map(p=>{
      const v=specs[p.id]
      return <details className="my-2 border-t py-2" key={p.id}><summary>{p.name} · {v?.pack??'—'} tiles/box</summary>
        <form action={studioSettings} className="flex flex-wrap items-center gap-3 py-3">
          <input type="hidden" name="kind" value="sku"/><input type="hidden" name="id" value={p.id}/>
          <label>₹ per box <input type="number" name="price" min="0" step=".01" defaultValue={v?.price??''}/></label>
          <label>Boxes in stock <input type="number" name="stock" min="0" defaultValue={v?.stock??''}/></label>
          <label>Tiles/box <input name="pack" type="number" required min="1" max="200" defaultValue={v?.pack??4}/></label>
          <label>Thickness mm <input name="thickness" type="number" step=".1" min="0" max="100" required defaultValue={v?.thickness??9}/></label>
          <label>Finish <select name="finish" defaultValue={v?.finish}>{['Matte','Gloss','Rustic','Satin'].map(x=><option key={x}>{x}</option>)}</select></label>
          <label>Suitable for <select name="use" defaultValue={v?.use}>{['All','Wall','Floor','Outdoor'].map(x=><option key={x}>{x}</option>)}</select></label>
          <label>Add one face per save ({v?.faces.length??0}/4, max 4 MB) <input type="file" name="faces" accept="image/jpeg,image/png,image/webp,image/gif"/></label>
          <label><input type="checkbox" name="clear"/> Clear existing extra faces</label><button>Save specifications</button>
        </form></details>
    })}
  </details>
}