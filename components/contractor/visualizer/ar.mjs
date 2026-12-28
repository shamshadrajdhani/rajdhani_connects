import * as T from 'three'
export async function preview(session,src,width,height,surfaceWidth=width*.003,surfaceHeight=height*.003){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  let source,ended=false
  const map=new T.TextureLoader().load(src,()=>{if(ended)map.dispose()},undefined,()=>session.end().catch(()=>{}))
  map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(surfaceWidth/(width*.001),surfaceHeight/(height*.001))
  const tile=new T.Mesh(new T.PlaneGeometry(surfaceWidth,surfaceHeight).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map,side:T.DoubleSide}))
  const cursor=new T.Mesh(new T.RingGeometry(.04,.055,32).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x20ffaa,side:T.DoubleSide,depthTest:false}))
  for(const o of [tile,cursor]){o.matrixAutoUpdate=false;o.visible=false;scene.add(o)}
  cursor.renderOrder=2
  const place=()=>{if(cursor.visible){tile.matrix.copy(cursor.matrix).multiply(new T.Matrix4().makeTranslation(0,.008,0));tile.matrixWorldNeedsUpdate=true;tile.visible=true}}
  session.addEventListener('select',place)
  session.addEventListener('end',()=>{
    ended=true;renderer.setAnimationLoop(null);session.removeEventListener('select',place)
    try{source?.cancel()}catch{}
    for(const o of [tile,cursor]){o.geometry.dispose();o.material.dispose()}
    map.dispose();renderer.dispose()
  },{once:true})
  renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local')
  await renderer.xr.setSession(session)
  source=await session.requestHitTestSource({space:await session.requestReferenceSpace('viewer')})
  if(ended)return
  renderer.setAnimationLoop((_,frame)=>{
    if(!frame)return
    const pose=frame.getHitTestResults(source)[0]?.getPose(renderer.xr.getReferenceSpace())
    cursor.visible=!!pose
    if(pose){cursor.matrix.fromArray(pose.transform.matrix);cursor.matrixWorldNeedsUpdate=true}
    renderer.render(scene,camera)
  })
}