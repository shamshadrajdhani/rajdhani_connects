import {createHash} from 'node:crypto'
import {mkdir,writeFile} from 'node:fs/promises'
const photos=['9_Irving_A_2014_hardwood_floors_living_room_and_part_of_bedroom.JPG','Brownish_floor_tiles.jpg','A_Cozy_Living_Room_Space.jpg']
await mkdir('public/studio/ml/fixtures',{recursive:true})
let count=0
for(const [i,name] of photos.entries()){
 const hash=createHash('md5').update(name).digest('hex')
 const url='https://upload.wikimedia.org/wikipedia/commons/'+hash[0]+'/'+hash.slice(0,2)+'/'+encodeURIComponent(name)
 try{const response=await fetch(url,{headers:{'User-Agent':'RajdhaniVisualizerAcceptance/1.0 (public photo fixture for automated tests)'},signal:AbortSignal.timeout(45000)});if(!response.ok)throw Error('HTTP '+response.status);const b=Buffer.from(await response.arrayBuffer());if(b.length<1000)throw Error('empty');await writeFile('public/studio/ml/fixtures/room-'+i+'.jpg',b);count++}catch(e){console.warn('Fixture '+name+': '+e.message)}
}
await writeFile('public/studio/ml/fixtures/index.json',JSON.stringify({count}))
console.log('Real photo fixtures downloaded:',count)
