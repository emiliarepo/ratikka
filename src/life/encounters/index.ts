import {roofSnow} from './roof.js'
import {iceFishing} from './fishing.js'
import {stairwell} from './stairwell.js'
import {terraces} from './fronts.js'
import {kerb} from './kerb.js'
import type {Ground,Platform} from '../../town/ground/spatial.js'
import {streetLight} from '../../render/lamplight.js'
type Point=Pick<Anchor,'x'|'y'|'z'>
export type Speaker=Point & {role:string;visible:boolean}
type SurfaceGround=Land
export interface Scene {
  code:string;along:number;from:number;to:number;spacing:number
  season?:string;seasons?:readonly string[];weather?:readonly string[]
  cast:readonly (readonly [role:string,inset:number,turn:number])[]
}
type Site=Omit<Scene,'cast'> & {cast:Anchor[];watching?:boolean;show?:(near:boolean,key:string,hour:number)=>boolean|undefined}
interface Inputs {
  /** The staged scenes of the city. All of them unless given. */
  pieces?:readonly SetPieceSite[]
  fronts?:unknown
  visitSeed?:number
  paths:{platforms:readonly Platform[]};routes:Readonly<Record<string,unknown>>;ground:SurfaceGround;ways?:Ways
}
export interface HetkiFrame {stories?:import('../stories.js').Stories;whistle?:()=>void;steam?:Parameters<ReturnType<typeof createSetPieces>>[2]['steam'];time:number;clock?:number;hour:number;season:string;weather?:string;wind?:number;night?:number;day?:Day;walker?:Point|null;people?:readonly Point[]}
export interface HetkiGame {key?:string;walker?:Point|null;lastBellTime?:number}
import {northern,southern,clearance} from './sattuma.js'
import {procession} from './etela.js'
import {kamppiActor,kamppiVisit,visitChoice,simonkatu} from './kamppi.js'
import {street,onStage,isStreetRole} from './street.js'
import {neighbourhood} from './neighbourhood.js'
import {seasonalProps,seasonalStreet} from './seasons.js'
import {popups,lawns,programme,type Rave} from './popups.js'
import type {Land,Ways} from './clearing.js'
import {winterLights} from './winter.js'
import {scenes as sketches} from '../sketches/scenes.js'
import {createSetPieces,setPieceSites,type SetPieceSite} from './setpieces.js'
import {sceneLamps} from './lamps.js'
import {Group} from 'three'
import {offset,pathPoint,SIZE,cellKey} from '../../town/ground/spatial.js'
import {batches} from '../people/kit.js'
import {inItsWeek,type Day} from '../../core/calendar.js'
import {figures,type Anchor} from './figures.js'
import {castId,company} from './company.js'

// Offsets are measured along the physical platform, independent of turnback
// routing. Keep the centre, boarding lanes and tapered ends unobstructed.
// Each cast entry specifies the role, inset from the back row and turn in radians.
export const scenes:readonly Scene[]=[
  simonkatu,
  ...street,
  ...seasonalStreet,
  ...northern,
  ...southern,
  {code:'H0342',along:21,from:8,to:20,spacing:.89,
    cast:[['guide',.43,-.12],['guide',.28,-.16],['guide',.13,-.26],['visitor',.19,1.12]]},
  {code:'H0872',along:21,from:9,to:16,spacing:.84,
    cast:[['escort',.08,-.39],['wave',.39,.53],['wave',.78,.41],['wave',1.17,.54],['wave',1.56,.37]]},
  {code:'H0873',along:19.5,from:17,to:24,season:'autumn',spacing:.9,
    cast:[['ears',.26,.53],['escort',.08,-.39],['sleepy',1.26,.53]]},
  {code:'H0889',along:-31,from:10,to:19,spacing:.81,
    cast:[['model',.94,-.52],['grandad',.27,.68]]}
]

/** Where the cast of a scene stands at its stop, or nothing when it has no room there. */
export function place(d:Platform,scene:Scene,ground:SurfaceGround):Anchor[]|undefined{
  if(d.s===undefined)return
  const cast:Anchor[]=[]
  for(const [i,[role,inset,turn]] of scene.cast.entries()){
    const s=d.s-d.start+scene.along+d.side*(i-(scene.cast.length-1)/2)*scene.spacing
    const length=d.end-d.start
    if(s<3||s>length-3||d.width<2.4)return
    const u=s*(d.points.length-1)/length,j=Math.floor(u)
    const p=pathPoint(d.points[j],d.points[j+1],u-j)
    // Fan the group out so the closest adult doesn't mask a smaller figure.
    const depth=Math.max(1.47,Math.min(d.width-.55,3.18)-inset)
    const [x,y,z]=offset(p,d.side*(1.35+depth),.27)
    const hit=ground.surface(x,z,y)
    if(hit.blocked||hit.kind!=='platform'||hit.source!==d.code||!Number.isFinite(hit.y))return
    cast.push({role,i,id:castId(scene.code,i),x,y:hit.y,z,yaw:Math.atan2(-p[3],-p[4])+d.side*Math.PI/2+turn})
  }
  return cast
}

