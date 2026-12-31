import {inventoryRevision} from '../travel/city-bikes.js'
import {createRacks} from '../life/people/racks.js'
import * as T from 'three'
import {bikesOut,gritOut,iceCream,polesOut,sledgesOut,terraceOut,typical,type Day} from '../core/calendar.js'
import type {SeasonOfDay} from '../core/season.js'
import {pavementBudget} from '../render/levels.js'
import {genericParts} from '../town/landmarks/replacements.js'
import {paint} from '../render/mesh.js'
import {contactShade} from '../render/dress.js'
import {boardOf,boards,plantOf,plants} from '../town/streets/clutter/greens.js'
import {createDisplays} from '../town/streets/displays.js'
import {clutter} from '../town/streets/clutter/index.js'
import {frontage,pavementSites,flat,footprintOf,putOut,sizes,type Piece,type Site,type Stop} from '../town/buildings/shopfronts/pavement.js'
import {wares} from '../town/buildings/shopfronts/wares.js'
import type {Solid,Solids} from '../town/ground/solids.js'
import type {Tile} from '../town/ground/spatial.js'
import type {SkyUniforms} from '../render/weather.js'
import type {CityView} from './city.js'
import type {Markets} from './market.js'

// Under snow nobody sees what lies on the ground, and the tables are packed away.
const buried=new Set<Piece>(['fallen','gum','stain','scraps'])
/** Metres from the eye within which somebody may ask what stands there. */
const HEARD=16
/** Marks too faint or too small for the picture of a phone. */
const faint=new Set<Piece>(['gum','stain','scraps'])
const heights:Partial<Record<Piece,number>>={rail:1.44,cage:1.72,cabinet:1.18,scooter:1.1,notes:.5,grit:.7,crate:.7,sacks:.7,fallen:.4,pole:1.5,sledge:.9}
const looks:Partial<Record<Piece,readonly number[]>>={
  scooter:[0xffffff,0x9fd6cf,0xf0a878,0xb9c4e8],bike:[0x9c4a34,0x4a7274,0x4a5d7a,0x3a4346,0xd8d4c4,0x43573a,0xb8923f],
  sledge:[0xc8281e,0xc8281e,0x2456a8,0xe0a21c],board:[0xffffff,0xeee6da,0xd6d1ca],rail:[0xffffff,0xd9d3cb],crate:[0xffffff,0xddd2c4]}
const plain=[0xffffff,0xe9e6df,0xd5d6d3] as const
const looksOf=(kind:Piece)=>looks[kind==='fallen'?'scooter':kind]??plain

