import {teatteriSurface} from '../landmarks/teatteri/ground.js'
import {occupied,sweep,maxStep} from './walls.js'
import {indexMesh} from './triangles.js'
import {yliopistoSurface} from './vuorikatu.js'
import {decodeEdges} from '../edges/index.js'
import {clamp,mix} from './route.js'

export const SIZE=192
export const cellKey=(x,z)=>Math.floor(x/SIZE)+'_'+Math.floor(z/SIZE)
export const cellDistance=(x,z,i,k)=>Math.hypot(Math.max(0,Math.abs((i+.5)*SIZE-x)-SIZE*.5),Math.max(0,Math.abs((k+.5)*SIZE-z)-SIZE*.5))

export function bytes(s,Type=Uint8Array){
  const u=Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0))
  return Type===Uint8Array?u:new Type(u.buffer,u.byteOffset,u.byteLength/Type.BYTES_PER_ELEMENT)
}

export function hydrate(tile){
  if(tile.version!==1)throw Error('Expected RC format version 1')
  tile.h=bytes(tile.h,Int16Array)
  tile.ground=bytes(tile.ground)
  tile.blocked=bytes(tile.blocked)
  tile.edgePixels=decodeEdges(tile)
  delete tile.edges
  tile.key=tile.i+'_'+tile.k
  tile.x=tile.i*SIZE
  tile.z=tile.k*SIZE
  tile.dim=SIZE*tile.factor+2
  for(const b of tile.buildings)b.tri=bytes(b.tri,Int16Array)
  return tile
}

export function elevation(h,x,z,width=193){
  const i=Math.floor(x),k=Math.floor(z),ux=x-i,uz=z-k
  const p=k*width+i,px=ux===0?0:1,pz=uz===0?0:width
  // Match the exact NE–SW diagonal emitted by view/terrain.
  const a=h[p],b=h[p+px],c=h[p+pz],d=h[p+px+pz]
  return (ux+uz<=1?a+(b-a)*ux+(c-a)*uz:d+(c-d)*(1-ux)+(b-d)*(1-uz))*.01
}
export function localSurface(tile,x,z){
  const a=clamp(x-tile.x,0,192),b=clamp(z-tile.z,0,192)
  const cell=Math.round(a)+193*Math.round(b)
  const id=tile.ground[(1+Math.floor(b*tile.factor))*tile.dim+Math.floor(a*tile.factor)+1]
  return {x,z,y:elevation(tile.h,a,b),id,blocked:!!(tile.blocked[cell>>3]&(1<<(cell&7))),tile:tile.key}
}

// Deck and platform hit tests use the same irregular swept samples as the meshes.
// The spatial index keeps walking O(nearby sections) even on the 1.2 km bridge.
export const platformHeight=(s,length)=>.27-.285*(1-clamp(Math.min(s,length-s)/2.3,0,1))
export function offset(p,side=0,rise=0){
  return [p[0]-p[4]*side,p[1]+rise,p[2]+p[3]*side]
}
export function pathPoint(a,b,t){
  return [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t),mix(a[3],b[3],t),mix(a[4],b[4],t)]
}
export function project(x,z,a,b){
  const u=x-a[0],v=z-a[2],dx=b[0]-a[0],dz=b[2]-a[2]
  const t=(u*dx+v*dz)/(dx*dx+dz*dz)
  return {t,lateral:(v*dx-u*dz)/Math.hypot(dx,dz)}
}
const bin=(x,z)=>Math.floor(x/32)+4096*Math.floor(z/32)
export function bridgeLevel([a,b,u,v,L,ya,yb,rise],x,z){
  const t=clamp(((x-a)*u+(z-b)*v)/L,0,1)
  return mix(ya,yb,t)+4*t*(1-t)*rise
}

export class Levels{
  constructor(paths,section){
    this.lookup=new Map()
    this.section=section
    this.crossings=new Map()
    this.meshLevels=new Map()
    for(const d of paths.crossings||[]){
      if(d.meshLevels)this.meshLevels.set(d,indexMesh(d))
      const xs=d.outline.map(p=>Math.floor(p[0]/32)),zs=d.outline.map(p=>Math.floor(p[1]/32))
      for(let i=Math.min(...xs);i<=Math.max(...xs);i++)for(let k=Math.min(...zs);k<=Math.max(...zs);k++){
        const key=i+4096*k
        if(!this.crossings.has(key))this.crossings.set(key,[])
        this.crossings.get(key).push(d)
      }
    }
    for(const obj of [...paths.bridges,...paths.platforms]){
      const platform=!!obj.track
      const length=platform?obj.end-obj.start:obj.b-obj.a
      const n=obj.points.length-1
      const w=platform?obj.width+2:Math.max(obj.left,obj.right)+5
      for(let j=0;j<n;j++){
        const a=obj.points[j],b=obj.points[j+1]
        const seg={a,b,j,n,obj,platform,ds:length/n,length}
        for(let i=Math.floor((a[0]-w-4)/32);i<=Math.floor((a[0]+w+4)/32);i++){
          for(let k=Math.floor((a[2]-w-4)/32);k<=Math.floor((a[2]+w+4)/32);k++){
            const key=i+4096*k
            if(!this.lookup.has(key))this.lookup.set(key,[])
            this.lookup.get(key).push(seg)
          }
        }
      }
    }
  }

