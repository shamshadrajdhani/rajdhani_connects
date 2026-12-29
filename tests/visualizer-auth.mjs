// Isolated CI MySQL only. Never use with live credentials.
import assert from 'node:assert/strict'
import mysql from 'mysql2/promise'
import bcrypt from 'bcryptjs'
import {randomBytes} from 'node:crypto'
import {readFile,mkdir} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
assert.equal(process.env.DB_NAME,'visualizer_acceptance')
assert.equal(process.env.DB_HOST,'127.0.0.1')
const db=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT||3306),user:process.env.DB_USERNAME,password:process.env.DB_PASSWORD,database:process.env.DB_NAME,multipleStatements:true,ssl:{rejectUnauthorized:false}})
const pw='Ci!'+randomBytes(16).toString('hex')
const hash=await bcrypt.hash(pw,8)
await db.query(await readFile('database/schema.sql','utf8'))
await db.execute("INSERT INTO admins (name,email,username,password_hash,role) VALUES ('Test Studio Admin','studio-ci@example.invalid','studio-ci-admin',?,'super_admin')",[hash])
for(let i=1;i<=2;i++){
 const [result]=await db.execute("INSERT INTO contractors(name,mobile,joining_date,account_status,verification_status) VALUES (?, ?,CURRENT_DATE(),'active','verified')",['Studio CI '+i,'900000000'+i])
 await db.execute("INSERT INTO contractor_credentials(contractor_id,username,password_hash,must_change_password) VALUES (?,?,?,0)",[result.insertId,'studio-ci-'+i,hash])
}
const [[cat]]=await db.query("SELECT id FROM product_categories LIMIT 1")
const category=cat?.id??(await db.execute("INSERT INTO product_categories(slug,name) VALUES ('studio-ci','Test tiles')"))[0].insertId
const [sku]=await db.execute("INSERT INTO products(category_id,name,unit,texture_url,tile_width_mm,tile_height_mm) VALUES (?, 'Studio CI Marble','box','/studio/ci-tile.svg',600,600)",[category])
const {chromium,devices}=await import(pathToFileURL(path.join(process.env.PW_CORE_DIR,'index.mjs')).href)
const child=spawn('node',['node_modules/next/dist/bin/next','start','-p','3100'],{env:process.env,stdio:'inherit'})
const base='http://127.0.0.1:3100'
let browser
try{
 for(let i=0;i<90;i++){try{if((await fetch(base+'/contractor/login')).ok)break}catch{};await new Promise(r=>setTimeout(r,1000))}
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
 const guest=await browser.newPage();await guest.goto(base+'/contractor/visualizer');await guest.waitForURL('**/contractor/login')
 await guest.goto(base+'/admin/rewards-engine/catalogue');await guest.waitForURL('**/admin/login');await guest.close()
 async function login(user,device){
  const context=await browser.newContext(device);const page=await context.newPage()
  await page.goto(base+'/contractor/login')
  await page.getByLabel('Username or mobile number').fill(user);await page.getByLabel('Password',{exact:true}).fill(pw)
  await page.getByRole('button',{name:'Log in',exact:true}).click()
  await page.waitForURL(u=>!u.pathname.endsWith('/login'),{timeout:30000})
  await page.goto(base+'/contractor/visualizer')
  await page.getByRole('heading',{name:'3D Room Studio'}).waitFor({timeout:45000})
  assert.equal(await page.locator('[aria-labelledby="install-title"]').isVisible(),false,'installation promo must not obstruct studio')
  console.log('Authenticated contractor',user)
  return {context,page}
 }
 const android=await login('studio-ci-1',devices['Pixel 7'])
 const p=android.page
 const click=async(locator)=>{await locator.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest'}));await locator.click()}
 const tab=async name=>{const b=p.getByRole('navigation',{name:'Studio tools'}).getByRole('button',{name});if(await b.getAttribute('aria-pressed')!=='true')await b.click()}
 // Full screen keeps the same canvas, so the camera and finishes are not rebuilt.
 await p.getByRole('button',{name:'Reset camera'}).waitFor({timeout:60000})
 await p.evaluate(()=>{document.querySelector('[data-studio] canvas').dataset.kept='yes'})
 await p.getByRole('button',{name:'Full screen',exact:true}).click();await p.locator('main[data-fullscreen]').waitFor()
 await p.getByRole('button',{name:'Exit full screen'}).click();await p.locator('main:not([data-fullscreen])').waitFor()
 assert.equal(await p.locator('canvas[data-kept=yes]').count(),1,'fullscreen must keep the 3D canvas')
 await tab('Tiles');await p.getByRole('button',{name:'Tiles / stone'}).click()
 await p.getByRole('textbox',{name:'Search catalogue'}).fill('Studio CI Marble')
 await p.getByRole('button',{name:/^Studio CI Marble/}).click()
 await p.waitForTimeout(500);await p.getByRole('button',{name:'Undo'}).click();await p.getByRole('button',{name:'Redo'}).click()
 for(const size of ['full','half','peek']){if(size==='full')await p.getByRole('button',{name:'Make panel bigger'}).click();else await p.getByRole('button',{name:'Make panel smaller'}).click();await p.locator('[data-sheet='+size+']').waitFor()}
 await tab('Settings')
 await click(p.getByRole('button',{name:'Save with store'}))
 await p.getByText('Saved with store',{exact:true}).waitFor({timeout:30000});console.log('Store save succeeded')
 const [[row]]=await db.query("SELECT d.payload FROM rc_studio_designs d JOIN contractor_credentials c ON c.contractor_id=d.contractor_id WHERE c.username='studio-ci-1'")
 assert.ok(row,'shared design persisted');assert.equal(JSON.parse(row.payload).finishes.floor.productId,String(sku.insertId))
 await p.reload();await tab('Settings');await p.getByRole('button',{name:'Restore',exact:true}).waitFor({timeout:30000});await click(p.getByRole('button',{name:'Restore',exact:true}));console.log('Store restore succeeded')
 await mkdir('visualizer-test-output',{recursive:true});await p.screenshot({path:'visualizer-test-output/android-contract.png'})
 // A separate iPhone-sized Chromium profile verifies real authentication and account isolation.
 const ios=await login('studio-ci-2',devices['iPhone 13'])
 await ios.page.getByRole('button',{name:'Settings',exact:true}).click()
 assert.equal(await ios.page.getByRole('button',{name:'Restore',exact:true}).count(),0)
 await ios.page.screenshot({path:'visualizer-test-output/iphone-contract.png'})
 await ios.context.close()
 // Live camera fallback uses an actual fake-media stream in Chromium, not physical motion tracking.
 await tab('Tiles');await click(p.getByRole('button',{name:'Live camera preview'}))
 await p.getByText(/Tap four surface corners/).waitFor({timeout:20000})
 await click(p.getByRole('button',{name:'Close camera'}));console.log('Fake camera opened and closed')
 const admin=await browser.newPage({viewport:{width:1280,height:800}})
 await admin.goto(base+'/admin/login')
 await admin.getByLabel('Email or username').fill('studio-ci-admin');await admin.getByLabel('Password',{exact:true}).fill(pw)
 await admin.getByRole('button',{name:'Log in to Admin'}).click();await admin.waitForURL(u=>!u.pathname.endsWith('/login'),{timeout:30000})
 await admin.goto(base+'/admin/rewards-engine/catalogue')
 await admin.getByText('Visualizer · Materials, templates & shared designs',{exact:true}).click()
 const details=admin.locator('details').filter({has:admin.locator('summary').filter({hasText:'Studio CI Marble'})}).last()
 await details.locator('summary').first().click()
 await details.locator('input[name="price"]').fill('525')
 await details.locator('input[name="stock"]').fill('12')
 await details.locator('input[name="pack"]').fill('4')
 await details.getByRole('button',{name:'Save specifications'}).click()
 await admin.waitForTimeout(1500)
 let persisted
 for(let i=0;i<20;i++){const [[v]]=await db.execute("SELECT payload FROM rc_studio_settings WHERE kind='sku' AND item_id=?",[sku.insertId]);if(v){persisted=JSON.parse(v.payload);break}await new Promise(r=>setTimeout(r,500))}
 assert.equal(persisted?.price,525);assert.equal(persisted?.stock,12)
 await admin.screenshot({path:'visualizer-test-output/admin-spec.png'})
 await p.reload();await tab('Settings');await click(p.getByRole('button',{name:'Remove shared copy'}));await p.getByText('Removed shared copy',{exact:true}).waitFor({timeout:30000})
 const [[count]]=await db.query("SELECT COUNT(*) n FROM rc_studio_designs");assert.equal(Number(count.n),0)
 console.log('Actual login, guest redirect, account isolation, DB save/restore/remove, admin SKU edit and simulated mobile camera passed')
}finally{await browser?.close();child.kill();await db.end()}
