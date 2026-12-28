'use server'
import { requireAdmin,requireContractor } from '@/lib/server/auth'
import { execute,queryOne } from '@/lib/server/db'
import { template,tables,settings } from '@/lib/server/studio'
import { z } from 'zod'
import { isUploadedFile,saveImageUpload } from '@/lib/server/media'
import { revalidatePath } from 'next/cache'
import { writeAudit } from '@/lib/server/audit'
const id=z.coerce.number().int().positive()
const room=z.string().regex(/^(living|kitchen|dining|bedroom|bathroom|terrace|room-[a-z0-9]{1,12})$/)
const color=z.string().regex(/^#[a-f0-9]{6}$/i)
const product=z.string().regex(/^\d{0,18}$/)
const design=z.object({room,dimensions:template,finishes:z.partialRecord(z.enum(['front','back','floor','right','left','ceiling']),z.object({
  mode:z.enum(['paint','tile']),color,grout:color,productId:product,accent:product.optional(),face:z.string().regex(/^\/api\/media\/[a-f0-9]{32}$/).optional(),
  zone:z.enum(['full','half','skirting','band','border']).optional(),
  layout:z.enum(['straight','diagonal','staggered','herringbone','checker','bookmatch','basket','chevron']),
  rotation:z.number().min(0).max(270),gloss:z.number().min(0).max(1),groutMm:z.number().min(0).max(10)
}))})
export async function shareRoom(input:unknown,remove=false){
  const session=await requireContractor()
  await tables()
  if(remove){await execute('DELETE FROM rc_studio_designs WHERE contractor_id=? AND room=?',[session.contractorId,room.parse(input)]);return}
  const data=design.parse(input)
  await execute('INSERT INTO rc_studio_designs (contractor_id,room,payload) VALUES (?,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)',[session.contractorId,data.room,JSON.stringify(data)])
}
export async function studioSettings(fd:FormData){
  const admin=await requireAdmin({superAdmin:true})
  await tables()
  const key=id.parse(fd.get('id'))
  const kind=z.enum(['sku','preset']).parse(fd.get('kind'))
  if(kind==='preset'&&key>12)throw Error('Invalid template slot')
  if(fd.get('remove')==='1')await execute('DELETE FROM rc_studio_settings WHERE kind=? AND item_id=?',[kind,key])
  else {
    let data
    if(kind==='preset'){
      const file=fd.get('preset')
      if(!(file instanceof File)||file.size>8192)throw Error('Choose a room JSON under 8KB')
      data=template.parse(JSON.parse(await file.text()))
    }else{
      if(!await queryOne('SELECT id FROM products WHERE id=?',[key]))throw Error('Product unavailable')
      const amount=z.coerce.number().min(0).max(10000000)
      const fields=z.object({price:z.preprocess(v=>v===''?null:v,amount.nullable()),stock:z.preprocess(v=>v===''?null:v,amount.int().nullable()),pack:z.coerce.number().int().min(1).max(200),thickness:amount.max(100),finish:z.enum(['Matte','Gloss','Rustic','Satin']),use:z.enum(['All','Wall','Floor','Outdoor'])}).parse(Object.fromEntries(fd))
      const faces=fd.get('clear')?[]:[...((await settings()).specs[key]?.faces??[])]
      for(const file of fd.getAll('faces')){
        if(!isUploadedFile(file))continue
        if(faces.length>=4)throw Error('Up to four extra faces')
        const result=await saveImageUpload(file,admin.adminId)
        if(!result.ok)throw Error(result.error)
        faces.push(result.url)
      }
      data={...fields,faces}
    }
    await execute('INSERT INTO rc_studio_settings(kind,item_id,payload) VALUES (?,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)',[kind,key,JSON.stringify(data)])
  }
  await writeAudit({actorType:'admin',actorId:admin.adminId,action:'studio.settings',entityType:kind,entityId:key,summary:'Visualizer settings changed'})
  revalidatePath('/contractor/visualizer');revalidatePath('/admin','layout')
}
