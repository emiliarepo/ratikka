import {BufferGeometry,CanvasTexture,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,SRGBColorSpace,type Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'

export type HallFloor=[start:number,end:number,low:number,high:number,left:number,right:number]
type Projection=(p:Point)=>Point

/** Existing smooth stone, warm bronze arches and the visible closed railside
 * gates, based on the north-facing and entrance-facing station photographs.
 * Fit the surfaces without moving a single walking or shell-cut constraint. */
export function finishRailwayHall(group:Group,world:Projection,floors:readonly HallFloor[],
  rise:number,far:number,half:number,right:number,quality:'light'|'high'){
  const stop:(()=>void)[]=[],g=new Batch(world)
  const stone=0xb9ab8b,bronze=0x685849,trim=0x9a866b,socket=0x53594b
  const arches=[
    {span:8.38,y:rise,width:3.85,east:true},
    {span:2.8,y:rise,width:1.16,east:false},
    {span:0,y:rise,width:4.28,east:null},
  ] as const
  for(const {span,y,width:r,east} of arches){
    const loc=(x:number,h:number,t=0):Point=>east===null?[far-.029-t,y+h,x]:
      [16.72+span*.16+x,y+h,east?right-.035-t:-half+.035+t]
    const num=quality==='high'?30:20,h=1.83+r*.49
    g.quad(loc(-r,.04,.018),loc(r,.04,.018),loc(r,h,.018),loc(-r,h,.018),0x42423a,[.77,.79,1,.98])
    for(let i=0;i<num;i++){
      const a=Math.PI*i/num,b=Math.PI*(i+1)/num
      const p=(theta:number,extra=0)=>loc((r+extra)*Math.cos(theta),h+(r*.71+extra)*Math.sin(theta),.03)
      g.quad(loc(r*Math.cos(a),h,.015),loc(r*Math.cos(b),h,.015),p(b),p(a),i%3?0x6b7470:0x7e7d71)
      g.quad(p(a),p(b),p(b,.15),p(a,.15),i%3?trim:stone,[.75,.74,1,1])
    }
    const mullion=r>2?.56:.36
    for(let x=-r+.11;x<r;x+=mullion){
      const arch=h+(r*.71)*Math.sqrt(1-(x/r)**2)
      g.quad(loc(x,.08,.049),loc(x+.049,.08,.049),loc(x+.049,arch-.04,.049),loc(x,arch-.04,.049),bronze)
      if(x+mullion+.1<r)g.quad(loc(x+.055,.39,.035),loc(x+mullion-.041,.39,.035),
        loc(x+mullion-.041,2.23,.035),loc(x+.055,2.23,.035),0x4c5550,[.70,.73,1,.90])
    }
    for(const level of [1.04,2.24,h])g.quad(loc(-r,level,.058),loc(r,level,.058),
      loc(r,level+.067,.058),loc(-r,level+.067,.058),bronze)
    for(const x of [-r-.12,r+.08])g.quad(loc(x,.035,.08),loc(x+.105,.035,.08),
      loc(x+.105,h+.02,.08),loc(x,h+.02,.08),trim)
  }
  for(const side of [-1,1]){
    const d=side>0?right-.057:-half+.057
    // Fixed edge trim, not obstacles placed in the walking bay.
    for(const s of [10.9,23.1,26.88])g.box(s,rise,d,.52,8.22,.094,stone)
    g.box(24.09,rise,d,.135,.69,.19,socket)
  }
  stop.push(g.finish(group))
  if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas'),res=quality==='high'?1024:512
    canvas.width=canvas.height=res
    const c=canvas.getContext('2d')
    if(c){
      // A single common texture uses world-metre coordinates. Subtle
      // seams, not conspicuous checkerboard squares over the stone.
      c.fillStyle='#717672';c.fillRect(0,0,res,res)
      for(let a=0;a<64;a++)for(let b=0;b<52;b++){
        const rx=res/64,rz=res/52,d=134+Math.round(3.3*Math.sin(a*51+b*29))+
          Math.round(2*Math.cos(a*14-b*71))
        c.fillStyle=`rgb(${d-1},${d+3},${d})`
        c.fillRect(a*rx,b*rz,rx-.38,rz-.40)
      }
      // Diffuse sun entering from the real Kaivokatu fanlight. Avoid
      // an animated projection or baked bright lines through walls.
      const lens=c.createRadialGradient(res*.17,res*.54,0,res*.17,res*.54,res*.45)
      lens.addColorStop(0,'rgba(248,230,187,.21)');lens.addColorStop(1,'rgba(248,230,187,0)')
      c.fillStyle=lens;c.fillRect(0,0,res,res)
      const texture=new CanvasTexture(canvas);texture.colorSpace=SRGBColorSpace
      texture.anisotropy=quality==='high'?8:2
      const geo=new BufferGeometry(),coords:number[]=[],uv:number[]=[],indices:number[]=[]
      floors.forEach(([start,end,low,high,left,right],i)=>{
        const q:Point[]=[[start,low,left],[end,high,left],[end,high,right],[start,low,right]]
        for(const [s,y,d] of q){coords.push(...world([s,y+.0015,d]));uv.push(s/far,(d+half)/(2*half))}
        indices.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3)
      })
      geo.setAttribute('position',new Float32BufferAttribute(coords,3))
      geo.setAttribute('uv',new Float32BufferAttribute(uv,2));geo.setIndex(indices)
      const m=new MeshBasicMaterial({map:texture,side:DoubleSide,fog:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
      const mesh=new Mesh(geo,m);mesh.name='J · original stone floor visual finish';group.add(mesh)
      stop.push(()=>{mesh.removeFromParent();geo.dispose();m.dispose();texture.dispose()})

      const sign=document.createElement('canvas');sign.width=512;sign.height=64
      const q=sign.getContext('2d')
      if(q){
        q.fillStyle='#182f43';q.fillRect(0,0,512,64);q.font='600 25px sans-serif'
        q.textAlign='center';q.fillStyle='#ede9db';q.fillText('JUNAT  /  TÅG',256,42)
        const map=new CanvasTexture(sign);map.colorSpace=SRGBColorSpace
        const labels=new Batch(world,map),a=far-.113
        labels.quad([a,rise+2.41,-1.77],[a,rise+2.41,1.77],[a,rise+2.85,1.77],[a,rise+2.85,-1.77],0xffffff)
        const done=labels.finish(group);stop.push(()=>{done();map.dispose()})
      }
    }
  }
  return ()=>stop.forEach(done=>done())
}
