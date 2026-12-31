import {random} from '../../../core/random.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {SoukkaPlan} from './plan.js'

// Street sides of the packed halls, read from daylight photographs.
// ALA's MG_0025 shows C's window and louvres. The plaza view and Länsimetro 52515637247 show A.
const aubergine=[0x66505a,0x6b555e,0x634d57,0x6e5861,0x68525c]
const seam=0x3b2e34,dark=0x201d1f,soffit=0x3f3130,vent=0xd9a326

/** The north cheek of A's portal, by distance from the glass and offset along it. */
export const cheek:readonly (readonly [number,number])[]=[[0,3.4],[3.6,4.3],[3.6,5.4],[0,5.4]]
export const portalDepth=3.6

export function soukkaStreet(lamps:Batch,{doors,long,A,C}:SoukkaPlan){
  const a=doors[0].at,walls=Batch.streetWall(p=>p)
  const quad=(p:Point,q:Point,r:Point,s:Point,color:number)=>walls.quad(p,q,r,s,color)
  // Sheets about 1.45 m wide and 2.6 m high, as on the packed walls beside them.
  function sheets(p:(t:number,h:number)=>Point,length:number,low:number,high:number){
    const n=Math.max(1,Math.round(length/1.45))
    for(let i=0;i<n;i++){
      const s=i/n,t=(i+1)/n
      quad(p(s,low),p(t,low),p(t,high),p(s,high),aubergine[(i*2)%aubergine.length])
      quad(p(s,low),p(s+.012/length,low),p(s+.012/length,high),p(s,high),seam)
    }
  }

  // A: the soffit folds up from the glass to the roof edge, which drops at the south end.
  const glassTop=4.11,roof=5.09,south=-7.9,fold=-4.9,north=5.4
  const edge=(v:number)=>v>fold?roof:3.75+(roof-3.75)*(v-south)/(fold-south)
  const lip=.3,columns=9
  for(let i=0;i<columns;i++){
    const l=south+(4.4-south)*i/columns,r=south+(4.4-south)*(i+1)/columns
    const inner=(v:number)=>a(.13,v,Math.min(glassTop,edge(v)-lip)),outer=(v:number)=>a(portalDepth,v,edge(v)-lip)
    quad(inner(l),inner(r),outer(r),outer(l),i%3?soffit:0x4a3a38)
  }
  for(const [l,r] of [[south,fold],[fold,north]] as const){
    const at=(d:number,v:number)=>a(d,v,Math.max(edge(v),0))
    quad(at(0,l),at(0,r),at(portalDepth,r),at(portalDepth,l),0x4a4043)
    const n=Math.round((r-l)/1.45)
    for(let i=0;i<n;i++){
      const v=l+(r-l)*i/n,w=l+(r-l)*(i+1)/n
      quad(a(portalDepth,v,edge(v)-lip),a(portalDepth,w,edge(w)-lip),a(portalDepth,w,edge(w)),a(portalDepth,v,edge(v)),aubergine[i%5])
    }
  }
  quad(a(0,south,3.45),a(portalDepth,south,3.45),a(portalDepth,south,3.75),a(0,south,3.75),aubergine[2])
  for(const d of [1.2,2.6])for(const v of [-6,-4,-2,0,2]){
    const h=glassTop+(edge(v)-lip-glassTop)*d/portalDepth
    const [x,y,z]=a(d,v,h-.03)
    lamps.box(x,y,z,.12,.03,.12,0xfff1d4)
  }
  for(let i=0;i<3;i++){
    const [d,v]=cheek[i],[e,w]=cheek[i+1]
    sheets((t,h)=>a(d+(e-d)*t,v+(w-v)*t,h),Math.hypot(e-d,w-v),-.9,roof)
  }

  // A's stair side carries one tall dark window. Three yellow vents rise behind its parapet.
  const from:Point=[-15295.97,0,3112.46],to:Point=[-15279.6,0,3117.95]
  const length=Math.hypot(to[0]-from[0],to[2]-from[2]),ux=(to[0]-from[0])/length,uz=(to[2]-from[2])/length
  const side=(s:number,y:number,out=.05):Point=>[from[0]+ux*s+uz*out,y,from[2]+uz*s-ux*out]
  quad(side(6.4,29.35),side(10.9,29.35),side(10.9,33.4),side(6.4,33.4),0x2a363b)
  for(let i=0;i<=4;i++){
    const s=6.4+4.5*i/4
    quad(side(s-.04,29.35,.08),side(s+.04,29.35,.08),side(s+.04,33.4,.08),side(s-.04,33.4,.08),dark)
  }
  for(const y of [29.35,31.7,33.32])quad(side(6.4,y,.08),side(10.9,y,.08),side(10.9,y+.08,.08),side(6.4,y+.08,.08),dark)
  for(const [s,back,radius] of [[4.6,-3.4,1.15],[7.4,-3.6,1.15],[9.8,-3.2,.65]] as const){
    const [x,,z]=side(s,0,back),low=A+roof-.1,high=low+1.75,n=16
    const rim=(i:number,y:number):Point=>[x+radius*Math.cos(i*2*Math.PI/n),y,z+radius*Math.sin(i*2*Math.PI/n)]
    for(let i=0;i<n;i++){
      const shade=.72+.28*Math.max(0,Math.sin(i*2*Math.PI/n+.6))
      walls.quad(rim(i,low),rim(i+1,low),rim(i+1,high),rim(i,high),vent,[shade,shade,shade,shade])
      quad(rim(i,high),rim(i+1,high),[x,high,z],[x,high,z],0xb98a22)
    }
  }

  // C's south end faces the street over the incline. u falls towards the pavement.
  const [u0,v0]=long.local(-15430.36,3032.86),[u1,v1]=long.local(-15410.47,3024.63)
  const face=(v:number,h:number,out=.05)=>long.world(u0+(u1-u0)*(v-v0)/(v1-v0)-out,C+h,v)
  const window={left:-4.8,right:4.1,sill:-.35,high:4.45,low:2.9}
  const head=(v:number)=>window.high+(window.low-window.high)*(v-window.left)/(window.right-window.left)
  const glow=typeof document==='undefined'?undefined:batchArtwork(512,256,c=>{
    const g=c.createLinearGradient(0,0,0,256)
    for(const [at,tone] of [[0,'#c98f34'],[.3,'#7a5122'],[.45,'#2b2320'],[1,'#1b1f22']] as const)g.addColorStop(at,tone)
    c.fillStyle=g
    c.fillRect(0,0,512,256)
    const noise=random(711)
    for(let i=0;i<46;i++){
      const x=20+470*noise(),y=24+95*noise()
      c.strokeStyle='rgba(20,14,10,.5)'
      c.beginPath();c.moveTo(x,0);c.lineTo(x,y);c.stroke()
      c.fillStyle='#ffe6a8'
      c.beginPath();c.arc(x,y,2.4+2*noise(),0,Math.PI*2);c.fill()
    }
  })
  const lit=new Batch(p=>p,glow)
  const bays=6,at=(i:number)=>window.left+(window.right-window.left)*i/bays
  for(let i=0;i<bays;i++){
    const l=at(i),r=at(i+1)
    lit.quad(face(l,window.sill),face(r,window.sill),face(r,head(r)),face(l,head(l)),0xffffff,[1,1,1,1],(i+1)/bays,1,0,i/bays)
  }
  const bar=(l:number,r:number,low:[number,number],high:[number,number],color=dark)=>
    quad(face(l,low[0],.09),face(r,low[1],.09),face(r,high[1],.09),face(l,high[0],.09),color)
  for(let i=0;i<=bays;i++){
    const v=at(i)
    bar(v-.04,v+.04,[window.sill,window.sill],[head(v),head(v)])
  }
  for(const h of [window.sill,1.95])bar(window.left,window.right,[h,h],[h+.08,h+.08])
  bar(window.left,window.right,[window.high-.1,window.low-.1],[window.high,window.low])
  // Louvred plant bay beside the window, then a bronze plinth along the whole end.
  const plant={left:5,right:14.2,low:2.6,high:5.6}
  bar(plant.left,plant.right,[plant.low,plant.low],[plant.high,plant.high],0x2a2224)
  for(let i=0;i<9;i++){
    const l=plant.left+(plant.right-plant.left)*i/9,w=(plant.right-plant.left)/9
    quad(face(l+.03,plant.low+.06,.11),face(l+w-.03,plant.low+.06,.11),face(l+w-.03,plant.high-.06,.11),face(l+.03,plant.high-.06,.11),i%3?0x33292b:0x3a2f31)
  }
  bar(v0,window.left,[-1.6,-1.6],[-.4,-.4],0x54483f)
  bar(window.left,v1,[-1.6,-1.6],[-.4,-.4],0x54483f)
  return {*finishing(group:Parameters<Batch['finish']>[0]){
    const release=[yield* walls.finishing(group),yield* lit.finishing(group)]
    return ()=>{for(const free of release)free();glow?.dispose()}
  }}
}