/** One pool around the eye, shared by every tile and both sides of the street. */
export function pavement(city:CityView,stops:readonly Stop[],sky:Pick<SkyUniforms,'t'>,solids?:Solids,market?:Markets){
  const group=new T.Group(),material=paint(),batches=new Map<string,ReturnType<typeof wares>>()
  const racks=createRacks(group,material,city.ground)
  const wear=paint({transparent:true,opacity:.18,depthWrite:false})
  group.name='Jalkakäytävä'
  if(market)group.add(market.group)
  city.layers.objects.add(group)
  const cache=new WeakMap<Tile,Site[]>(),matrix=new T.Matrix4(),scale=new T.Vector3(),tint=new T.Color()
  // Everything that stands touches the ground somewhere, and one draw shows where.
  const plane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  plane.setAttribute('color',new T.Float32BufferAttribute([0,0,.6,1,0,.6,0,1,.6,1,1,.6],3))
  const shade=new T.InstancedMesh(plane,contactShade(),pavementBudget.full.count)
  shade.name='Pavement contact shadows'
  group.add(shade)
  function* things(tile:Tile,hidden:ReadonlySet<unknown>){
    // Use the same walls as the shop windows. Landmark shells
    // suppress the original display and its pavement goods together.
    const rows=frontage(genericParts(tile,city.replacements),city.buildings.fronts,hidden)
    const walls=yield* pavementSites(tile,rows,stops,city.banks.clearOfTracks,city.buildings.entrances.get(tile))
    return [...walls,...yield* clutter(tile,walls,stops,city.banks.clearOfTracks)]
  }
  const jobs=new WeakMap<Tile,ReturnType<typeof things>>()
  const last=new T.Vector3(),clip=new T.Frustum(),bounds=new T.Sphere()
  let stock=-1,pending=false,field=0,driving=false,compact=city.mobile
  let x=Infinity,z=Infinity,change=-1,winter=false,dated='',time='',quarter=-1,wet=false,clock=NaN
  /** What the shops have out just now. */
  const stands=new WeakMap<Site,boolean>()
  const displays=createDisplays(group,sky,()=>{pending=true})
  /** What stands near enough to be heard. */
  const standing:Site[]=[]
  const update=(camera:T.Camera,forward:T.Vector3,season:string,hour:number,rain:boolean,snow:boolean,cab:boolean,snowing=snow,day:Day=typical(season as SeasonOfDay))=>{
    // The pool only has to look again when something of this comes or goes.
    const bikes=bikesOut(day),grit=gritOut(day),poles=polesOut(day),sledges=sledgesOut(day),ices=iceCream(day),tables=[0,.2,.4,.6,.8].map(one=>terraceOut(day,one)).join()+Math.round(day.mean)
    const now=[bikes,grit,poles,sledges,ices,tables].join()
    const eye=camera.position,width=camera.projectionMatrix.elements[0]
    if(stock===inventoryRevision&&!pending&&quarter===Math.floor(hour*4)&&driving===cab&&compact===city.mobile&&field===width&&last.dot(forward)>.999&&(eye.x-x)**2+(eye.z-z)**2<1&&change===city.changed&&wet===(rain||snowing)&&winter===snow&&time===season&&dated===now)return
    dated=now
    // Somebody who has only just come here, or to another hour or season, finds everything in its place.
    const jump=(eye.x-x)**2+(eye.z-z)**2>60**2||!(Math.abs(hour-clock)<.3)||time!==season
    clock=hour
    wet=rain||snowing
    stock=inventoryRevision
    quarter=Math.floor(hour*4)
    x=eye.x;z=eye.z;change=city.changed;winter=snow;time=season
    field=width;driving=cab;compact=city.mobile
    last.copy(forward)
    clip.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    pending=false
    // A tile can have hundreds of addresses. Prepare distant walls over
    // several frames. Finish the immediate walking area after a jump.
    const until=performance.now()+1
    const {count:limit,marks,reach,cab:small}=compact?pavementBudget.compact:pavementBudget.full
    const focal=camera.projectionMatrix.elements[5]*.5
    const distance=(s:Site)=>(s.x-x)**2+(s.z-z)**2
    const visible:Site[]=[],bodies:Solid[]=[]
    const plant=(s:Site)=>plantOf(s.seed,season,compact)
    const terrace=(s:Site)=>terraceOut(day,s.seed%997/997)
    const seen=(s:Site)=>!(s.kind==='table'&&(snow||terrace(s)==='none')||s.kind==='grit'&&!grit||s.kind==='pole'&&!poles||s.kind==='sledge'&&!(sledges&&snow)||snow&&buried.has(s.kind)||compact&&faint.has(s.kind)||s.kind==='pot'&&!plant(s))
    for(const {tile,props,level,hidden} of city.active.values()){
      if(!props||level>1)continue
      const gap=Math.max(Math.abs(x-tile.x-96),Math.abs(z-tile.z-96))-96
      if(gap>reach)continue
      let items=cache.get(tile)
      if(!items){
        let job=jobs.get(tile)
        if(!job){
          job=things(tile,hidden)
          jobs.set(tile,job)
        }
        while(gap<18||performance.now()<until){
          const step=job.next()
          if(step.done){items=step.value;break}
        }
        if(!items){pending=true;continue}
        jobs.delete(tile)
        cache.set(tile,items)
      }
      for(const s of items)if(distance(s)<reach*reach&&seen(s))visible.push(s)
    }
    visible.sort((a,b)=>distance(a)-distance(b))
    const rows=[visible.filter(s=>!flat.has(s.kind)),visible.filter(s=>flat.has(s.kind))]
    for(const mesh of batches.values())mesh.count=0
    displays.begin()
    shade.count=standing.length=0
    for(const [row,most] of [[rows[0],limit],[rows[1],marks]] as const){
      const far=row.length>most?Math.sqrt(distance(row[most])):reach
      for(const site of row.slice(0,most)){
        const {kind,tx,tz,x,y,z,turn=0,rise=0,fall=0}=site
        const size=kind==='pot'?.72+site.seed%5*.07:1
        const d=Math.sqrt(distance(site))
        const low=flat.has(kind)&&kind!=='notes'
        // The pavement is nearly edge-on in the cab. The desk and sill
        // hide most of the closest ground, where a flat mark could read.
        const height=low?.2:heights[kind]??1
        const end=Math.min(far,low?26:kind==='notes'?42:reach,cab?height*focal/small:Infinity)
        const fade=size*(1-T.MathUtils.smoothstep(d,end*.78,end))
        if(fade<.01)continue
        // Looking away must not remove a solid. Allow for the next metre
        // of travel and the turn between two updates of the instance buffers.
        bounds.center.set(x,y+.5,z)
        bounds.radius=3+d*.055
        const inView=clip.intersectsSphere(bounds),wanted=putOut(site,hour,rain,snowing,snow)
        // Nobody sees a shop take its things in or put them out.
        if(jump||!inView||!stands.has(site))stands.set(site,wanted)
        if(!stands.get(site)){displays.gone(site);continue}
        const body=footprintOf(site,fade)
        if(body)bodies.push(body)
        if(d<HEARD&&!low)standing.push(site)
        if(!inView)continue
        // A post keeps its width, so what is stuck on it does too.
        const grow=kind==='notes'?1:fade
        matrix.makeRotationY(-Math.atan2(tz,tx)-turn)
        if(body&&d<30){
          const [w,deep]=sizes[kind]
          matrix.scale(scale.set(2.3*w*fade,1,1.5*deep*fade)).setPosition(x,y+.012,z)
          shade.setMatrixAt(shade.count++,matrix)
          matrix.makeRotationY(-Math.atan2(tz,tx)-turn)
        }
        matrix.scale(scale.setScalar(grow)).setPosition(x,y,z)
        if(displays.show(site,kind==='board'&&!ices?'winter':season,matrix,d,fade>size*.99,kind==='table'&&terrace(site)==='blankets'))continue
        const grows=kind==='pot'?plant(site):undefined,written=kind==='board'?boardOf(site.seed,ices?season:'winter',compact,site.shop):undefined
        const own=grows??written,look=own?kind+own+compact:kind
        let mesh=batches.get(look)
        if(!mesh){
          mesh=wares(kind,Math.max(pavementBudget.full.count,pavementBudget.full.marks),kind==='scuff'||kind==='joint'||kind==='stain'?wear:material,
            grows?plants(compact)[grows]:written&&boards(compact)[written])
          mesh.castShadow=!compact&&!flat.has(kind)
          batches.set(look,mesh)
          group.add(mesh)
        }
        // Lay a mark on the slope of the pavement.
        matrix.elements[1]=rise*grow
        matrix.elements[9]=fall*grow
        const shades=looksOf(kind)
        mesh.setColorAt(mesh.count,tint.setHex(shades[site.seed%shades.length]))
        mesh.setMatrixAt(mesh.count++,matrix)
      }
    }
    for(const mesh of [...batches.values(),shade]){
      mesh.visible=mesh.count>0
      if(!mesh.visible)continue
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
      mesh.computeBoundingSphere()
    }
    displays.end()
    racks(eye,reach,bodies,compact,bikes)
    if(market?.update(eye,clip,season,hour,rain,bodies,compact))pending=true
    solids?.furnish(bodies)
  }
  /** What stands on the pavements and can carry snow. */
  return Object.assign(update,{standing:standing as readonly Site[],get snowy(){return displays.snowy}})
}
