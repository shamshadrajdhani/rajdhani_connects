export function shapeArea(room,side){
  const {width:w,depth:d,height:h}=room
  if(side==='floor'||side==='ceiling')return w*d*(room.shape==='L'?.84:1)
  return (['left','right'].includes(side)?d:w)*h*(room.kind==='terrace'&&side!=='back'?.33:1)
}
export function openings(room,side){
  if(room.kind==='terrace')return 0
  if(side==='right')return (room.door??2.6)*6.8
  if(side==='back')return (room.window??4)*3.4
  return 0
}
export function estimate(area,mmX,mmY,pack,waste,price,rate,adhesive,grout,delivery,bagPrice,groutPrice){
  if(![area,mmX,mmY,pack,waste,price,rate,adhesive,grout,delivery,bagPrice,groutPrice].every(v=>Number.isFinite(v)&&v>=0)||!mmX||!mmY||!Number.isInteger(pack)||!pack)return null
  const m2=area*.09290304
  const tiles=Math.max(0,Math.ceil(m2*1e6*(1+waste/100)/(mmX*mmY)-1e-9))
  const boxes=Math.ceil(tiles/pack),bags=Math.ceil(m2*adhesive/20),kg=Math.ceil(m2*grout*10)/10
  return {tiles,boxes,bags,kg,total:boxes*price+rate*area+delivery+bags*bagPrice+kg*groutPrice}
}
export function layoutPlan(rooms){
  const cells=rooms.map((r,i)=>({...r,slot:r.slot??i}))
  const widths=[0,1,2].map(i=>Math.max(0,...cells.filter(r=>r.slot<6&&r.slot%3===i).map(r=>r.width))*.3048)
  const depth=Math.max(0,...cells.filter(r=>r.slot<3).map(r=>r.depth))*.3048
  return cells.map(r=>({...r,x:widths.slice(0,r.slot%3).reduce((a,b)=>a+b+.14,0)+r.width*.1524,z:(r.slot<3?0:depth+.14)+r.depth*.1524})).map(r=>({...r,x:Number.isFinite(r.planX)?r.planX*.3048:r.x,z:Number.isFinite(r.planZ)?r.planZ*.3048:r.z}))
}