  secondary(x,z,near=NaN){
    const list=this.crossings.get(bin(x,z))
    if(!list)return null
    for(const d of list){
      if(!contains(x,z,d.outline))continue
      const deck=d.meshLevels?this.meshLevels.get(d)(x,z,near):null
      if(d.meshLevels&&!deck)continue
      const y=deck?deck.y:bridgeLevel(d.axis,x,z)
      if(Number.isFinite(near)&&Math.abs(y-near)>1.65)continue
      let blocked=false
      for(const rim of [d.rim,...d.flanks||[]])for(let i=1;i<rim.length;i++){
        const a=rim[i-1],b=rim[i]
        if(Math.abs(y-a[1])>1.25)continue
        if(!a[3]||Math.abs(x-a[0])>3||Math.abs(z-a[2])>3)continue
        const {t,lateral}=project(x,z,a,b)
        if(t>=-.02&&t<=1.02&&Math.abs(lateral)<.27){blocked=true;break}
      }
      return {x,z,y,blocked,id:deck?.material??19,featureId:deck?.featureId,kind:'bridge',object:d,source:d.way}
    }
    return null
  }
  at(x,z,near=NaN){
    const segs=this.lookup.get(bin(x,z))
    if(!segs)return null
    let best=null,miss=Infinity
    for(const {a,b,j,n,ds,length,obj,platform} of segs){
      const {t,lateral}=project(x,z,a,b)
      const error=Math.abs(t-clamp(t,0,1))
      if(error>Math.min(.5,miss)||t<0&&j===0||t>1&&j===n-1)continue
      const s=(j+t)*ds
      let level
      if(platform){
        const q=lateral*obj.side
        if(q<1.35 || q>1.35+obj.width)continue
        level={y:platformHeight(s,length),blocked:false,kind:'platform',id:16}
      }else{
        level=this.section(obj,s,lateral)
        if(lateral< -level.left-.12||lateral>level.right+.12)continue
      }
      const y=mix(a[1],b[1],t)+level.y
      if(Number.isFinite(near)&&Math.abs(near-y)>1.65)continue
      if(error===miss&&best&&Math.abs(best.y-near)<Math.abs(y-near))continue
      best={...level,x,y,z,s,lateral,object:obj,source:obj.code??obj.way}
      miss=error
    }
    return best
  }
}

export function contains(x,z,ring){
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
  }
  return inside
}

export class Ground{
  constructor(meta,paths,section){
    this.meta=meta
    this.tiles=new Map()
    this.levels=new Levels(paths,section)
    this.keys=new Set(meta.cells)
  }
  surface(x,z,y=NaN){
    const key=cellKey(x,z)
    const deck=this.terminus?.surface(x,z,y)||this.piers?.surface(x,z,y)||this.levels.at(x,z,y)||
      this.pasila?.surface(x,z,y)||this.rata?.surface(x,z,y)||this.levels.secondary(x,z,y)
    if(deck){
      const seen=this.tripla?.blocks(x,z,deck.y)||this.redi?.blocks(x,z,deck.y)
      return {...deck,tile:key,blocked:!!(deck.blocked||seen)}
    }
    const tile=this.tiles.get(key)
    if(!tile)return {x,z,y:-2,id:255,blocked:true,missing:this.keys.has(key),tile:key,kind:'water'}
    const p=localSurface(tile,x,z)
    if(tile.walls)p.blocked=occupied(tile,x,z)
    if(this.halli?.blocks(x,z)||this.terminus?.blocks(x,z)||
      this.redi?.blocks(x,z,p.y)||this.tripla?.blocks(x,z,p.y))p.blocked=true
    const wet=p.y<this.meta.sea+.048||p.id===255
    return teatteriSurface(yliopistoSurface({...p,kind:wet?'water':this.meta.materials[p.id],blocked:wet||p.blocked}))
  }
  // Map probes require an exact move. Only steering may slide on contact.
  move(p,dx,dz,slide=false){
    const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/maxStep))
    if(!Number.isFinite(count))return false
    dx/=count;dz/=count
    let {x,y,z}=p
    for(let i=0;i<count;i++){
      const tile=this.tiles.get(cellKey(x,z))
      let target=this.surface(x+dx,z+dz,y)
      // Independent decks and piers own their barriers on the selected level.
      if(tile?.walls&&!target.object&&target.kind!=='pier'){
        const q=sweep(tile,x,z,dx,dz,slide)
        if(!q)return false
        if(q.x!==target.x||q.z!==target.z)target=this.surface(q.x,q.z,y)
      }
      if(target.blocked||Math.abs(target.y-y)>.41)return false
      x=target.x;y=target.y;z=target.z
    }
    p.x=x;p.z=z;p.y=y
    return true
  }
  spawn(x,z,radius=35){
    for(let i=0;i<radius*radius*8;i++){
      const a=i*2.39996323,r=Math.sqrt(i*.125)
      const p=this.surface(x+r*Math.cos(a),z+r*Math.sin(a))
      if(!p.blocked && p.kind!=='tracks'&&p.kind!=='track'&&p.kind!=='ballast')return {x:p.x,y:p.y,z:p.z}
    }
    return null
  }
  identify(x,z){
    const p=this.surface(x,z)
    const i=Math.floor(x/SIZE),k=Math.floor(z/SIZE)
    let nearest,dist=2.3
    for(let a=i-1;a<=i+1;a++)for(let b=k-1;b<=k+1;b++){
      const tile=this.tiles.get(a+'_'+b)
      if(!tile)continue
      for(const f of tile.buildings){
        if(f.rings.some(r=>contains(x,z,r[0])&&!r.slice(1).some(h=>contains(x,z,h))))return {...p,feature:f}
      }
      for(const [kind,u,y,v,,,id] of tile.props){
        const d=Math.hypot(x-u,z-v)
        if(d<dist){dist=d;nearest={id,kind,base:y}}
      }
      for(const [u,y,v,height,kind,seed,id] of tile.plants){
        const d=Math.hypot(x-u,z-v)
        if(d<dist&&height>1.5){dist=d;nearest={id:id??'seed '+seed,kind,base:y,height}}
      }
    }
    return {...p,feature:nearest}
  }
}
