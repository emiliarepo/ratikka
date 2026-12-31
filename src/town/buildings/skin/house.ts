import {Color} from 'three'
import {finite} from '../../../core/rc.js'
import {localSurface,type Building,type Tile} from '../../ground/spatial.js'
import {paintedWalls} from '../index.js'
import {inside} from '../residential/layout.js'
import {dice,quarry,type Unit} from '../residential/units.js'
import {AGES,LEDGES,SILLS,ageOf} from '../residential/sashes.js'
import {PACE,chain,chord,fineness,type Around,type Bay,type Block,type Front,type Hole,type Ledge,type Pipe} from './front.js'

/** A front and where it stands: from `x`, `z` it runs along `dx`, `dz`, and `foot` is the height of its lower edge. */
export interface Placed {front:Front;around:Around;x:number;z:number;dx:number;dz:number;foot:number;house:string;/** The number by which the shader of the wall knows the house. */mark:number}
/** The same as `upkeep` in aged/coat.ts, as a number. */
const upkeep=(lot:number)=>lot<.17?.05:lot<.67?lot*.4+.1:lot<.92?lot*.8:1
/** Houses whose upper walls are painted plaster over a street floor of cut stone. */
const PLASTERED:ReadonlySet<string>=new Set(['functional'])
/** Metres of a front below which it is not worth a skin of its own. */
const SHORT=6

const blocksOf=(buildings:readonly Building[]):Block[]=>buildings.flatMap(({rings,top})=>finite(top)&&rings[0]?.[0]?[{ring:rings[0][0],top}]:[])

