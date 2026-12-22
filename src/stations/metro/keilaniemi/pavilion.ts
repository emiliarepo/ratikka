import {CanvasTexture,SRGBColorSpace,DoubleSide,Float32BufferAttribute,BufferGeometry,Mesh,MeshPhysicalMaterial,ShapeUtils,Vector2,
  type Group,type Texture} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {keilaGSlabSections as sideStairSlabSections} from './g-approach.js'
import {reflectGrille} from './lighting.js'
import {lobbyStone} from './gleam.js'
import {glassFront,keilaFascia} from './glass-front.js'
import {streetLifts,type GlazedVestibule} from './vestibule.js'
import {keilaStone} from './platform.js'
import {direction,right,type keilaShells} from './geometry.js'

type Shell=NonNullable<(typeof keilaShells)[string]>
const graphite=0x484b51,stone=0x535f64,edge=0x626368,bronze=0x273238

function sideMat(frame:Batch,label:'F'|'G',w:number){
  const across=[-w*1.175,-w,0,.36,.72,w,w*1.175]
  // Pavement millimetres relative to the signed sill at 0, 0.8 and 1.21 m outside.
  const [sill,ribs,lip]=label==='F'?[
    [27,26,21,19,16,12,10],[19,18,8,5,2,-6,-11],[5,6,1,-5,-11,-22,-28],
  ]:[
    [-40,-38,-10,12,33,78,98],[-37,-34,-10,-1,27,78,106],[-38,-36,-10,-1,26,81,111],
  ]
  const edge=(a:Point,b:Point)=>{
    const down=([x,y,z]:Point):Point=>[x,y-.042,z]
    frame.quad(a,b,down(b),down(a),graphite)
  }
  let back=across.map((d):Point=>[d,-.003,-.43])
  function rim(){
    for(let i=1;i<back.length;i++)edge(back[i-1],back[i])
  }
  function strip(s:number,row:number[],part:'base'|'bevel'|'rib'='base'){
    const front=across.map((d,i):Point=>[d,.008+.001*row[i]+(part!=='base'&&Math.abs(d)<=w?.004:0),s])
    for(let i=1;i<front.length;i++){
      const rib=part==='rib'&&i>1&&i<front.length-1
      frame.quad(back[i-1],back[i],front[i],front[i-1],rib?0x353537:stone)
    }
    for(const i of [0,front.length-1])edge(back[i],front[i])
    back=front
  }
  rim()
  strip(0,sill)
  for(let i=0;i<7;i++){
    for(const [delta,part] of [[-.028,'base'],[-.023,'bevel'],[.023,'rib'],[.028,'base']] as const){
      const s=.08+i*.108+delta
      strip(s,sill.map((y,j)=>y+(ribs[j]-y)*s/.8),part)
    }
  }
  strip(.8,ribs)
  strip(1.21,lip)
  rim()
}

