export const FT = 0.3048;
export const ROOMS = [
  { id: 'living', label: 'Living room', width: 18, depth: 14, height: 10, kind: 'living', x: 0, z: 0 },
  { id: 'kitchen', label: 'Kitchen', width: 14, depth: 12, height: 10, kind: 'kitchen', x: 5.8, z: 0 },
  { id: 'dining', label: 'Dining room', width: 14, depth: 12, height: 10, kind: 'dining', x: 10.4, z: 0 },
  { id: 'bedroom', label: 'Bedroom', width: 18, depth: 14, height: 10, kind: 'bedroom', x: 0, z: 4.6 },
  { id: 'bathroom', label: 'Bathroom', width: 14, depth: 12, height: 10, kind: 'bathroom', x: 5.8, z: 4.6 },
  { id: 'terrace', label: 'Exterior / terrace', width: 14, depth: 12, height: 10, kind: 'terrace', x: 10.4, z: 4.6 },
];
export const SURFACES = [
  {id:'floor',label:'Floor'}, {id:'back',label:'Back wall'}, {id:'left',label:'Left wall'},
  {id:'right',label:'Right wall'}, {id:'front',label:'Front wall'}, {id:'ceiling',label:'Ceiling'}
];
export const DEFAULT_FINISH = { mode:'paint', productId:'', color:'#e7e3db', layout:'straight', rotation:0, grout:'#c4bfb7', groutMm:2, gloss:0.28 };
export function finishFor(surface, value) {
  return {...DEFAULT_FINISH, color:surface==='floor'?'#b9a99a':surface==='ceiling'?'#f4f3ef':'#e7e3db', ...value};
}
export function surfaceSize(room, surface) {
  return surface==='floor'||surface==='ceiling'?[room.width,room.depth]:surface==='left'||surface==='right'?[room.depth,room.height]:[room.width,room.height];
}
export function estimateTiles(room, surface, tileWidth, tileHeight, waste, perBox, deduction=0) {
  const [w,h]=surfaceSize(room,surface);
  const area=Math.max(0,w*h-Math.max(0,deduction));
  if (![w,h,tileWidth,tileHeight,waste,perBox,deduction].every(Number.isFinite)||w<=0||h<=0||tileWidth<=0||tileHeight<=0||perBox<1||!Number.isInteger(perBox)||waste<0||waste>50||deduction<0) return null;
  const tileArea=tileWidth*tileHeight/(1000*FT)**2;
  const tiles=Math.max(0,Math.ceil(area/tileArea*(1+waste/100)-1e-9));
  return {area, tiles, boxes:Math.ceil(tiles/perBox), waste, perBox};
}
