import {BufferAttribute,Matrix4,type Group,type Material} from 'three'
import {attribute,positionLocal,positionWorld,vec3} from 'three/tsl'
import {initialLevel} from '../../render/levels.js'
import {lampLit} from '../../render/lamplight.js'
import {blow,wind,yields} from '../../render/wind.js'
import {Batch as Shapes,footprint,linePose,xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import type {Work} from '../../core/works.js'
import {random} from '../../core/random.js'
import {localSurface,type Tile} from '../ground/spatial.js'
import {parkedBike} from '../places/leonkatu/index.js'
import {drawThing,drift,porch,washing} from './shapes.js'
import {isThing,seedOf} from './sizes.js'

const LINE=0xb5b2a5,SOIL=[0x7a6a50,0x6f5f47,0x84745a] as const
/** A place beside a thing, at some height above the ground that lies there. */
const lying=(tile:Tile)=>(p:LinePose,x:number,z:number,rise:number):Point=>{
  const [u,,v]=xyz(p,x,0,z)
  return [u,localSurface(tile,u,v).y+rise,v]
}
/** Draws what the rules put into the yards of a tile. `paint` takes the lines of the bays and `shade` the soft dark patches on the ground. */
export function* drawYards(tile:Tile,level:number,props:Batch,paint:Batch,shade:Batch):Work<void>{
  const lie=lying(tile)
  let last:LinePose|undefined,width=0,drawn=0
  for(const [kind,x,y,z,yaw,size,id] of tile.props){
    const seed=seedOf(id)
    if(isThing(kind)){
      drawThing(kind,linePose(x,y,z,yaw),props,seed,initialLevel.compact?1:level,size)
      if(++drawn%6===0)yield
      last=undefined
    }else if(level)continue
    else if(kind==='rack'&&seed){
      // The street puts one bicycle into a rack. By the door of a house there are more.
      for(const along of [-.8,.8]){
        const [u,,v]=xyz(linePose(x,y,z,yaw),0,0,along)
        parkedBike(linePose(u,y,v,yaw),props,String(id))
      }
    }
    else if(kind==='bay'){
      const p=linePose(x,y,z,yaw),r=random(seed)
      for(const side of size===2?[-1.275,1.275]:[-1.275])for(let i=0;i<4;i++){
        const a=-2.4+i*1.2,b=a+1.2
        paint.quad(lie(p,side-.045,a,.024),lie(p,side+.045,a,.024),lie(p,side+.045,b,.024),lie(p,side-.045,b,.024),LINE)
      }
      // Engines drip where cars stand, the older the car the more.
      for(let i=0;i<r()*3;i++){
        const [u,v,w]=lie(p,(r()-.5)*.8,1.1+(r()-.5)*1.1,-.002),q=.12+.3*r()**2
        footprint(shade,new Matrix4().makeRotationY(r()*6).setPosition(u,v,w),q,q*(.7+.8*r()),.15)
      }
    }else if(kind==='trod'){
      // Each step joins on to the one before. The edges wander, as grass does.
      const p=linePose(x,y,z,yaw),near=last&&Math.hypot(last.x-x,last.z-z)<.9?last:undefined
      if(near){
        const r=random(seed),ink=SOIL[Math.floor(r()*3)]
        paint.quad(lie(near,-width,0,.018),lie(near,width,0,.018),lie(p,size,0,.018),lie(p,-size,0,.018),ink)
      }
      last=p;width=size
    }
  }
}

/** Metres above the ground at which washing hangs. */
const LINE_HIGH=1.875
let cloth:ReturnType<typeof lampLit>|undefined
function linen(){
  if(cloth)return cloth
  cloth=lampLit()
  // The pegs hold the upper edge. The rest swings out, further the lower it hangs.
  const loose=attribute<'float'>('loose','float'),push=yields(blow(positionWorld.xz)).mul(loose).mul(.55)
  cloth.positionNode=positionLocal.add(vec3(wind.way.x.mul(push),push.mul(push).mul(.5).negate(),wind.way.y.mul(push)))
  return cloth
}
/** What only one season has. The same yards hold it, but each part is seen only in its own weather, see `seasonal`. */
export function seasonalYards(tile:Tile,root:Group,material:Material){
  const parts={washing:new Shapes(),winter:new Shapes(),summer:new Shapes(),autumn:new Shapes()},lie=lying(tile),lines:Point[]=[]
  for(const [kind,x,y,z,yaw,,id] of tile.props){
    const p=linePose(x,y,z,yaw),seed=seedOf(id)
    if(kind==='drier'){
      washing(p,parts.washing,seed)
      lines.push([x,y+LINE_HIGH,z])
    }else if(kind==='fence'||kind==='hedge')drift(p,parts.autumn,seed^Math.round(x*7+z*13),lie)
    else if(kind==='porch'){
      porch(p,parts.winter,seed,true)
      porch(p,parts.summer,seed,false)
    }
  }
  const shown:Partial<Record<keyof typeof parts,ReturnType<Shapes['mesh']>>>={}
  for(const [name,batch] of Object.entries(parts) as [keyof typeof parts,Shapes][]){
    const mesh=batch.mesh(name==='washing'?linen():material,'yard '+name,name!=='autumn')
    if(!mesh)continue
    if(name==='washing'){
      const at=mesh.geometry.getAttribute('position'),loose=new Float32Array(at.count)
      for(let i=0;i<at.count;i++){
        const x=at.getX(i),z=at.getZ(i),line=lines.find(l=>Math.hypot(l[0]-x,l[2]-z)<2.1)
        if(line)loose[i]=Math.max(0,line[1]-at.getY(i))
      }
      mesh.geometry.setAttribute('loose',new BufferAttribute(loose,1))
    }
    mesh.visible=false
    root.add(mesh)
    shown[name]=mesh
  }
  if(!Object.keys(shown).length)return
  /** People take the washing in before the evening and before the rain. */
  root.userData.yards=(season:string|undefined,wet:boolean,hour:number)=>{
    if(shown.washing)shown.washing.visible=season==='summer'&&!wet&&hour>8&&hour<21
    if(shown.winter)shown.winter.visible=season==='winter'
    if(shown.summer)shown.summer.visible=season==='summer'
    if(shown.autumn)shown.autumn.visible=season==='autumn'
  }
}