export function keilaPavilion(site:Group,shell:Shell,atlas:Texture|undefined,high:boolean,openRealSide=false,fPhotoFinish=false,
    opening?:{local(p:readonly[number,number]):readonly[number,number];at(s:number,d:number):readonly[number,number]},
    lobby?:GlazedVestibule&{grille:Texture;directory:Texture;ceiling:number}){
  const main=shell.label==='A'||shell.label==='B'
  const fCabinet=openRealSide&&fPhotoFinish&&shell.label==='F'
  const surround=fCabinet?0x272e32:graphite, frameEdge=fCabinet?0x343d3e:edge,
    doorTrim=fCabinet?0x313839:bronze
  const {x,y,z}=site.position
  const forward=direction(shell.outward),cross=right(shell.outward)
  const frame=(u:number,h:number,v:number):Point=>[u*cross[0]+v*forward[0],h,u*cross[1]+v*forward[1]]
  const view=(p:Point)=>({u:p[0]*cross[0]+p[2]*cross[1],v:p[0]*forward[0]+p[2]*forward[1]})
  const body=new Batch(p=>p),faces=new Batch(p=>p,atlas)
  const doorFrame=new Batch(([u,h,v])=>frame(u,h,v))
  const glass:number[]=[]
  const paving=keilaStone(!!lobby),tiles=new Batch(p=>p,paving,undefined,p=>{
    if(lobby&&opening){
      const [s,d]=opening.local([x+p[0],z+p[2]])
      return [s/4.8,d/4.8]
    }
    const {u,v}=view(p)
    return [u/4.8,v/4.8]
  })
  const outline=lobby?.rim??shell.ring
  const mesh=lobby?new Batch(p=>p,lobby.grille,undefined,([a,,b])=>{
    const [s,d]=opening!.local([x+a,z+b])
    return [s/4.8,d/4.8]
  }):undefined
  const ring=outline.map(([a,b])=>[a-x,b-z] as const)
  const c=[ring.reduce((v,p)=>v+p[0],0)/ring.length,ring.reduce((v,p)=>v+p[1],0)/ring.length]
  const flat= (a:number,h:number,b:number):Point=>[a,h,b]
  const sill=main?.08:.04, glassTop=main?4.98:2.68
  const lower=Math.min(-.20,shell.foundation-y)
  const height=(a:number,b:number,i:number)=>{
    const u=((a-c[0])*.381-(b-c[1])*.925)/(main?21:8)
    return main?shell.roof+.55*u+.42*Math.cos(i*1.44):shell.roof+.14*u
  }
  const cover=(a:number,b:number,pad:number):[number,number]=>{
    const d=Math.hypot(a-c[0],b-c[1])
    return [a+(a-c[0])/d*pad,b+(b-c[1])/d*pad]
  }
  const roof=ring.map(([a,b],i)=>{
    const [u,v]=cover(a,b,lobby?i===0||i===1?.36:i===lobby.mouth?2.36:1.55:main?.62:.18)
    return flat(u,height(a,b,i),v)
  })

  for(let i=0;i<ring.length;i++){
    const [ax,az]=ring[i],[bx,bz]=ring[(i+1)%ring.length]
    const len=Math.hypot(ax-bx,az-bz), n=Math.max(2,Math.ceil(len/(main?2.16:1.04)))
    const stripe=i%2?frameEdge:surround
    let [rx,ry,rz]=roof[i], [sx,sy,sz]=roof[(i+1)%ring.length]
    for(let k=0;k<n;k++){
      const t=k/n,f=(k+1)/n
      const A=flat(ax+(bx-ax)*t,sill,az+(bz-az)*t),B=flat(ax+(bx-ax)*f,sill,az+(bz-az)*f)
      const mid=view(flat((A[0]+B[0])/2,0,(A[2]+B[2])/2))
      const aw=view(A),bw=view(B)
      const near=Math.min(Math.abs(aw.u),Math.abs(bw.u),Math.abs(mid.u))
      const mouth=lobby?i===lobby.mouth:near<shell.width+.18&&mid.v>-1.6&&mid.v<2.6
      const u=flat(rx+(sx-rx)*t,ry+(sy-ry)*t,rz+(sz-rz)*t)
      const v=flat(rx+(sx-rx)*f,ry+(sy-ry)*f,rz+(sz-rz)*f)
      const soffit=(a:Point)=>lobby?glassTop:main?glassTop-Math.min(1.59,Math.abs(view(a).u)*.064):glassTop
      const a=flat(A[0],soffit(A),A[2]),b=flat(B[0],soffit(B),B[2])
      const so=main?(.88+.22*Math.sin(i+k*.37)):.90
      if(!mouth){
        const overHall=lobby&&opening&&opening.local([x+(A[0]+B[0])/2,z+(A[2]+B[2])/2])[0]>22
        const base=overHall?Math.max(lower,lobby.ceiling+.06-y):lower
        body.quad(flat(A[0],base,A[2]),flat(B[0],base,B[2]),B,A,stone,[.62,.65,1,1])
        const glazed=lobby?i>1&&i<ring.length-1:mid.v>-.42*Math.hypot(mid.u,mid.v)||(!main&&i%2===0)
        if(glazed){
          glass.push(...A,...B,...b,...A,...b,...a)
          bar(A,a,.054,stripe)
          bar(a,b,.055,frameEdge)
          bar(A,B,.046,stripe)
          if(main&&Math.abs(mid.u)>(lobby?9:6)&&k%5<2)bar(k%2===0?A:B,k%2===0?b:a,.105,0x293033)
          if(lobby&&k>0&&k%3===0){
            const x=A[0]-.21*forward[0],z=A[2]-.21*forward[1]
            body.box(x,0,z,.371,glassTop,.376,0xc0b29f)
            body.box(x,0,z,.389,.132,.394,0x78736d)
          }
          if(main)bar(flat(A[0],2.83,A[2]),flat(B[0],2.83,B[2]),.072,0x353639)
          if(high)bar(flat(A[0],1.22,A[2]),flat(B[0],1.22,B[2]),.019,0x718089)
        }else{
          body.quad(A,B,b,a,0x444c4e,[.61,.71,.83,.88])
          if(high)for(let h=.22;h<Math.min(a[1],b[1])-.12;h+=.205)
            bar(flat(A[0],h,A[2]),flat(B[0],h,B[2]),.043,0x505d63)
        }
      }
      const a1=a,b1=b
      if(mesh){
        const e=flat(u[0],glassTop,u[2]),f=flat(v[0],glassTop,v[2])
        mesh.quad(a1,b1,f,e,0xfffcf6,[1.38,1.38,.92,.89])
        body.quad(e,f,v,u,0x383739,[1.4*so,1.2*so,.66*so,.91*so])
        bar(e,u,.019,0x1d1b1a)
        bar(e,f,.052,0x1d1b1d)
        if(high)bar(flat(e[0],(glassTop+u[1])/2,e[2]),flat(f[0],(glassTop+v[1])/2,f[2]),.016,0x242324)
      }else body.quad(a1,b1,v,u,surround,[1.19*so,1.1*so,.79*so,1.04*so])
      if(main){
        if(!lobby)bar(a1,u,.025,0x313236)
        bar(u,v,.047,0x24262a)
        if(high)bar(a1,b1,.049,0xb3ada0)
      }
    }
  }

  function bar(a:Point,b:Point,w:number,color:number){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    const h=Math.hypot(dx,dz)
    if(h<.001){
      body.box(a[0],Math.min(a[1],b[1]),a[2],w,Math.abs(dy),w,color)
      return
    }
    const p=(u:Point,s:number):Point=>[u[0]+dz/h*w*s,u[1]+s*w*.43,u[2]-dx/h*w*s]
    body.quad(p(a,-.5),p(b,-.5),p(b,.5),p(a,.5),color)
    body.quad(a,b,[b[0],b[1]+w,b[2]],[a[0],a[1]+w,a[2]],color,[.72,.72,1.13,1.13])
  }

  const contour=ring.map(([a,b])=>new Vector2(a,b))
  for(const [j,k,l] of ShapeUtils.triangulateShape(contour,[])){
    const a=roof[j],b=roof[k],c=roof[l]
    if(mesh){
      const [l0,l1,l2]=[j,k,l].map(i=>flat(ring[i][0],glassTop,ring[i][1]))
      mesh.quad(l0,l1,l2,l2,0xfffcfa,[1.18,.88,1.22,1.22])
    }
    body.quad(a,b,c,c,fCabinet?0x394146:main?0x66696b:0x586165,[.96,1.02,1.08,1.08])
  }
  const slab=opening?sideStairSlabSections(outline.map(p=>{
    const [s,d]=opening.local(p)
    return [d-(main?20:0),-s]
  }),main?2.7:1.42,main?-22:-2.4,main?[streetLifts.start-20,streetLifts.end-20]:[2.65-.96,2.65+.96]).map(poly=>poly.map(([u,v]):Point=>{
    const [a,b]=opening.at(-v,u+(main?20:0))
    return [a-x,lobby?-.003:-.032,b-z]
  })):openRealSide?sideStairSlabSections(ring.map(([a,b])=>{
    const q=view([a,0,b]);return [q.u,q.v]
  })).map(poly=>poly.map(([u,v])=>frame(u,-.032,v))):[ring.map(([a,b]):Point=>[a,-.032,b])]
  for(const section of slab){
    const outline=section.map(p=>new Vector2(p[0],p[2]))
    for(const [a,b,c] of ShapeUtils.triangulateShape(outline,[]))
      tiles.quad(section[a],section[b],section[c],section[c],lobby?0x6a6867:0x8a8580,[.91,1.08,1.04,1.04])
  }
  if(main){
    const v=shell.label==='A'?[-.3,1.6]:[3.1,-3.3]
    body.box(c[0]+v[0],shell.roof-.28,c[1]+v[1],6.9,1.34,4.2,0x424b4d)
    for(let i=-3;i<=3;i++)body.box(c[0]+v[0]+i*.82,shell.roof+.12,c[1]+v[1]-2.12,
      .72,.069,.075,0x576364)
  }

  const makeFront=()=>{
    const w=shell.width, h=main?2.73:2.51
    const panel=document.createElement('canvas')
    panel.width=768;panel.height=opening?Math.round(.323*768/(2*w-.084)):112
    const g=panel.getContext('2d')!
    if(opening)keilaFascia(g,shell.label,panel.width,panel.height)
    else{
      g.fillStyle='#d9231a';g.fillRect(0,0,768,112)
      g.fillStyle='#1b4964';g.fillRect(662,0,106,112)
      g.fillStyle='#fff7e6';g.font='62px Arial';g.fillText('Keilaniemi',16,79,330)
      g.font='56px Arial';g.fillText('Kägeludden',331,79,321)
      g.font='bold 76px Arial';g.fillText(shell.label,690,82)
    }
    const name=new CanvasTexture(panel);name.colorSpace=SRGBColorSpace;name.anisotropy=4
    const banner=new Batch(([u,height,v])=>frame(u,height,v),name)
    banner.quad([w-.042,h+.014,.16],[-w+.042,h+.014,.16],
      [-w+.042,h+.337,.16],[w-.042,h+.337,.16],0xffffff)
    if(main&&!opening){
      doorFrame.box(0,.01,-5.65,4.65,.032,11.4,0xa0aaa6)
      for(const k of [-1,1]){
        doorFrame.box(k*2.35,.03,-5.2,.095,3.54,10.4,0x657879)
        doorFrame.box(k*2.30,1.20,-5.36,.1,.049,10.8,0x9ca9a6)
        for(let d=-1.42;d>-11;d-=1.4)doorFrame.box(k*2.29,.033,d,.08,3.25,.049,0x849396)
      }
      doorFrame.box(0,3.54,-5.24,4.78,.09,10.65,0x798488)
      for(let d=-.82;d>-9;d-=1.8)doorFrame.box(0,3.523,d,.72,.03,.075,0xf5ebd2)
    }else if(!main){
      doorFrame.box(0,2.38,-2.36,1.95,.035,.075,0xfffcde)
    }
    if(opening){
      const transom=3.06
      const panes=(u:number,v:number,lo:number,hi:number)=>{
        const a=frame(u,lo,.019),b=frame(v,lo,.019),c=frame(v,hi,.019),d=frame(u,hi,.019)
        glass.push(...a,...b,...c,...a,...c,...d)
      }
      panes(-w,w,h+.38,transom)
      doorFrame.box(0,transom,0,2*w+.2,.08,.15,bronze)
      for(const i of [-1,0,1])doorFrame.box(w*i,h+.38,0,.064,transom-h-.38,.096,bronze)
      for(const k of [-1,1]){
        doorFrame.box(k*(w+.162),-.06,-.025,.288,3.192,.38,0x303132)
        doorFrame.box(k*(w+.032),-.06,.172,.037,3.22,.056,0x1d1b19)
        doorFrame.box(k*(w+.227),.03,.168,.026,3.05,.059,0x535456)
        const inset=.18
        panes(k*w,k*(w-inset),0,h-.06)
        doorFrame.box(k*(w-inset),.02,.079,.053,h-.078,.07,0xcac8bd)
        doorFrame.box(k*(w-inset*.5),.03,.079,inset,.118,.049,0x8f8c87)
        doorFrame.box(k*(w-inset*.5),1.02,.079,inset,.049,.048,0xe1e0cf)
        doorFrame.box(k*(w-inset+.084),.84,.132,.025,.51,.035,0xebe4d9)
        doorFrame.box(k*w,.015,.17,.055,h-.02,.055,0xcac6b9)
      }
      doorFrame.box(0,h-.067,.077,w*2,.031,.148,0xfff8de)
      doorFrame.box(0,h+.387,.06,w*2+.33,.042,.355,0x232527)
    }
    if(opening&&(shell.label==='F'||shell.label==='G'))sideMat(doorFrame,shell.label,w)
    else doorFrame.box(0,-.045,.39,w*2.35,.042,1.64,stone)
    doorFrame.box(0,h,0,w*2+.38,.38,.27,surround)
    doorFrame.box(0,h-.039,.18,w*2+.26,.039,.127,fCabinet?0x9ba39d:0xe4e4d8)
    for(const k of [-1,1]){
      doorFrame.box(k*(w+.037),0,0,.074,h,.14,frameEdge)
      doorFrame.box(k*(w+.19),0,-.26,.12,h,.29,doorTrim)
      doorFrame.box(k*(w+.26),.64,.01,.16,.34,.25,0x1f292f)
    }
    if(main){
      doorFrame.box(w+1.23,.04,.48,.12,3.54,.12,graphite)
      const u=w+1.23,v=.579
      faces.quad(frame(u+.42,2.38,v),frame(u-.42,2.38,v),frame(u-.42,3.43,v),frame(u+.42,3.43,v),0xffffff)
    }else if(!openRealSide){
      const base=2.69
      faces.quad(frame(.39,base,.184),frame(-.39,base,.184),frame(-.39,base+.97,.184),frame(.39,base+.97,.184),0xffffff)
    }
    const drop=banner.finish(site)
    return ()=>{name.dispose();drop()}
  }
  const front=lobby?glassFront(site,doorFrame,frame,glass,shell.label,lobby,atlas):makeFront()
  const paneGeo=new BufferGeometry()
  paneGeo.setAttribute('position',new Float32BufferAttribute(glass,3));paneGeo.computeVertexNormals()
  const paneMat=new MeshPhysicalMaterial({color:fCabinet?0x57727a:0x8db0af,metalness:.18,roughness:.22,clearcoat:1,transparent:true,
    opacity:fCabinet?.52:lobby?.22:main?.38:.46,side:DoubleSide,depthWrite:false,envMapIntensity:1.38})
  const glazing=new Mesh(paneGeo,paneMat);glazing.name='Keilaniemi triangular street glass';glazing.renderOrder=1
  site.add(glazing)
  const releases=[body.finish(site),doorFrame.finish(site),faces.finish(site),front,tiles.finish(site)]
  if(lobby&&opening){
    const [s,d]=opening.local([x,z]),[u,v]=opening.local([x+cross[0],z+cross[1]])
    reflectGrille(site,cross,lobbyStone({grille:lobby.grille,axis:cross,sign:1,origin:[0,0]},[u-s,v-d,shell.label==='A'?1:-1]))
  }
  if(mesh)releases.push(mesh.finish(site))
  return ()=>{paving.dispose();paneGeo.dispose();paneMat.dispose();releases.forEach(done=>done())}
}
