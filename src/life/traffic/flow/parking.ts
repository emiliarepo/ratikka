import {SIZE,type Tile} from '../../../town/ground/spatial.js'
import type {Links} from './kernel.js'

// Rotate a lane segment into the bay's frame. Its closest pair with the
// rectangle is an endpoint, a corner, or a crossing of one of the four sides.
export function touchesBay(x:number,z:number,u:number,v:number,r:number){
  const h=2.43,w=.95,dx=u-x,dz=v-z,d=dx*dx+dz*dz
  const outside=(a:number,b:number)=>Math.max(0,Math.abs(a)-h)**2+Math.max(0,Math.abs(b)-w)**2
  if(outside(x,z)<=r*r||outside(u,v)<=r*r)return true
  if(!d)return false
  for(const a of [-h,h]){
    const t=(a-x)/dx
    if(t>=0&&t<=1&&Math.abs(z+t*dz)<=w)return true
    for(const b of [-w,w]){
      const f=((a-x)*dx+(b-z)*dz)/d
      if(f>0&&f<1&&(x+dx*f-a)**2+(z+dz*f-b)**2<=r*r)return true
    }
  }
  for(const b of [-w,w]){
    const t=(b-z)/dz
    if(t>=0&&t<=1&&Math.abs(x+t*dx)<=h)return true
  }
  return false
}

function hits(l:Links,k:number,r:number,[,x,y,z,yaw]:Tile['props'][number]){
  const c=Math.cos(yaw),s=Math.sin(yaw),start=l.first[k],end=start+l.count[k]
  for(let i=start;i<end;i++){
    const a=l.x[i]-x,b=l.z[i]-z,u=l.x[i+1]-x,v=l.z[i+1]-z
    if(Math.min(a,u)>4||Math.max(a,u)<-4||Math.min(b,v)>4||Math.max(b,v)<-4)continue
    const dx=u-a,dz=v-b,t=Math.max(0,Math.min(1,-(a*dx+b*dz)/(dx*dx+dz*dz||1)))
    if(Math.abs(l.y[i]+t*(l.y[i+1]-l.y[i])-y)>1.5)continue
    if(touchesBay(a*c+b*s,b*c-a*s,u*c+v*s,v*c-u*s,r))return true
  }
  return false
}

interface Block {lanes:Map<number,number>;checked?:WeakRef<Tile>;empty?:Set<string>}
/** Keep the survey intact. Only the displayed cars and their obstacles yield to traffic. */
export class Parking {
  private blocks=new Map<string,Block>()
  private keys=new Map<number,string[]>()
  private gone=new WeakMap<Tile,Set<string>>()
  constructor(private links:Links){}
  remove(k:number){
    for(const key of this.keys.get(k)??[]){
      const block=this.blocks.get(key)!
      block.lanes.delete(k)
      delete block.checked
      if(!block.lanes.size)this.blocks.delete(key)
    }
    this.keys.delete(k)
  }
  set(k:number,r:number){
    this.remove(k)
    const l=this.links,keys:string[]=[]
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
    for(let i=l.first[k];i<=l.first[k]+l.count[k];i++){
      left=Math.min(left,l.x[i]);right=Math.max(right,l.x[i])
      top=Math.min(top,l.z[i]);bottom=Math.max(bottom,l.z[i])
    }
    // A bay corner and half a bus reach just under four metres.
    for(let i=Math.floor((left-4)/SIZE);i<=Math.floor((right+4)/SIZE);i++)
      for(let j=Math.floor((top-4)/SIZE);j<=Math.floor((bottom+4)/SIZE);j++){
        const key=i+'_'+j
        let block=this.blocks.get(key)
        if(!block)this.blocks.set(key,block={lanes:new Map()})
        block.lanes.set(k,r)
        delete block.checked
        keys.push(key)
      }
    this.keys.set(k,keys)
  }
  /** The lanes that come near the bays of a tile. */
  lanes(key:string):Iterable<number>{return this.blocks.get(key)?.lanes.keys()??[]}
  /** Somebody has driven off. The bay stays empty as long as the tile is here. */
  left(tile:Tile,id:string){
    this.gone.set(tile,new Set([...this.gone.get(tile)??[],id]))
    const block=this.blocks.get(tile.key)
    if(block)delete block.checked
  }
  forget(){this.gone=new WeakMap();for(const block of this.blocks.values())delete block.checked}
  empty(tile:Tile){
    const block=this.blocks.get(tile.key)
    if(!block)return
    if(block.checked?.deref()!==tile){
      const empty=new Set<string>(this.gone.get(tile))
      for(const p of tile.props)if(p[0]==='parked_car'){
        for(const [k,r] of block.lanes)if(hits(this.links,k,r,p)){empty.add(p[6]);break}
      }
      block.checked=new WeakRef(tile)
      if(!empty.size)delete block.empty
      else if(empty.size!==block.empty?.size||[...empty].some(id=>!block.empty?.has(id)))block.empty=empty
    }
    return block.empty
  }
}
