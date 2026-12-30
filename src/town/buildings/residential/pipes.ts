import * as T from 'three'
import {inside,type Residence} from './layout.js'
import {paintedWalls,type PaintedWall} from '../index.js'
import {streetRows,type StreetRow} from '../shopfronts/model.js'
import {localSurface,type Building,type Tile} from '../../ground/spatial.js'
import {finite} from '../../../core/rc.js'
import {measured} from '../stone/survey.js'
import {modelled} from '../../../render/models.js'
import type {Finish} from './dress.js'
import type {PitchedRoof} from '../solid/pitched.js'
import type {Instance} from './place.js'
import type {Fitter} from './units.js'

/** A round tube: the matrix stretches a cylinder one metre wide and high. */
export type Tubes=Instance[]
type Point=[x:number,y:number,z:number]
type House=Building & Pick<Residence,'base'|'top'|'seed'>
interface Roof {readonly shape:PitchedRoof;readonly overhang:number}

const OLD:ReadonlySet<unknown>=new Set(['classic','jugend','functional','civic','timber'])
const zinc=0x8f9798,brown=0x5a4438,cream=0xd9d2c1,black=0x3c4144,iron=0x43484a
/** Metres from the wall to the middle of the pipe, in front of string courses and plinths. */
const OUT=.15,RADIUS=.055
/** Metres between pipes on a long wall, and from a pipe to a window. */
const APART=22,CLEAR=.13
/** Metres from a pipe to a shop, whose sign hangs out over the pavement just beside it. */
const BLADE=.32
/** Metres between the pipes of one house, also around a corner or along a curved front, and from those of its neighbours. */
const OWN=12,NEXT=2.6

const up=new T.Vector3(0,1,0)
function tube(tubes:Tubes,a:Point,b:Point,radius:number,color:number){
  const from=new T.Vector3(...a),run=new T.Vector3(...b).sub(from),long=run.length()
  tubes.push([new T.Matrix4().compose(from.addScaledVector(run,.5),
    new T.Quaternion().setFromUnitVectors(up,run.divideScalar(long)),new T.Vector3(radius*2,long,radius*2)),color])
}

/** Flat roofs of blocks after the 1950s drain through the house. Everything older or pitched has pipes on its walls.
 * The surveyed fronts of the centre carry their own thick trim, which would swallow a pipe. On Ultra their trim is a model that leaves room. */
export function drained(b:Building,styled?:{finish:Finish & {kind?:string;postwar?:boolean};roof?:unknown}){
  const {year,ratu,landmark,base,top}=b
  if(landmark||!(Number(top)-Number(base)>3.4))return false
  if(finite(ratu)&&!modelled()&&measured({ratu,year:finite(year)?year:null,landmark:null}))return false
  if(!styled)return OLD.has(b.kind)||finite(year)&&year>0&&year<1960
  const {type,kind,postwar}=styled.finish
  return type!=='outbuilding'&&(!!styled.roof||type==='block'&&kind==='apartment'&&!postwar)
}

/** Gutters along the level eaves of a new pitched roof. The boards under the roof come as fans, the outer edge first. */
function gutters({fascia}:PitchedRoof,cx:number,cz:number,color:number,tubes:Tubes){
  for(let q=0;q<fascia.length;q+=9){
    const [x,y,z,a,e,c,,f]=fascia.subarray(q,q+9)
    const w=Math.hypot(a-x,c-z)
    if(w<60||Math.abs(e-y)>2||e-f<17)continue
    tube(tubes,[cx+x/100,y/100-.05,cz+z/100],[cx+a/100,e/100-.05,cz+c/100],.065,color)
  }
}

