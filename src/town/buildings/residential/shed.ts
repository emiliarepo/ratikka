import {fitsWallSpan,layout,type Plane} from './layout.js'
import {frame,type Instance} from './place.js'
import type {Block} from './block.js'
import {localSurface,type Tile} from '../../ground/spatial.js'

const boards=0xe4e1d8,metal=0x4a4f51,pane=0x2b3840
const doors=[0x6d5a4a,0x4f5b52,0x7a4a40,0xd6d2c6,0x59646c]

const walls=(b:Block)=>layout({...b,kind:'apartment',mesh:false})

/** A roof edge for low buildings with a flat top. Blocks have their own. */
export function flatEdge(b:Block,tile:Tile,solids:Instance[],planes=walls(b).planes){
  const cx=tile.x+96,cz=tile.z+96
  for(const p of planes.values())for(const face of p.faces)for(let i=0;i<3;i++){
    const a=face[i],c=face[(i+1)%3],w=Math.hypot(c.x-a.x,c.z-a.z)
    if(w<.8||Math.min(a.y,c.y)<b.top-.04)continue
    frame(solids,cx+(a.x+c.x)/2,cz+(a.z+c.z)/2,(c.x-a.x)/w,(c.z-a.z)/w)(0,a.y+.02,0,w+.16,.24,.22,b.tint?.fascia??metal)
  }
}

/** Something to go in by, a window and trim for a shed, a garage or a kiosk. */
export function decorateShed(b:Block,tile:Tile,near:boolean,solids:Instance[],pitched:boolean){
  const {planes}=walls(b),cx=tile.x+96,cz=tile.z+96
  if(!pitched)flatEdge(b,tile,solids,planes)
  const sides=[...planes.values()].filter(p=>p.hi-p.lo>1.5)
  const seed=b.seed%251,long=Math.max(...sides.map(p=>p.hi-p.lo))
  // A garage opens on its short side, a row of stores on its long one.
  const row=long>11,rank=(p:Plane)=>row?p.lo-p.hi:p.hi-p.lo
  sides.sort((p,q)=>rank(p)-rank(q)||p.dx-q.dx)
  let entered=false,lit=0
  for(const p of sides){
    const width=p.hi-p.lo
    const opening=(u:number,w:number,low:number,high:number)=>{
      const wall=fitsWallSpan(b,p,cx,cz,u,w/2+.1,b.base+low,b.base+high+.1)
      if(!wall)return
      const {x,z,dx,dz}=wall
      // Flush with the wall, so only the soil matters.
      const grade=Math.max(...[-.5,0,.5].map(s=>localSurface(tile,x+dx*w*s-dz*.6,z+dz*w*s+dx*.6).y))
      return {box:frame(solids,x,z,dx,dz),grade:grade-b.base}
    }
    // On long service walls the strip above the doors is otherwise blank.
    // Keep the louvres below the eaves and clear of every opening.
    const head=b.top-b.base-.34
    if(near&&width>5&&head>2.78){
      const at=opening((p.lo+p.hi)/2,width-.32,head-.48,head)
      if(at&&at.grade<head-1){
        const trim=b.tint?.fascia??boards,y=b.base+head
        at.box(0,y-.21,.032,width-.2,.42,.071,pane)
        for(let i=0;i<4;i++)at.box(0,y-.045-i*.108,.09,width-.2,.05,.083,metal)
        const n=Math.ceil(width/2.5)
        for(let i=0;i<=n;i++)at.box((i/n-.5)*(width-.19),y-.21,.095,.073,.48,.103,trim)
        at.box(0,y+.045,.106,width-.04,.08,.23,trim)
      }
    }
    if(!entered){
      const garage=width>2.9&&sides.length>2&&(row||seed%3>0),w=garage?2.4:.95,h=garage?2.1:2
      const n=row?Math.min(6,Math.floor(width/3.2)):1
      for(let i=0;i<n;i++){
        const at=opening(p.lo+(i+.5)*width/n,w,.05,h)
        if(!at||at.grade>.35||at.grade<-.6)continue
        entered=true
        const foot=Math.max(0,at.grade)+.03,tone=doors[(seed+(row?0:i))%doors.length]
        at.box(0,b.base+(foot+h)/2,.03,w,h-foot,.08,tone)
        if(!near)continue
        at.box(0,b.base+h+.05,.05,w+.24,.1,.12,boards)
        for(const side of [-1,1])at.box(side*(w/2+.06),b.base+(foot+h)/2,.05,.12,h-foot,.12,boards)
        // Panel joints of a folding door, or a handle.
        if(garage)for(let k=1;k<4;k++)at.box(0,b.base+foot+(h-foot)*k/4,.075,w,.03,.02,metal)
        else at.box(w*.36,b.base+1,.09,.04,.16,.05,metal)
      }
      if(entered)continue
    }
    if(lit<2&&width>2.2&&(seed+lit)%4){
      const at=opening((p.lo+p.hi)/2,.9,1.15,1.85)
      if(!at||at.grade>.7)continue
      lit++
      at.box(0,b.base+1.5,.02,.84,.64,.06,pane)
      if(near)for(const [y,h] of [[1.85,.09],[1.15,.09]])at.box(0,b.base+y,.05,1.06,h,.11,boards)
      if(near)for(const u of [-.48,0,.48])at.box(u,b.base+1.5,.05,u?.09:.05,.7,.11,boards)
    }
  }
}