/** The street fronts of a house that can have a skin, the longest first. Nothing has rained on them yet, see `weathering`. `units` are the models that hang on it, if they are known. */
export function frontsOf(tile:Tile,b:Building,fronts:unknown,around:readonly Building[],units:readonly Unit[]):Placed[]{
  const {base,top,seed,kind,year}=b
  if(!finite(base)||!finite(top)||!finite(seed)||typeof kind!=='string'||!PLASTERED.has(kind)||b.landmark)return []
  const known=paintedWalls(b,tile.x+96,tile.z+96,fronts,tile.h)
  if(!known)return []
  const {walls,storey}=known,left=new Set(walls),out:Placed[]=[],blocks=blocksOf(around),age=ageOf(kind,finite(year)?year:null)
  const which=age?AGES.indexOf(age):3,mark=seed%251,paint=new Color(known.paint),stone=quarry(mark).lerp(paint.clone().multiplyScalar(.7),.22)
  while(left.size){
    const start=[...left].reduce((a,w)=>w.hi-w.lo>a.hi-a.lo?w:a),row=chain([...left],start)
    for(const w of row)left.delete(w)
    const {x,z,dx,dz,wide,along}=chord(row),nx=-dz,nz=dx
    /** The way straight out of the wall that stands at `u`. */
    const wallAt=(u:number)=>{
      const wall=row.find(w=>along(w.at(w.hi,w.bottom))>=u-.01)??row[row.length-1],a=along(wall.at(wall.lo,wall.bottom)),c=along(wall.at(wall.hi,wall.bottom))
      return {wall,t:wall.lo+(wall.hi-wall.lo)*Math.min(1,Math.max(0,(u-a)/(c-a)))}
    }
    const point=(u:number,off:number)=>{const {wall,t}=wallAt(u),p=wall.at(t,base+1);return [p.x-wall.dz*off,p.z+wall.dx*off] as const}
    if(wide<SHORT||inside(b,...point(wide/2,.6)))continue
    const n=Math.ceil(wide/PACE)+2,ground=Array.from({length:n},(_,i)=>localSurface(tile,...point(Math.min(wide,i*PACE),.3)).y),lowest=Math.min(...ground)
    // In a yard the sun and the rain are few, and so are those who look.
    const course=storey/Math.max(5,Math.floor(storey/.44+.5)),foot=base+Math.floor((lowest-.25-base)/course)*course
    const head=(w:typeof row[number])=>{let low=foot+2,high=top+.5;for(let i=0;i<10;i++){const y=(low+high)/2;if(w.covers((w.lo+w.hi)/2-.1,(w.lo+w.hi)/2+.1,foot+1,y))low=y;else high=y}return low}
    const eaves=Math.max(...row.map(head)),tall=eaves-foot
    if(tall<6)continue
    const openings:Hole[]=[],ledges:Ledge[]=[],pipes:Pipe[]=[],irons:{u:number;y:number}[]=[],bays:Bay[]=[]
    // As in the shader: the stone ends at the floor above the higher part of the street.
    const crest=(Math.min(...ground)-base)/storey,coping=base+(row.find(w=>w.coping)?.coping??Math.max(1,Math.floor(crest+.64)+1))*storey
    for(const wall of row){
      const on=(v:number)=>along(wall.at(v,base+1))
      for(let i=0;i<wall.spans;i++)bays.push({left:on(wall.lo+i*wall.pitch),right:on(wall.lo+(i+1)*wall.pitch),stones:Math.max(2,Math.floor(wall.pitch/1.02+.5))})
      for(const {left,right,bottom,top,door=false} of wall.openings){
        if(top<lowest)continue
        const a=on(left),c=on(right),reach=SILLS[which]
        openings.push({left:a,right:c,bottom:bottom-foot,top:top-foot,door})
        if(!door&&right-left>.45)ledges.push({left:a-reach,right:c+reach,y:bottom-foot-.06,high:.06,out:LEDGES[which],sill:true})
      }
    }
    ledges.push({left:0,right:wide,y:coping-foot-.17,high:.2,out:.22,sill:false},{left:0,right:wide,y:tall-.37,high:.37,out:finite(year)&&year<1940?.7:.4,sill:false})
    for(const {part,middle:{x:X,y,z:Z},size:[w,h]} of units){
      const u=along({x:X,z:Z}),off=(X-x)*nx+(Z-z)*nz
      if(u<0||u>wide||off<-1||off>3||Math.hypot(point(u,0)[0]-X,point(u,0)[1]-Z)>.5)continue
      if(part==='pipe'){const p=pipes.find(p=>Math.abs(p.u-u)<.2);if(p){p.low=Math.min(p.low,y-h/2-foot);p.top=Math.max(p.top,y+h/2-foot)}else pipes.push({u,low:y-h/2-foot,top:y+h/2-foot})}
      if(part==='vent')irons.push({u:u-.12,y:y-foot-.12},{u:u+.12,y:y-foot-.12})
      if(part==='flag'||part.startsWith('lamp'))irons.push({u,y:y-foot-h/2})
      if(['course','classic','jugend'].includes(part))ledges.push({left:u-w/2,right:u+w/2,y:y-h/2-foot,high:h,out:.12,sill:false})
    }
    const across=Math.ceil(wide/PACE),up=Math.ceil(tall/PACE),rain=new Float32Array(across*up),sun=new Float32Array(across*up),sky=new Float32Array(across*up),spots=new Float32Array(across*up*5)
    for(let k=0;k<up;k++)for(let i=0;i<across;i++){
      const u=Math.min(wide,(i+.5)*PACE),[X,Z]=point(u,.3),{wall}=wallAt(u)
      spots.set([X,foot+(k+.5)*PACE,Z,-wall.dz,wall.dx],(k*across+i)*5)
    }
    const front:Front={wide,tall,texel:fineness(wide,tall),facing:[nx,nz],seed,worn:upkeep(dice(mark,73)),paint:[paint.r,paint.g,paint.b],stone:[stone.r,stone.g,stone.b],
      pavement:Float32Array.from(ground,y=>y-foot),openings,ledges,pipes,irons,base:coping-foot,bays,course,rain,sun,sky}
    out.push({front,around:{blocks,spots},x,z,dx,dz,foot,house:b.id,mark})
  }
  return out.sort((a,b)=>b.front.wide-a.front.wide)
}