/** Whether a part of the trim stands where the pipe would go, such as a balcony or a canopy. */
function hits(parts:readonly Instance[],from:number,x:number,z:number,low:number,top:number){
  for(let i=from;i<parts.length;i++){
    const m=parts[i][0].elements,tall=Math.abs(m[5])/2+Math.abs(m[1])/2
    if(m[13]-tall>top||m[13]+tall<low)continue
    const u=x-m[12],v=z-m[14],w=Math.hypot(m[0],m[2]),d=Math.hypot(m[8],m[10])
    if(Math.abs(u*m[0]+v*m[2])/w<w/2+CLEAR&&Math.abs(u*m[8]+v*m[10])/d<d/2)return true
  }
  return false
}

function shopHere(rows:readonly StreetRow[],x:number,z:number){
  return rows.some(({wall:[a,c,u,v],shops,doors})=>{
    const l=Math.hypot(u-a,v-c),along=((x-a)*(u-a)+(z-c)*(v-c))/l
    if(Math.abs((x-a)*(v-c)-(z-c)*(u-a))>l*1.35)return false
    return shops.some(s=>Math.abs(along-s.x)<s.width/2+BLADE)||doors.some(d=>Math.abs(along-d.x)<1)
  })
}

/** Rainwater pipes from the eaves to the pavement. They stand between the windows and keep off doors, shops,
 * balconies and gateways, because only a whole strip of plain wall carries one. `placed` holds those of the tile,
 * so that two houses in a row do not hang their pipes side by side. `from` is where the trim of this house starts, and `built` its models. */
