import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'
import {Mesh,MeshBasicMaterial} from 'three'
import {floorView} from './harbour-ceramic.js'

const navy=0x101324,pale=0xfff8ea,bronze=0xad9973
const pitchX=5.49,pitchZ=4.63,pendantHeight=4.14

function glaze(floor:MeshBasicMaterial,axis:number[],origin:number[],size:number[]){
  floor.onBeforeCompile=shader=>{
    shader.uniforms.deckAxis={value:axis}
    shader.uniforms.seat={value:origin}
    shader.uniforms.deckSize={value:size}
    shader.uniforms.lampGrid={value:[pitchX,pitchZ,pendantHeight]}
    shader.vertexShader=floorView(shader.vertexShader)
    shader.fragmentShader='uniform vec2 seat; uniform vec3 deckSize,lampGrid; varying vec3 eyeRay;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      float grain = texture2D(map,vMapUv).g;
      vec2 deck = vMapUv*2.4;
      vec2 ray = eyeRay.xz / max(.05,-eyeRay.y);
      vec2 hit = deck + ray*lampGrid.z + (grain-.91)*vec2(.55,.3);
      vec2 lamp = clamp(floor(hit/lampGrid.xy+.5),vec2(-1.),vec2(1.,1.));
      vec2 d = hit-lamp*lampGrid.xy;
      float blur = .18+.14*length(ray);
      float pool = 1.-smoothstep(.06,blur+.26,length(d));
      vec2 raft = abs(deck+ray*5.45);
      float centre = 1.-smoothstep(1.38,1.96,max(raft.x,raft.y));
      vec2 tray = deck+seat+ray*3.74;
      float margin = mix(deckSize.y,deckSize.z,tray.x/deckSize.x)-abs(tray.y);
      float lamps = abs(abs(margin-2.46)-1.81);
      float inRoom = smoothstep(0.,2.,min(tray.x,deckSize.x-tray.x));
      float strip = inRoom*(1.-smoothstep(.06,.41+blur*.66,lamps));
      vec2 board = abs(deck+ray*3.24+vec2(13.13,0.));
      float panel = 1.-smoothstep(.5,1.53,max(board.x,board.y*.27));
      float gloss = (.19+.21*(1.-abs(normalize(eyeRay).y)))*grain*grain;
      vec2 cove = deck+ray*2.08+vec2(8.44,0.);
      float side = abs(cove.y);
      float glass = (1.-smoothstep(.15,.83,abs(cove.x+.16*(side-5.8)*(side-5.8))))*
        smoothstep(2.6,4.,side)*(1.-smoothstep(7.5,8.7,side));
      vec3 direct = vec3(.87,.93,1.)*(strip*.41+pool*.62*step(.5,length(lamp)));
      outgoingLight += gloss*(direct+vec3(1.,.97,.91)*centre*.21+vec3(1.,.5,.4)*panel+glass*.49);
      #include <opaque_fragment>
      `)
  }
}

export function* square({frame:{world,length,half},group,solid,block,maps,high}:PlatformInterior,x:number,z:number,bay:number){
  const floor=Batch.platformFloor(world,maps.floor,([a,,b])=>[(a-x)/2.4,(b-z)/2.4])
  const falloff=(d:number,s:number)=>Math.exp(-(d*d)/(s*s))
  const glow=([a,,b]:Point)=>{
    const dx=a-x,dz=b-z,d=Math.hypot(dx,dz),v=half(a)-Math.abs(b)
    const lamp=falloff(v-1.6,1.82)+.56*falloff(v-3.7,1.04)
    const piazza=falloff(dx,9.7)
    const glass=falloff(dx+8.8,2.4)*falloff(Math.abs(dz)-5,2.8)
    const glint=falloff(Math.abs(dz)-.95,.38)+.56*falloff(Math.abs(dz)-2.5,.4)
    const beam=falloff(dx-Math.round(dx/pitchX)*pitchX,2.1)*falloff(dz-Math.round(dz/pitchZ)*pitchZ,1.7)
    const light=.31+(.54+.055*Math.cos(a*2.1))*lamp+piazza*(.32+.21*beam)+
      .017*Math.cos(b+a)+glass*.34+glint*falloff(dx+6.6,4)*.25
    const lift=bay&&b>0?falloff(a-6,5.7)*falloff(b-7.45,3.8):0
    const shadow=1-.76*falloff(Math.max(0,d-1.23),.29)-.18*falloff(Math.max(0,d-1.23),.97)
    return (light+.48*lift)*shadow*(1-.67*falloff(v-4.8,.81)*(1-Math.max(piazza,lift)))
  }
  const cuts=[0,...Array.from({length:Math.floor(length/2)},(_,i)=>2*i+1).filter(u=>Math.abs(u-x)>4.4),
    ...Array.from({length:29},(_,i)=>x+(i-14)*.3),length].sort((a,b)=>a-b)
  const rim=[0,.58,.82,.893,1.36,2.4,3.8,4.42,4.83,5.7]
  for(let i=1;i<cuts.length;i++){
    yield
    const a=cuts[i-1],b=cuts[i],dx=Math.abs((a+b)/2-x)
    const row=(u:number)=>[...rim.map(v=>v-half(u)),...Array.from({length:21},(_,j)=>z+(j-10)*.3),
      ...(a<bay?[3.65,4.22,5.26,6.12,7.48]:[]),...rim.map(v=>half(u)-v).reverse()]
    const l=row(a),r=row(b)
    for(let j=1;j<l.length;j++){
      yield
      const p:Point=[a,0,l[j-1]],q:Point=[b,0,r[j-1]],t:Point=[b,0,r[j]],u:Point=[a,0,l[j]]
      const dz=Math.abs((l[j-1]+l[j])/2-z),k=Math.min(j,l.length-j)
      const band=Math.max(dx,dz)
      const tint=k===2?0x736c66:k===3?0xdaa540:band>1.8&&band<2.1?0x796f71:band<2.1?0xddd8d3:0xf6f2ec
      if(k===3)solid.quad(p,q,t,u,tint,[.87,1,1.21,1.12])
      else if(k>3&&dz<3&&dx>3.9){
        const hue=([a,,b]:Point)=>Math.abs(a-x)>10?tint:b<z?0xffefe0:0xe9eff0
        floor.quad(p,q,t,u,[hue(p),hue(q),hue(t),hue(u)],[p,q,t,u].map(glow))
      }else floor.quad(p,q,t,u,tint,[p,q,t,u].map(glow))
    }
  }
  for(const s of [-1,1]){
    yield
    const inlay=(dx:number,dz:number):Point=>[x+dx,.004,z+dz*s]
    solid.quad(inlay(-.16,1.8),inlay(.16,1.8),inlay(.16,2.1),inlay(-.16,2.1),0xebe4da)
    for(const d of [-1,1]){
      yield
      const tip=inlay(d*.16,1.8)
      solid.quad(tip,inlay(d*.16,2.1),inlay(d*.67,2.1),tip,0x35373c)
    }
  }
  const ring=(a:number,h:number,r:number):Point=>[x+Math.cos(a)*r,h,z+Math.sin(a)*r]
  for(const [y,r,rows,n,inner] of [[0,1.24,4,80,.815],[.418,.815,4,52,.207],[.836,.207,10,14,0]]){
    yield
    const h=y+rows*.1
    for(let i=0;i<n;i++){
      yield
      const l=i*2*Math.PI/n,t=(i+1)*2*Math.PI/n
      const light=.56+.16*Math.cos(l+1.72)+.31*Math.sin(l*2)**8
      const face=(b:number,top:number,u:number,v:number,tint:number)=>{
        const a=ring(l,b,u),p=ring(t,b,u),q=ring(t,top,v),d=ring(l,top,v)
        solid.quad(a,p,q,d,tint,[light*.8,light*.8,light,light])
      }
      face(y,h,r-.001,r-.001,0x423739)
      for(let j=0;j<rows;j++){
        const a=y+j*.1,b=a+.097,c=t-.004/r
        solid.quad(ring(l,a,r),ring(c,a,r),ring(c,b,r),ring(l,b,r),j===0||j===rows-1?navy:pale,
          [light*.88,light*.79,light,light*1.12])
      }
      face(h,h+.009,r,r+.012,bronze)
      face(h+.009,h+.018,r+.012,r+.009,pale)
      const top=h+.018
      solid.quad(ring(l,top,r+.009),ring(t,top,r+.009),ring(t,top,inner),ring(l,top,inner),0xbdb7aa,[.83,.83,.43,.43])
      if(i%Math.round(n/4)===0&&inner>0)solid.quad(ring(l,top+.001,r),ring(l+.004,top+.001,r),ring(l+.004,top+.001,inner),ring(l,top+.001,inner),0x726963)
    }
  }
  block(x,z,1.25)
  const box=solid.box.bind(solid)
  function pendant(a:number,b:number,y:number,top:number){
    const n=high?16:8
    const f=(j:number,h:number,r:number):Point=>[a+r*Math.sin(2*Math.PI*j/n),h,b+r*Math.cos(2*Math.PI*j/n)]
    for(let j=0;j<n;j++){
      const l=.34+.72*Math.sin(j*Math.PI*2/n)**6
      solid.quad(f(j,y,.126),f(j+1,y,.126),f(j+1,y+.31,.126),f(j,y+.31,.126),0x161b2b,[l,l,l+.43,l+.43])
      solid.quad(f(j,y,.126),f(j+1,y,.126),f(j+1,y,.108),f(j,y,.108),navy)
      solid.quad(f(j,y,.108),f(j+1,y,.108),[a,y,b],[a,y,b],0xfffaeb,[1.6,1.6,2,2])
    }
    for(const d of [-1,1])box(a+d*.085,y+.31,b,.012,top-y-.31,.012,0x333333)
    box(a,y+.301,b,.26,.013,.224,navy)
  }
  for(const i of [-1,1])for(const j of [-1,1]){
    yield
    const a=x+i*.857,b=z+j*.857
    box(a,5.48,b,1.696,.09,1.696,0x57595b)
    solid.quad([a-.82,5.474,b-.82],[a+.82,5.474,b-.82],[a+.82,5.474,b+.82],[a-.82,5.474,b+.82],0xd3cfc2,[.92,.74,.96,.78])
    box(a,5.57,b,.024,1.32,.024,navy)
    for(const side of [-1,1]){
      yield
      box(a+side*.277,5.459,b,.012,.014,1.65,0xf2eed9)
      box(a,5.459,b+side*.277,1.65,.014,.012,0xf2eed9)
    }
    box(a,5.68,b,.074,.089,2.31,navy)
    box(a,5.39,b,.162,.083,.162,navy)
    box(a,5.379,b,.093,.011,.093,0xffffff)
    pendant(x+i*.857,z+j*1.94,5.29,5.73)
  }
  box(x,5.39,z,.163,.083,.163,navy)
  box(x,5.379,z,.093,.011,.093,0xffffff)
  for(const i of [-1,0,1])for(const j of [-1,0,1]){
    yield
    if(i===0&&j===0)continue
    pendant(x+i*pitchX,z+j*pitchZ,pendantHeight,6.91)
  }
  const release=yield* floor.finishing(group),slab=group.children.at(-1)
  const [a,,b]=world([0,0,0]),[u,,v]=world([length,0,0])
  if(high&&slab instanceof Mesh&&slab.material instanceof MeshBasicMaterial)
    glaze(slab.material,[(u-a)/length,(v-b)/length],[x,z],[length,half(0),half(length)])
  return release
}
