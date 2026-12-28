import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { special, zoneMap } from './patterns.mjs'
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FT, SURFACES, finishFor, surfaceSize } from './data.mjs';

const WHITE = '#f7f2e8';
const OAK = '#997650';
const CHARCOAL = '#383c3e';
const CREAM = '#e2d4bc';
function canvas(w=512,h=512) { const c=document.createElement('canvas'); c.width=w;c.height=h;return c; }
function colorTexture(color, kind) {
  const c=canvas(256,256), x=c.getContext('2d');
  x.fillStyle=color;x.fillRect(0,0,256,256);
  let seed=37;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  if(kind==='wood'){
    for(let i=0;i<240;i++){
      x.strokeStyle=i%3===0?'rgba(50,28,14,.22)':'rgba(255,242,210,.12)';
      const y=rnd()*256; x.lineWidth=.5+rnd()*1.6;x.beginPath();x.moveTo(0,y);
      x.bezierCurveTo(60,y+(rnd()-.5)*15,130,y+(rnd()-.5)*20,256,y);x.stroke();
    }
  }else{
    for(let i=0;i<4500;i++){x.fillStyle=i%2?'rgba(0,0,0,.045)':'rgba(255,255,255,.07)';x.fillRect(rnd()*256,rnd()*256,2,2);}
  }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;return t;
}
function materials(){
  const m={
    oak:new THREE.MeshStandardMaterial({map:colorTexture(OAK,'wood'),roughness:.56}),
    walnut:new THREE.MeshStandardMaterial({map:colorTexture('#5c4434','wood'),roughness:.53}),
    cream:new THREE.MeshStandardMaterial({map:colorTexture(CREAM,'fabric'),roughness:.96}),
    linen:new THREE.MeshStandardMaterial({map:colorTexture('#e8e6e0','fabric'),roughness:.96}),
    fabric:new THREE.MeshStandardMaterial({map:colorTexture('#405762','fabric'),roughness:.95}),
    rug:new THREE.MeshStandardMaterial({map:colorTexture('#d0c2aa','fabric'),roughness:1}),
    dark:new THREE.MeshStandardMaterial({color:CHARCOAL,roughness:.4}),
    metal:new THREE.MeshStandardMaterial({color:'#b89460',metalness:.7,roughness:.3}),
    ceramic:new THREE.MeshStandardMaterial({color:WHITE,roughness:.28}),
    black:new THREE.MeshStandardMaterial({color:'#111719',roughness:.18,metalness:.3}),
    leaf:new THREE.MeshStandardMaterial({color:'#526744',roughness:.95}),
    glass:new THREE.MeshStandardMaterial({color:'#c9dbe1',roughness:.22,metalness:.05}),
    light:new THREE.MeshStandardMaterial({color:'#fff5d7',emissive:'#ffe5b8',emissiveIntensity:.75,roughness:.6}),
  };
  for(const key of ['cream','linen','fabric'])m[key].userData.rounded=true;
  return m;
}
function box(g,mat,w,h,d,x,y,z){
  if(w<=0||h<=0||d<=0)return null;
  const m=new THREE.Mesh(mat.userData.rounded?new RoundedBoxGeometry(w,h,d,2,Math.min(.07,w*.2,h*.2,d*.2)):new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;
}
function cylinder(g,mat,r1,r2,h,x,y,z){
  const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,20),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;
}
function sphere(g,mat,x,y,z,sx,sy,sz){
  const m=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;g.add(m);return m;
}
function group(g,x=0,y=0,z=0){const o=new THREE.Group();o.position.set(x,y,z);g.add(o);return o;}
function plant(g,m,x,z){
  cylinder(g,m.ceramic,.21,.15,.34,x,.17,z);cylinder(g,m.walnut,.022,.022,.65,x,.59,z);
  for(let i=0;i<9;i++){const a=i*2.4;const l=sphere(g,m.leaf,x+Math.sin(a)*.16,.49+i*.076,z+Math.cos(a)*.16,.13,.045,.09);l.rotation.z=.5*Math.sin(a);l.rotation.y=a;}
}
function lamp(g,m,x,z){
  cylinder(g,m.metal,.21,.21,.035,x,.035,z);cylinder(g,m.metal,.025,.025,1.26,x,.67,z);
  cylinder(g,m.light,.12,.25,.26,x,1.39,z);
}
function art(g,m,x,y,z){
  box(g,m.walnut,.67,.53,.035,x,y,z);box(g,m.linen,.59,.45,.04,x,y,z+.009);
  box(g,m.fabric,.25,.28,.045,x-.08,y-.02,z+.02);box(g,m.oak,.2,.21,.05,x+.11,y+.05,z+.025);
}
function chair(g,m,x,z,angle=0){
  const c=group(g,x,0,z);c.rotation.y=angle;
  box(c,m.cream,.45,.1,.46,0,.47,0);
  box(c,m.oak,.45,.53,.075,0,.75,-.2);
  for(const u of [-.18,.18])for(const v of [-.17,.17])box(c,m.walnut,.045,.43,.045,u,.22,v);
}
function furniture(g,m,r,w,d) {
  const f=group(g);f.name='furniture';
  const k=r.kind;
  if(k==='living'){
    const sw=Math.min(2.65,w*.60);const z=-d/2+.61;
    const sofa=group(f,0,0,z);sofa.name='sofa-fallback'
    box(sofa,m.walnut,sw,.2,.89,0,.18,0);box(sofa,m.cream,sw,.21,.86,0,.38,0);
    box(sofa,m.cream,sw,.62,.19,0,.7,-.36);
    for(const x of [-sw/2+.12,sw/2-.12])box(sofa,m.cream,.23,.45,.88,x,.52,0);
    for(let i=0;i<3;i++){const x=(i-1)*sw/3;box(sofa,m.linen,sw/3-.08,.13,.52,x,.53,.04);box(sofa,i===1?m.fabric:m.cream,.51,.37,.15,x,.77,-.23);}
    box(f,m.rug,w*.65,.016,d*.48,0,.015,.4);
    box(f,m.oak,1.22,.1,.65,0,.52,.25);
    for(const x of [-.51,.51])for(const z2 of [-.24,.24])box(f,m.walnut,.07,.46,.07,x,.24,.25+z2);
    const tv=group(f,w/2-.13,0,-.05);tv.rotation.y=-Math.PI/2;
    box(tv,m.walnut,Math.min(2.35,d*.7),.51,.4,0,.28,0);
    box(tv,m.black,Math.min(1.72,d*.48),.96,.07,0,1.45,.04);
    for(let i=0;i<19;i++)box(tv,m.oak,.035,1.87,.055,(i-9)*.105,1.36,-.07);
    lamp(f,m,-w/2+.35,-d/2+.45);plant(f,m,w/2-.45,-d/2+.4);
    art(f,m,-.66,1.64,-d/2+.08);art(f,m,.66,1.64,-d/2+.08);
  }else if(k==='bedroom'){
    const bw=Math.min(1.88,w*.52),bz=-d/2+1.14;
    box(f,m.walnut,bw+.09,.29,2.12,0,.24,bz);box(f,m.linen,bw,.23,2.02,0,.49,bz);
    box(f,m.cream,bw+.27,1.05,.16,0,.85,bz-1.04);
    box(f,m.fabric,bw,.10,1.31,0,.66,bz+.34);
    for(const x of [-bw*.24,bw*.24])box(f,m.linen,bw*.43,.13,.46,x,.68,bz-.65);
    for(const x of [-bw/2-.37,bw/2+.37]){
      box(f,m.oak,.5,.5,.47,x,.27,bz-.68);cylinder(f,m.metal,.08,.08,.05,x,.55,bz-.68);
      cylinder(f,m.light,.09,.16,.2,x,.72,bz-.68);
    }
    box(f,m.rug,Math.min(w*.76,bw+1.1),.014,2.5,0,.009,bz+.45);
    const console=group(f,w/2-.25,0,.65);console.rotation.y=-Math.PI/2;
    box(console,m.walnut,1.65,.57,.5,0,.31,0);box(console,m.black,1.25,.73,.05,0,1.24,.03);
    art(f,m,0,1.78,-d/2+.08);plant(f,m,-w/2+.35,d/2-.3);
  }else if(k==='kitchen'||k==='bathroom'){
    const bath=k==='bathroom';const n=Math.max(2,Math.floor((w-.45)/.62));const cw=(w-.45)/n;
    for(let i=0;i<n;i++){const x=-w/2+.225+cw*(i+.5);const z=-d/2+.32;
      box(f,m.oak,cw-.018,.83,.61,x,.465,z);
      box(f,m.walnut,cw-.1,.035,.035,x,.75,z+.32);
      if(!bath){box(f,m.linen,cw-.022,.67,.36,x,2.13,-d/2+.19);box(f,m.metal,cw*.43,.026,.03,x,1.87,-d/2+.39);}
    }
    box(f,bath?m.ceramic:m.black,w-.42,.06,.68,0,.92,-d/2+.34);
    box(f,m.dark,.52,.037,.36,.4,.96,-d/2+.33);box(f,m.metal,.43,.02,.28,.4,.979,-d/2+.33);
    cylinder(f,m.metal,.026,.026,.22,.4,1.08,-d/2+.12);
    if(bath){
      box(f,m.glass,1.22,1.93,.027,w/2-.7,.99,d/2-.85);box(f,m.metal,1.25,.04,.045,w/2-.7,1.96,d/2-.85);
      box(f,m.ceramic,1.21,.075,.86,w/2-.7,.08,d/2-.43);
      box(f,m.ceramic,.41,.5,.33,-w/2+.44,.3,.8);sphere(f,m.ceramic,-w/2+.44,.48,1.08,.22,.12,.33);
      box(f,m.glass,.92,.74,.045,.1,1.57,-d/2+.06);
    }else{
      box(f,m.metal,.76,1.8,.69,w/2-.45,.96,.72);
      box(f,m.dark,.02,.44,.05,w/2-.84,1.26,.9);
      const iw=Math.min(1.72,w*.55);box(f,m.oak,iw,.83,.71,0,.48,.57);box(f,m.ceramic,iw+.15,.07,.9,0,.93,.57);
      for(const x of [-.47,.47])chair(f,m,x,1.34,Math.PI);
      for(const x of [-.55,.55]){cylinder(f,m.metal,.013,.013,.5,x,r.height*FT-.25,.57);sphere(f,m.light,x,r.height*FT-.59,.57,.13,.17,.13);}
    }
  }else if(k==='dining'||k==='terrace'){
    const tw=Math.min(w*.52,1.65),td=Math.min(d*.58,1.9);
    box(f,m.rug,Math.min(w*.82,tw+1.35),.012,Math.min(d*.84,td+1.4),0,.011,0);
    box(f,m.oak,tw,.09,td,0,.82,0);
    for(const x of [-tw*.38,tw*.38])for(const z of [-td*.37,td*.37])box(f,m.walnut,.07,.78,.07,x,.4,z);
    for(const z of [-td*.28,td*.28]){chair(f,m,-tw/2-.32,z,Math.PI/2);chair(f,m,tw/2+.32,z,-Math.PI/2);}
    chair(f,m,0,-td/2-.32,0);chair(f,m,0,td/2+.32,Math.PI);
    for(const x of [-w/2+.35,w/2-.35])plant(f,m,x,-d/2+.37);
    if(k==='dining')art(f,m,0,1.7,-d/2+.075);
  }
  return f;
}
function texturePattern(img,finish,tw,th,other){
  // Two repeat cells preserve alternating rows and give the grout a physically meaningful width.
  const c=canvas(768,768), ctx=c.getContext('2d');const half=384;
  if(['checker','bookmatch','basket','chevron'].includes(finish.layout)){
    special(ctx,img,other,finish,tw,th)
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4
    if(finish.layout==='basket')t.userData.period=[2*Math.max(tw,th),2*Math.max(tw,th)]
    return t
  }
  if(finish.layout==='herringbone'){
    const short=Math.min(tw,th),ratio=Math.max(tw,th)/short,n=Math.round(ratio);
    if(n>=2&&n<=4&&Math.abs(ratio-n)<.02){
      const count=2*n,step=c.width/count,gap=Math.min(step*.18,step*finish.groutMm/short);
      const draw=(x,y,vertical)=>{
        ctx.save();ctx.translate(x,y);
        const w=vertical?step:step*n,h=vertical?step*n:step;
        if((tw<th&&!vertical)||(tw>th&&vertical)){
          ctx.translate(w/2,h/2);ctx.rotate(Math.PI/2);ctx.drawImage(img,-h/2+gap/2,-w/2+gap/2,h-gap,w-gap);
        }else ctx.drawImage(img,gap/2,gap/2,w-gap,h-gap);
        ctx.restore();
      };
      ctx.fillStyle=finish.grout;ctx.fillRect(0,0,c.width,c.height);
      for(let y=-n;y<count+n;y++)for(let x=-n;x<count+n;x++){
        const m=((x-y)%count+count)%count;
        if(m===0)draw(x*step,y*step,false);
        if(m===count-1)draw(x*step,y*step,true);
      }
      const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;
      tex.userData.period=[count*short,count*short];return tex;
    }
  }
  const gx=Math.min(half*.18,half*finish.groutMm/tw),gy=Math.min(half*.18,half*finish.groutMm/th);
  ctx.fillStyle=finish.grout;ctx.fillRect(0,0,768,768);
  for(let row=0;row<2;row++){
    const offset=finish.layout==='staggered'&&row===1?half/2:0;
    for(let col=-1;col<3;col++){
      const x=col*half+offset+gx/2,y=row*half+gy/2;
      ctx.drawImage(img,x,y,half-gx,half-gy);
    }
  }
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;
  return tex;
}
function loadImage(src){
  return new Promise((resolve,reject)=>{const image=new Image();image.crossOrigin='anonymous';image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Texture could not load'));image.src=src;});
}
function dispose(group){
  const geometries=new Set(),materials=new Set(),textures=new Set();
  group.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)for(const m of [].concat(o.material)){materials.add(m);if(m.map)textures.add(m.map);}});
  geometries.forEach(g=>g.dispose());textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());
}
export function createRoomEngine(host,callbacks){
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.24;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.domElement.style.cssText='width:100%;height:100%;display:block;touch-action:none;outline:none';
  renderer.domElement.setAttribute('aria-label','Interactive furnished 3D rooms');
  host.appendChild(renderer.domElement);
  const scene=new THREE.Scene();scene.background=new THREE.Color('#e4e5e2');
  const pmrem=new THREE.PMREMGenerator(renderer);const envScene=new RoomEnvironment();const envTarget=pmrem.fromScene(envScene,.04);
  scene.environment=envTarget.texture;scene.environmentIntensity=.46;envScene.dispose();pmrem.dispose();
  const camera=new THREE.PerspectiveCamera(48,1,.055,100);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.12;controls.minDistance=.7;controls.maxDistance=35;controls.maxPolarAngle=Math.PI/2-.025;
  const ambient=new THREE.HemisphereLight('#f8f0de','#777d88',2.15);scene.add(ambient);
  const sun=new THREE.DirectionalLight('#fff4df',2.55);sun.position.set(5,11,7);sun.castShadow=true;
  sun.shadow.mapSize.set(1536,1536);sun.shadow.bias=-.00025;sun.shadow.normalBias=.035;
  Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:.5,far:40});scene.add(sun);scene.add(sun.target);
  let root=new THREE.Group(), roomObjects=new Map(), surfaces=new Map(), allRooms=[], currentRoom='', house=false, roof=false, furnitureVisible=true, interior=false, view='orbit', dead=false, frame=0, version=0;
  let selected='', activeSurface='floor', before=false, applied={}, products=[], sceneToken=0;
  let materialLibrary;scene.add(root);
  const outline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({color:'#3b806c',transparent:true,opacity:.85,depthTest:true}));outline.visible=false;scene.add(outline);
  const images=new Map()
  let night=false,recording=false,stopFilm=false,level=.6
  const lampLights=[]
  const sofaAsset=new GLTFLoader().loadAsync('/studio/sofa.glb').then(v=>v.scene).catch(()=>null)
  const chairAsset=new GLTFLoader().loadAsync('/studio/chair.glb').then(v=>v.scene).catch(()=>null)
  function lighting(){
    ambient.intensity=night?.48+level*.35:1.05+level*1.6
    sun.intensity=night?.22:1.2+level*2.7
    scene.environmentIntensity=night?.18:.46
    scene.background.set(night?'#17212b':'#e5e7e4')
    for(const lamp of lampLights)lamp.intensity=lamp.userData.daylight?(night?0:5*level):(night?10:1.1)
    dirty=true
  }
  function imageFor(url){
    if(!images.has(url)){
      if(images.size>=24)images.delete(images.keys().next().value)
      images.set(url,loadImage(url).catch(err=>{images.delete(url);throw err}))
    }
    return images.get(url)
  }
  const ray=new THREE.Raycaster(), pointer=new THREE.Vector2();
  let down=null,dirty=true;
  function render(){if(dead)return;const changed=!recording&&controls.update();if(dirty||changed){updateCutaway();renderer.render(scene,camera);dirty=false;}frame=requestAnimationFrame(render);}
  function resize(){const w=host.clientWidth,h=host.clientHeight;if(w<1||h<1)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true;}
  const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(host);
  function cutOpening(mesh,w,h,cx,ow,oh,isWindow,right=false){
    const lo=Math.max(-w/2+.001,cx-ow/2),hi=Math.min(w/2-.001,cx+ow/2)
    const bottom=isWindow?Math.max(.01,Math.min(h-oh-.01,1.65-oh/2)):0,top=Math.min(h-.01,bottom+oh)
    const shape=new THREE.Shape();shape.moveTo(-w/2,0)
    if(!isWindow){shape.lineTo(lo,0);shape.lineTo(lo,top);shape.lineTo(hi,top);shape.lineTo(hi,0)}
    shape.lineTo(w/2,0);shape.lineTo(w/2,h);shape.lineTo(-w/2,h);shape.closePath()
    if(isWindow){const hole=new THREE.Path();hole.moveTo(lo,bottom);hole.lineTo(lo,top);hole.lineTo(hi,top);hole.lineTo(hi,bottom);hole.closePath();shape.holes.push(hole)}
    const geo=new THREE.ShapeGeometry(shape),uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,(uv.getX(i)+w/2)/w,uv.getY(i)/h)
    geo.translate(0,-h/2,0);if(right)geo.rotateY(-Math.PI/2)
    mesh.geometry.dispose();mesh.geometry=geo;mesh.material.side=THREE.DoubleSide;mesh.castShadow=true
  }
  function surface(g,r,id,w,h,d,x,y,z){
    const base=finishFor(id);const material=new THREE.MeshPhysicalMaterial({color:base.color,roughness:.82,metalness:0,clearcoat:0,clearcoatRoughness:.3});
    const mesh=box(g,material,w,h,d,x,y,z);mesh.castShadow=false;mesh.userData={room:r.id,surface:id};
    const size=surfaceSize(r,id);
    surfaces.set(r.id+':'+id,{mesh,base,size,token:0});
    return mesh;
  }
  function build(rooms){
    const token=++sceneToken;lampLights.length=0;dispose(root);scene.remove(root);root=new THREE.Group();scene.add(root);roomObjects=new Map();surfaces=new Map();materialLibrary=materials();allRooms=rooms;
    for(const r of rooms){
      const w=r.width*FT,d=r.depth*FT,h=r.height*FT,t=.11,g=group(root,r.x,(r.level??0)*5.05,r.z);
      const floor=surface(g,r,'floor',w,.1,d,0,-.05,0);
      const back=surface(g,r,'back',w,h,t,0,h/2,-d/2);
      const front=surface(g,r,'front',w,h,t,0,h/2,d/2);
      const left=surface(g,r,'left',t,h,d,-w/2,h/2,0);
      const right=surface(g,r,'right',t,h,d,w/2,h/2,0);
      const ceiling=surface(g,r,'ceiling',w,.08,d,0,h+.04,0);
      const decor=group(g);
      // Window/door trim is intentionally outside the selectable finish; geometry remains editable.
      const bk=group(decor,0,0,-d/2+.071);
      box(bk,materialLibrary.dark,Math.min(1.4,w*.28),1.13,.035,-w*.27,1.65,0);
      box(bk,materialLibrary.glass,Math.min(1.28,w*.25),1.01,.04,-w*.27,1.65,.013);
      box(bk,materialLibrary.dark,.035,1.08,.055,-w*.27,1.65,.024);
      const door=group(decor,w/2-.055,0,d*.29);door.rotation.y=-Math.PI/2;
      box(door,materialLibrary.walnut,.78,2.1,.025,0,1.06,0);
      box(door,materialLibrary.oak,.68,1.94,.035,0,1.06,.02);box(door,materialLibrary.metal,.13,.035,.07,.27,1.05,.055);
      bk.position.x=(r.windowPos??.31)*(w-(r.window??4)*FT)+(r.window??4)*FT/2-w/2
      const frameWidth=Math.min(1.4,w*.28)
      for(const child of bk.children)child.position.x+=w*.27
      bk.position.y=.05;bk.scale.set((r.window??4)*FT/frameWidth,3.4*FT/1.13,1)
      bk.position.y=1.65*(1-bk.scale.y)
      door.position.z=((r.doorPos??.83)-.5)*(d-(r.door??2.6)*FT)
      door.scale.set((r.door??2.6)*FT/.78,6.8*FT/2.1,1)
      for(const sign of [-1,1]){
        const wing=group(bk,sign*frameWidth*.48,0,.075)
        for(let j=0;j<9;j++)cylinder(wing,materialLibrary.linen,.028,.037,1.62,j*.027*sign,1.48,.022*Math.sin(j*2))
      }
      if(r.kind!=='terrace'){
        cutOpening(back,w,h,bk.position.x,(r.window??4)*FT,3.4*FT,true)
        if(r.shape!=='L')cutOpening(right,d,h,door.position.z,(r.door??2.6)*FT,6.8*FT,false,true)
        const daylight=new THREE.PointLight('#e2edff',3,Math.max(w,d)*1.4,2);daylight.position.set(bk.position.x,1.65,-d/2+.18);g.add(daylight);daylight.userData.daylight=true;lampLights.push(daylight)
        box(decor,materialLibrary.ceramic,(r.window??4)*FT+.15,.055,.22,bk.position.x,1.65-3.4*FT/2,-d/2+.06)
      }
      const light=new THREE.PointLight('#ffca85',1,Math.max(w,d)*1.25,2)
      light.position.set(0,h-.29,0);g.add(light);lampLights.push(light)
      for(const x of [-.3,.3])for(const z of [-.28,.28])cylinder(decor,materialLibrary.light,.07,.07,.022,x*w,h-.025,z*d)
      const f=furniture(g,materialLibrary,r,w,d);
      if(r.kind==='living')sofaAsset.then(model=>{
        if(!model||dead||token!==sceneToken)return
        const replacement=model.clone(true),fallback=f.getObjectByName('sofa-fallback')
        if(!fallback)return
        replacement.position.copy(fallback.position);replacement.scale.x=Math.min(2.65,w*.60)/2.65
        replacement.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;o.geometry=o.geometry.clone();o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone()}})
        fallback.visible=false;f.add(replacement);dirty=true
      })
      if(['living','bedroom'].includes(r.kind)&&!r.steps&&w>3.4&&d>3.1)chairAsset.then(model=>{
        if(!model||dead||token!==sceneToken)return
        const chair=model.clone(true);chair.position.set(-w/2+.58,0,d/2-.67);chair.rotation.y=2.55
        chair.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;o.geometry=o.geometry.clone();o.material=o.material.clone()}})
        f.add(chair);dirty=true
      })
      if(r.shape==='L'){
        // Remove the front-right corner and continue the wall finish around the return.
        const shape=new THREE.Shape()
        shape.moveTo(0,0);shape.lineTo(w*.6,0);shape.lineTo(w*.6,d*.4);shape.lineTo(w,d*.4);shape.lineTo(w,d);shape.lineTo(0,d);shape.closePath()
        for(const obj of [floor,ceiling]){
          const geo=new THREE.ShapeGeometry(shape),uv=geo.attributes.uv
          for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/w,uv.getY(i)/d)
          geo.translate(-w/2,-d/2,0);geo.rotateX(-Math.PI/2);obj.geometry.dispose();obj.geometry=geo;obj.position.y=obj===floor?0:h;obj.material.side=THREE.DoubleSide
        }
        front.scale.x=.6;front.position.x=-.2*w;right.scale.z=.6;right.position.z=-.2*d
        const retA=box(g,front.material,w*.4,h,t,.3*w,h/2,.1*d)
        const retB=box(g,right.material,t,h,d*.4,.1*w,h/2,.3*d)
        retA.userData=front.userData;retB.userData=right.userData
        front.userData.returnMesh=retA;right.userData.returnMesh=retB
        door.position.z=-.2*d+((r.doorPos??.83)-.5)*Math.max(0,.6*d-(r.door??2.6)*FT)
        for(const [mesh,axis,scale] of [[front,'x',.6],[right,'z',.6],[retA,'x',.4],[retB,'z',.4]]){
          const uv=mesh.geometry.attributes.uv
          for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*scale)
        }
      }
      if(r.steps){
        for(let i=0;i<5;i++){
          const step=box(g,floor.material,.92,.16*(i+1),.29,-w/2+.54,.08*(i+1),d/2-.22-i*.29)
          step.userData={room:r.id,surface:'floor'}
          const uv=step.geometry.attributes.uv
          for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*.92/w,uv.getY(j)*.29/d)
        }
      }
      if(r.kind==='terrace'){bk.visible=false;door.visible=false;for(const mesh of [front,left,right]){mesh.scale.y=.33;mesh.position.y=h*.165}}
      f.scale.setScalar(Math.min(1,w/3.65,d/3.45,r.shape==='L'?.79:1))
      if(r.shape==='L'){f.position.x=-.07*w;f.position.z=-.07*d}
      f.position.x+=(r.furnX??0)*FT;f.position.z+=(r.furnZ??0)*FT;f.rotation.y=(r.furnAngle??0)*Math.PI/180
      roomObjects.set(r.id,{g,r,w,d,h,wall:{back,front,left,right},ceiling,f,bk,door,floor});
    }
    lighting();applyDesigns(applied,products,before);markSelected(selected,activeSurface);
    setView(currentRoom||rooms[0]?.id,house,view);
  }
  function updateCutaway(){
    for(const o of roomObjects.values()){
      const {g,r,w,d,h,wall,ceiling,f,bk,door}=o;g.visible=house||r.id===currentRoom;if(!g.visible)continue;
      const x=camera.position.x-g.position.x,z=camera.position.z-g.position.z;
      wall.back.visible=house||interior||z>=-d/2-.1;
      wall.front.visible=house||interior||z<=d/2+.1;
      wall.left.visible=house||interior||x>=-w/2-.1;
      wall.right.visible=house||interior||x<=w/2+.1;
      if(activeSurface==='ceiling'&&r.id===currentRoom&&!house&&interior)ceiling.visible=true;
      else ceiling.visible=roof&&(house||interior);
      for(const lamp of lampLights)if(lamp.parent===g)lamp.visible=!house||r.id===currentRoom;f.visible=furnitureVisible;bk.visible=wall.back.visible&&r.kind!=='terrace';door.visible=wall.right.visible&&r.kind!=='terrace';for(const side of [wall.front,wall.right])if(side.userData.returnMesh)side.userData.returnMesh.visible=side.visible;
    }
    const entry=surfaces.get(selected+':'+activeSurface);outline.visible=!recording&&!!entry&&entry.mesh.visible&&entry.mesh.parent.visible&&!before&&!house;
    if(outline.visible){entry.mesh.updateWorldMatrix(true,false);outline.position.setFromMatrixPosition(entry.mesh.matrixWorld);entry.mesh.matrixWorld.decompose(outline.position,outline.quaternion,outline.scale);}
  }
  function setView(roomId,whole=false,mode='orbit'){
    currentRoom=roomId;house=whole;view=mode;interior=!whole&&mode==='interior';
    const o=roomObjects.get(roomId);if(!o)return;
    controls.maxPolarAngle=interior?Math.PI*.86:Math.PI/2-.025
    if(whole){
      const minX=Math.min(...allRooms.map(r=>r.x-r.width*FT/2)),maxX=Math.max(...allRooms.map(r=>r.x+r.width*FT/2));
      const minZ=Math.min(...allRooms.map(r=>r.z-r.depth*FT/2)),maxZ=Math.max(...allRooms.map(r=>r.z+r.depth*FT/2));
      const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2,span=Math.max(maxX-minX,maxZ-minZ)*(camera.aspect<1?1.35:1);
      const top=Math.max(...allRooms.map(r=>(r.level??0)*5.05+r.height*FT));controls.target.set(cx,top*.42,cz);camera.position.set(cx+span*.8,top+span*.9,cz+span*.9);controls.minDistance=3;controls.maxDistance=Math.max(70,span*4);
    }else if(interior){
      controls.target.set(o.g.position.x,o.g.position.y+1.35,o.g.position.z-o.d*.30);
      camera.position.set(o.g.position.x+o.w*(o.r.shape==='L'?-.18:.29),o.g.position.y+Math.min(o.h*.59,1.68),o.g.position.z+o.d*.40);
      controls.minDistance=.35;controls.maxDistance=Math.max(o.w,o.d)*.94;
    }else{
      const span=Math.max(o.w,o.d)*(camera.aspect<1?1.25:1);
      controls.target.set(o.g.position.x,o.g.position.y+o.h*.43,o.g.position.z);
      camera.position.set(o.g.position.x+span*.84,o.g.position.y+span*.76+o.h*.43,o.g.position.z+span*1.02);
      controls.minDistance=1.1;controls.maxDistance=span*3.8;
    }
    const shadowSpan=whole?Math.max(12,...allRooms.map(r=>Math.hypot(r.x-controls.target.x,r.z-controls.target.z)+Math.max(r.width,r.depth)*FT/2)):Math.max(o.w,o.d,o.h)*.85+1
    sun.target.position.copy(controls.target)
    sun.position.copy(controls.target).add(new THREE.Vector3(shadowSpan*.7,shadowSpan*1.3,shadowSpan*.95))
    Object.assign(sun.shadow.camera,{left:-shadowSpan,right:shadowSpan,top:shadowSpan,bottom:-shadowSpan,near:.2,far:shadowSpan*4});sun.shadow.camera.updateProjectionMatrix()
    controls.update();dirty=true;
  }
  function markSelected(roomId,id){selected=roomId;activeSurface=id;const s=surfaces.get(roomId+':'+id);outline.geometry.dispose();outline.geometry=s?new THREE.EdgesGeometry(s.mesh.geometry):new THREE.BufferGeometry();dirty=true;}
  function applyDesigns(designs,items,original=false){
    applied=designs;products=items;before=original;
    const generation=++version;dirty=true;
    for(const [key,s] of surfaces){
      const [rid,id]=key.split(':');const finish=finishFor(id,original?undefined:designs[rid]?.[id]);
      const product=items.find(p=>p.id===finish.productId);
      const mat=s.mesh.material;
      if(mat.map){mat.map.dispose();mat.map=null;}
      mat.color.set(finish.color);mat.roughness=1-Math.max(.04,Math.min(.93,finish.gloss));mat.metalness=0;mat.clearcoat=finish.mode==='tile'?Math.max(0,(finish.gloss-.4)*1.35):0;mat.clearcoatRoughness=Math.max(.075,1-finish.gloss);mat.needsUpdate=true;
      if(finish.mode!=='tile'||!product?.texture){
        if(id==='floor'&&(original||!designs[rid]?.[id])){const c=canvas(256,256),ctx=c.getContext('2d');ctx.fillStyle='#e1d7c7';ctx.fillRect(0,0,256,256);for(let i=0;i<24;i++){ctx.strokeStyle='rgba(135,120,105,.13)';ctx.beginPath();ctx.moveTo(0,(i*59)%256);ctx.bezierCurveTo(70,(i*31)%256,168,(i*81)%256,256,(i*93)%256);ctx.stroke();}const t=texturePattern(c,finish,600,600);t.repeat.set(s.size[0]*FT/.6/2,s.size[1]*FT/.6/2);mat.map=t;mat.color.set('#fff');mat.needsUpdate=true;}
        dirty=true;continue;
      }
      const accent=items.find(p=>p.id===finish.accent)
      const src=product.studio?.faces?.includes(finish.face)?finish.face:product.texture
      Promise.all([imageFor(src),accent?.texture?imageFor(accent.texture):null]).then(([img,second])=>{
        if(dead||version!==generation||surfaces.get(key)!==s)return;
        const tw=product.tileSizeMm?.width||600,th=product.tileSizeMm?.height||600;
        const tex=texturePattern(img,finish,tw,th,second),rot=(finish.rotation+(finish.layout==='diagonal'||finish.layout==='herringbone'?45:0))*Math.PI/180;
        // Transform UVs into world-size coordinates before rotating. Rectangular tiles keep their proportions.
        const [px,py]=tex.userData.period||[2*tw,2*th];
        const sx=s.size[0]*FT*1000/px,sy=s.size[1]*FT*1000/py;
        const c=Math.cos(rot),q=Math.sin(rot);
        tex.matrixAutoUpdate=false;
        tex.matrix.set(c*sx, q*s.size[1]*FT*1000/px,0,-q*s.size[0]*FT*1000/py, c*sy,0,0,0,1);
        mat.map=finish.zone&&finish.zone!=='full'?zoneMap(THREE,tex,second,finish,s.size,accent):tex;mat.color.set('#ffffff');mat.needsUpdate=true;dirty=true;
      }).catch(()=>{if(!dead&&version===generation)callbacks.error('Some catalogue textures could not load. Check the product texture and image permissions.');});
    }
  }
  function pick(e){
    const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);
    // Pick frontmost visible mesh (furniture blocks surfaces instead of clicking through it).
    const hits=ray.intersectObjects(root.children,true).filter(hit=>{let p=hit.object;while(p){if(!p.visible)return false;p=p.parent;}return true;});
    const hit=hits[0];if(!hit)return;
    let obj=hit.object;while(obj&&!obj.userData.room){if(house&&roomObjects.has(obj.parent?.name))break;obj=obj.parent;}
    if(obj?.userData.room)callbacks.select(obj.userData.room,obj.userData.surface);
    else if(house){for(const [rid,o] of roomObjects){let p=hit.object;while(p){if(p===o.g){callbacks.select(rid,'floor');return;}p=p.parent;}}}
  }
  const downHandler=e=>{if(!e.isPrimary)return;down={x:e.clientX,y:e.clientY};};
  const upHandler=e=>{if(e.isPrimary&&down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<7)pick(e);down=null;};
  const cancelHandler=()=>{down=null;};
  const changeHandler=()=>{dirty=true;};
  const contextLost=e=>{e.preventDefault();callbacks.error('3D graphics context lost. Reopen this mode or try a lower-power device.');};
  renderer.domElement.addEventListener('pointerdown',downHandler);renderer.domElement.addEventListener('pointerup',upHandler);renderer.domElement.addEventListener('pointercancel',cancelHandler);renderer.domElement.addEventListener('webglcontextlost',contextLost);
  controls.addEventListener('change',changeHandler);resize();render();
  return {
    build, setView, applyDesigns, markSelected,
    setFurniture(value){furnitureVisible=value;dirty=true;},
    setRoof(value){roof=value;dirty=true;},
    setLighting(value){level=value;lighting()},
    style(mode,dark){
      night=dark
      renderer.setPixelRatio(mode==='lite'?.8:mode==='ultra'?Math.min(3,3840/Math.max(1,host.clientWidth)):Math.min(devicePixelRatio||1,1.65))
      const shadowSize=mode==='ultra'?2048:1024;if(sun.shadow.mapSize.x!==shadowSize){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.set(shadowSize,shadowSize)}
      renderer.shadowMap.enabled=mode!=='lite';lighting();resize()
    },
    cancelFilm(){stopFilm=true},
    async film(seconds=8,project=false){
      if(recording||!window.MediaRecorder||!renderer.domElement.captureStream)throw Error('Recording unavailable')
      const stream=renderer.domElement.captureStream(24),rec=new MediaRecorder(stream),parts=[]
      const start=camera.position.clone(),savedTarget=controls.target.clone(),prior={currentRoom,house,view};stopFilm=false
      const done=new Promise((resolve,reject)=>{rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};rec.onerror=reject;rec.onstop=()=>resolve(new Blob(parts,{type:rec.mimeType}))})
      recording=true;controls.enabled=false
      try{
        rec.start()
        for(const id of project?allRooms.map(r=>r.id):[currentRoom]){
          if(dead||stopFilm)break
          if(project)setView(id,false,'interior')
          const center=controls.target.clone(),delta=camera.position.clone().sub(center),now=performance.now()
          await new Promise(resolve=>{function tick(){
            const t=Math.min(1,(performance.now()-now)/(Math.min(20,Math.max(4,seconds))*1000))
            if(dead||stopFilm||t===1){resolve();return}
            camera.position.copy(delta).applyAxisAngle(new THREE.Vector3(0,1,0),interior?.24*Math.sin(Math.PI*2*t):Math.PI*2*t).multiplyScalar(interior?1-.15*Math.sin(Math.PI*t):1).add(center)
            camera.lookAt(center);dirty=true;requestAnimationFrame(tick)
          }tick()})
        }
        if(rec.state!=='inactive')rec.stop()
        return await done
      }finally{stream.getTracks().forEach(t=>t.stop());if(!dead){setView(prior.currentRoom,prior.house,prior.view);camera.position.copy(start);controls.target.copy(savedTarget);controls.enabled=true;controls.update();dirty=true}recording=false}
    },
    zoom(factor){const v=camera.position.clone().sub(controls.target);const len=THREE.MathUtils.clamp(v.length()*factor,controls.minDistance,controls.maxDistance);camera.position.copy(controls.target).add(v.setLength(len));controls.update();dirty=true;},
    move(forward,right){
      const o=roomObjects.get(currentRoom);if(!o||!interior||house)return;
      const direction=controls.target.clone().sub(camera.position);direction.y=0;direction.normalize();
      const lateral=new THREE.Vector3(-direction.z,0,direction.x);
      const next=camera.position.clone().addScaledVector(direction,forward*.36).addScaledVector(lateral,right*.36);
      next.x=THREE.MathUtils.clamp(next.x,o.g.position.x-o.w/2+.25,o.g.position.x+o.w/2-.25);
      next.z=THREE.MathUtils.clamp(next.z,o.g.position.z-o.d/2+.25,o.g.position.z+o.d/2-.25);
      if(o.r.shape==='L'&&next.x>o.g.position.x+.1*o.w-.15&&next.z>o.g.position.z+.1*o.d-.15)return;const delta=next.clone().sub(camera.position);camera.position.copy(next);controls.target.add(delta);controls.update();dirty=true;
    },
    snapshot(){updateCutaway();const was=outline.visible;outline.visible=false;renderer.render(scene,camera);const result=renderer.domElement.toDataURL('image/png');outline.visible=was;dirty=true;return result;},
    dispose(){dead=true;++version;cancelAnimationFrame(frame);resizeObserver.disconnect();controls.dispose();dispose(root);outline.geometry.dispose();outline.material.dispose();envTarget.dispose();renderer.dispose();renderer.domElement.remove();images.clear();}
  };
}