export function rainPipes(b:House,shell:unknown,tile:Tile,roof:Roof|undefined,fronts:unknown,
  solids:readonly Instance[],from:number,tubes:Tubes,placed:[number,number][],compact=false,fitter?:Fitter,built=0){
  const cx=tile.x+96,cz=tile.z+96
  const tone=[zinc,black,brown,zinc,cream,zinc,black][b.seed%7]
  if(roof&&!compact)gutters(roof.shape,cx,cz,tone,tubes)
  const painted=paintedWalls(shell,cx,cz,fronts,tile.h)
  if(!painted)return
  const fixed=fitter?.units.slice(built).filter(({part})=>/^(lamp|flag|door|surround|balcony)/.test(part))??[],before=placed.length,{storey,levels}=painted,rows=streetRows(fronts),others=tile.buildings.filter(o=>o.id!==b.id)
  for(const wall of painted.walls){
    const width=wall.hi-wall.lo
    if(!wall.upright||width<(roof?3.4:4.6)||wall.bottom>b.base+.6)continue
    const {dx,dz}=wall,n=width<9?1:2+Math.floor((width-6)/APART)
    for(let i=0;i<n;i++){
      const target=n===1?(b.seed%2?wall.lo+.3:wall.hi-.3):wall.lo+.3+i*(width-.6)/(n-1)
      const spot=place(wall,target)
      if(!spot)continue
      const {x,z,low,top}=spot
      placed.push([x,z])
      const at=(d:number,y:number):Point=>[x-dz*d,y,z+dx*d]
      // Compact tiles retain the full run and its iron shoe, with no collars or eaves.
      if(compact){
        tube(tubes,at(OUT,low+.24),at(OUT,top-.08),RADIUS,tone)
        tube(tubes,at(OUT,low+.26),at(OUT+.17,low+.1),RADIUS+.012,iron)
        continue
      }
      // Pitched roofs reach out past the wall, so the pipe bends back under them.
      const reach=roof?Math.max(OUT,roof.overhang-.02):OUT,bend=roof?top-.3-reach*.5:top-.12
      if(fitter){
        const {fit}=fitter,part=(name:string,y:number,high:number,range:number)=>fit(name,[x,y,z,dx,dz],[1,high],{reach:range,coat:tone,round:true})
        const street=levels>2,joint=low+(street?1.6:.34),head=roof?bend:top-.4,n=Math.max(1,Math.round((head-joint)/3.1))
        const foot=part(street?'shoe':'foot',low,street?1.6:.34,36)
        if(street)tube(foot,at(OUT,low+.24),at(OUT,joint),RADIUS+.012,iron)
        tube(foot,at(OUT,low+.26),at(OUT+.17,low+.1),RADIUS+(street?.012:0),street?iron:tone)
        for(let i=0;i<n;i++){
          const from=joint+(head-joint)*i/n,to=joint+(head-joint)*(i+1)/n,length=part('pipe',from,to-from,30)
          tube(length,at(OUT,from),at(OUT,to),RADIUS,tone)
          tube(length,at(OUT,from+.4),at(OUT,from+.45),RADIUS+.022,tone)
        }
        if(roof)tube(tubes,at(reach,top-.02),at(OUT,bend),RADIUS,tone)
        else tube(part('hopper',top-.4,.33,36),at(OUT,top-.36),at(OUT,top-.1),.1,tone)
        continue
      }
      if(roof)tube(tubes,at(reach,top-.02),at(OUT,bend),RADIUS,tone)
      else tube(tubes,at(OUT,top-.36),at(OUT,top-.1),.1,tone)
      // The lowest part is iron on a street, where cars and ploughs pass.
      const sturdy=levels>2?low+1.55:low+.24
      tube(tubes,at(OUT,sturdy),at(OUT,bend),RADIUS,tone)
      if(levels>2)tube(tubes,at(OUT,low+.24),at(OUT,sturdy),RADIUS+.012,iron)
      tube(tubes,at(OUT,low+.26),at(OUT+.17,low+.1),RADIUS+(levels>2?.012:0),levels>2?iron:tone)
      for(let y=sturdy;y<bend-.5;y+=Math.max(2.4,storey))tube(tubes,at(OUT,y),at(OUT,y+.05),RADIUS+.022,tone)
    }
  }

  function place(wall:PaintedWall,target:number){
    // The middle of a pier first, then a step at a time to either side.
    const pier=wall.lo+Math.round((target-wall.lo)/wall.pitch)*wall.pitch
    const tries=[target,pier]
    for(let s=.15;s<wall.pitch*1.1;s+=.15)tries.push(target-s,target+s)
    // The box at the top of a model is wider than the pipe, and so are the mouldings of the windows.
    for(const room of fitter?[.28,CLEAR]:[CLEAR])for(const u of tries){
      if(u<wall.lo+.16||u>wall.hi-.16)continue
      const spot=fit(wall,u,room)
      if(spot)return spot
    }
  }
  function fit(wall:PaintedWall,u:number,room:number){
    const near=wall.openings.filter(o=>o.left<u+room&&o.right>u-room)
    if(near.length)return
    const {dx,dz}=wall,{x,z}=wall.at(u,b.base+1),X=x-dz*.5,Z=z+dx*.5
    if(placed.some(([a,c],i)=>Math.hypot(a-x,c-z)<(i<before?NEXT:OWN)))return
    if(fixed.some(({part,middle:m,size:[w]})=>Math.abs((m.x-x)*dx+(m.z-z)*dz)<(/^(lamp|flag)/.test(part)?.26:w/2+.32)&&Math.abs((m.x-x)*dz-(m.z-z)*dx)<1))return
    const low=localSurface(tile,x-dz*.4,z+dx*.4).y
    if(low>b.base+storey||low<wall.bottom-.5)return
    if(X<tile.x-.5||Z<tile.z-.5||X>tile.x+192.5||Z>tile.z+192.5||inside(b,X,Z)||!inside(b,x+dz*.3,z-dx*.3))return
    const foot=Math.max(low,wall.bottom)+.05
    const covered=(y:number)=>wall.covers(u-.07,u+.07,foot,y)
    if(!covered(b.base+storey*Math.max(1,levels*.7)))return
    let top=b.base+storey*Math.max(1,levels*.7),over=b.top+.5
    for(let k=0;k<10;k++){const y=(top+over)/2;if(covered(y))top=y;else over=y}
    if(top-low<2.4||hits(solids,from,X,Z,low,top-.5)||shopHere(rows,x,z)||others.some(o=>inside(o,X,Z)))return
    return {x,z,low,top}
  }
}