/** The places at a stop that belong to performers. They step aside for anybody who stands there. */
export function performers(d:Platform,ground:SurfaceGround):Anchor[]{
  return scenes.flatMap(scene=>scene.code===d.code?place(d,scene,ground)??[]:[])
}

function overlaps(a:Point,b:Point|null|undefined,r:number){
  return b&&Math.abs(a.y-b.y)<2&&(a.x-b.x)**2+(a.z-b.z)**2<r*r
}

// The gallery and offline fixtures replay the published half-hour timetable.
// A live stage draws entropy once, then each platform advances independently.
function sessionSeed(){
  return typeof location==='undefined'||new URLSearchParams(location.search).has('qa')
    ?0:crypto.getRandomValues(new Uint32Array(1))[0]||1
}

export function createHetki({paths,routes,ground,fronts,visitSeed=sessionSeed(),ways=()=>[],pieces}:Inputs){
  const group=new Group(),light=streetLight(),pool=batches(group,undefined,light),people=company(group,pool.part,light),draw=figures(pool.part,people)
  const {lamps,shine,begin:lampsAt}=sceneLamps()
  group.name='Hetki'
  let rave:Rave|undefined
  const clearing=roofSnow(pool.part,people,ground,ways,fronts)
  const fishing=iceFishing(pool.part,people,ground,ways)
  const sunshine=terraces(pool.part,people,ground,ways,fronts)
  const digging=kerb(pool.part,people,ground,ways)
  const neighbour=stairwell(pool.part,people,ground,ways,fronts)
  const gatherings=popups(pool.part,visitSeed,ways,shine)
  const visit=kamppiVisit(),winter=winterLights(pool.part),setPieces=createSetPieces(pool.part,people,pieces,shine)
  const cells=new Map<string,Site[]>(),empty:Site[]=[]
  const stops:Site[]=[]
  let sites=empty
  for(const scene of scenes){
    const d=paths.platforms.find(p=>p.code===scene.code)
    if(!d||!routes[d.track])continue
    const cast=place(d,scene,ground)
    if(!cast)continue
    const site:Site={...scene,cast}
    stops.push(site)
    if(isStreetRole(cast[0].role)){
      let arrivals=0
      site.show=visitChoice((key,hour)=>{
        if(hour<scene.from||hour>=scene.to)return false
        const service=visitSeed?key+'/'+visitSeed+'/'+arrivals++:key
        return onStage(scene.code,service,hour)
      })
    }
    // One cell of padding covers the whole viewing radius, including corners.
    for(const dx of [-SIZE,0,SIZE])for(const dz of [-SIZE,0,SIZE]){
      const key=cellKey(cast[0].x+dx,cast[0].z+dz)
      const list=cells.get(key)
      if(list)list.push(site)
      else cells.set(key,[site])
    }
  }
  group.visible=false
  function update(ctx:HetkiFrame,eye:Point,game?:HetkiGame):Speaker|undefined{
    pool.reset()
    people.begin(ctx.night??0,ctx.season,eye)
    lampsAt(ctx.night??0)
    let speaker:Speaker|undefined,nearest=18*18
    group.visible=false
    const clock=ctx.clock??ctx.time
    if(ctx.season==='winter')group.visible=winter(eye,ground,ctx.hour,clock,a=>{
      if(!overlaps(a,game?.walker??ctx.walker,.82)&&!ctx.people?.some(p=>overlaps(a,p,.64)))
        draw(a,clock,NaN,ctx.season,.3)
    },ctx.day)
    const gathering=ctx.stories&&!ctx.stories.wants()?undefined:gatherings(eye,ground,ctx.hour,clock,(a,t)=>{
      if(!overlaps(a,game?.walker??ctx.walker,.82)&&!ctx.people?.some(p=>overlaps(a,p,.64)))
        draw(a,t,NaN,ctx.season,.35)
    },ctx.stories)
    rave=gathering?.rave
    if(gathering)group.visible=true
    const blocked=(p:Point,r:number)=>!!overlaps(p,game?.walker??ctx.walker,r)||!!ctx.people?.some(o=>overlaps(p,o,r))
    if(clearing(ctx,eye,clock,blocked))group.visible=true
    if(fishing(ctx,eye,clock))group.visible=true
    if(sunshine.draw(ctx,eye,clock,blocked))group.visible=true
    if(digging(ctx,eye,clock,blocked))group.visible=true
    if(neighbour(ctx,eye,clock,game?.walker??ctx.walker))group.visible=true
    if((!ctx.stories||ctx.stories.wants())&&setPieces(eye,ground,ctx,clock,blocked,
      s=>{
        const d=(s.x-eye.x)**2+(s.y+1.5-eye.y)**2+(s.z-eye.z)**2
        if(d<nearest){nearest=d;speaker=s}
      }))group.visible=true
    const nearby=cells.get(cellKey(eye.x,eye.z))??empty
    if(nearby!==sites){
      for(const old of sites)if(!nearby.includes(old)){
        old.watching=false
        old.show?.(false,'',0)
        if(old.cast[0].role==='kamppi')visit(false,'',0)
      }
      sites=nearby
    }
    for(const site of sites){
      const center=site.cast[0]
      // A few steps back at the approach boundary must not reroll the act.
      const radius=site.watching?104:96
      const near=Math.abs(center.y-eye.y)<=22&&(eye.x-center.x)**2+(eye.z-center.z)**2<=radius**2
      site.watching=!!site.show&&near
      const moment=center.role==='kamppi'?visit(near,game?.key??'',ctx.hour):undefined
      if(!ctx.stories&&site.show&&!site.show(near,game?.key??'',ctx.hour))continue
      if(!near)continue
      if((ctx.stories||!site.show)&&(ctx.hour<site.from||ctx.hour>=site.to))continue
      if(site.season&&site.season!==ctx.season)continue
      if(site.seasons&&!site.seasons.includes(ctx.season))continue
      if(site.weather&&(!ctx.weather||!site.weather.includes(ctx.weather)))continue
      if(center.role==='kamppi'&&!moment||!inItsWeek(center.role,ctx.day))continue
      if(ctx.stories&&!ctx.stories.show(center.role,center))continue
      const time=moment||site.show?clock:ctx.time
      for(const anchor of site.cast){
        const actor=moment!==undefined?kamppiActor(anchor,moment,time):
          anchor.role==='ferry'?procession(anchor,ground,ctx.time):anchor
        if(!actor)continue
        const hidden=overlaps(actor,game?.walker??ctx.walker,site.show?1.03:clearance(actor.role,true))||
          ctx.people?.some(p=>overlaps(actor,p,site.show?.88:clearance(actor.role,false)))
        if(actor.i===0&&(Object.hasOwn(neighbourhood,actor.role)||Object.hasOwn(seasonalProps,actor.role))){
          const d=(actor.x-eye.x)**2+(actor.y+1.5-eye.y)**2+(actor.z-eye.z)**2
          if(d<nearest){nearest=d;speaker={...actor,visible:!hidden}}
        }
        if(hidden)continue
        group.visible=true
        draw(actor,time,ctx.time-(game?.lastBellTime??NaN),ctx.season)
      }
    }
    people.finish()
    pool.flush()
    return speaker
  }
  function itinerary(hour:number){
    const places:import('../stories.js').Place[]=[...pieces??setPieceSites,...sketches]
    for(const s of stops){
      const p=s.cast[0]
      places.push({id:p.role,x:p.x,z:p.z,gate:{fromHour:s.from,toHour:s.to,
        seasons:s.season?[s.season]:s.seasons,weather:s.weather}})
    }
    for(const [i,[x,z]] of lawns.entries()){
      const id=programme(i,hour,visitSeed)
      if(id)places.push({id,x,z,gate:{}})
    }
    const stop=paths.platforms.find(p=>p.code==='H0102')
    if(stop?.s){
      const [x,,z]=stop.points[Math.floor(stop.points.length/2)]
      places.push({x,z,id:'sofa',gate:{fromHour:9,toHour:20}})
    }
    return places
  }
  return {group,update,itinerary,freeWindow:sunshine.windows,get rave(){return rave},
    /** Everybody in the encounters of the last frame. */
    cast:people.cast,
    /** What the scenes lit in the last frame. */
    lamps,
    dispose(){people.dispose();pool.dispose()}}
}
