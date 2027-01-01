// The ground of a packed city as the game walks on it, with everything a player sees standing in the way.
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {Group,Mesh,Vector3,type Object3D} from 'three'
import {fittings,list,numbers,record} from '../waychecks/paths.mjs'
import {Ground,SIZE,cellKey,hydrate,localSurface,levelPaths,type Surface,type Tile} from '../../web/town/ground/spatial.js'
import {occupied} from '../../web/town/buildings/walls.js'
import {trackFinder} from '../../web/town/streets/signals/tracks.js'
import {validData as validSignals} from '../../web/travel/signals.js'
import {readBarriers} from '../../web/town/streets/roads/record.js'
import {PORTAL,readEnclosures} from '../../web/town/streets/fences/record.js'
import {fitBridges,section} from '../../web/town/bridges/index.js'
import {createPasilansilta} from '../../web/town/bridges/pasila/index.js'
import {replacedWays,createRedi} from '../../web/town/landmarks/redi/index.js'
import {createTripla} from '../../web/town/landmarks/tripla/index.js'
import {createHalli} from '../../web/town/landmarks/halli/index.js'
import {createSouth} from '../../web/town/landmarks/south.js'
import {createPiers} from '../../web/town/water/piers/index.js'
import {createTerminus} from '../../web/scene/central-station.js'
import {createRata} from '../../web/stations/rail/index.js'
import {eastShells} from '../../web/stations/metro/admission/masks.js'
import {openBed} from '../../web/stations/metro/itakeskus/open-bed.js'
import {siiliTerrainTile} from '../../web/stations/metro/siilitie/surface.js'
import {correctItisTrench,readReleasedTrench} from '../../web/stations/metro/itakeskus/trench-receipt.js'
import {stationShells} from '../../web/stations/metro/mellunmaki/street.js'
import {vuosaariWalks} from '../../web/stations/metro/vuosaari/game.js'
import type {MetroData} from '../../web/travel/metro/data.js'
import {cityReplacements} from '../../web/town/landmarks/replacements.js'
import {routesFrom,type Route} from '../../web/core/route.js'

export type Point=[x:number,y:number,z:number]
/** An upright face in plan: its two ends, and from which height to which it stands at each. */
export interface Fence {kind:'wall'|'railing'|'road barrier'|'quay railing'|'fence';id:string;a:[number,number];b:[number,number];low:[number,number];high:[number,number]}

export const tileOf=(x:number,z:number)=>cellKey(x,z)
const cell=8,bin=(x:number,z:number)=>Math.floor(x/cell)+65536*Math.floor(z/cell)

export class Fences{
  private readonly bins=new Map<number,Fence[]>()
  readonly all:Fence[]=[]
  add(f:Fence){
    this.all.push(f)
    const [x0,x1]=[f.a[0],f.b[0]].sort((p,q)=>p-q),[z0,z1]=[f.a[1],f.b[1]].sort((p,q)=>p-q)
    for(let i=Math.floor(x0/cell);i<=Math.floor(x1/cell);i++)for(let k=Math.floor(z0/cell);k<=Math.floor(z1/cell);k++){
      const key=i+65536*k,row=this.bins.get(key)
      if(row)row.push(f)
      else this.bins.set(key,[f])
    }
  }
  near(x:number,z:number){return this.bins.get(bin(x,z))}
  /** The first face that a body from `low` to `high` metres above its feet meets on the way from p to q. */
  crossed(p:Point,q:Point,low=.3,high=1.6){
    const seen=new Set([this.near(p[0],p[2]),this.near(q[0],q[2])]),dx=q[0]-p[0],dz=q[2]-p[2]
    for(const row of seen)for(const f of row??[]){
      const ex=f.b[0]-f.a[0],ez=f.b[1]-f.a[1],d=dx*ez-dz*ex
      if(Math.abs(d)<1e-9)continue
      const u=f.a[0]-p[0],v=f.a[1]-p[2],t=(u*ez-v*ex)/d,s=(u*dz-v*dx)/d
      if(t<0||t>1||s<0||s>1)continue
      const y=p[1]+(q[1]-p[1])*t
      if(f.low[0]+(f.low[1]-f.low[0])*s<y+high&&f.high[0]+(f.high[1]-f.high[0])*s>y+low)return f
    }
  }
}

const RAILING=1.04,PARAPET=.84
/** Everything thin that stands upright in a tile, from the same rows that the game draws. */
function fences(tile:Tile):Fences{
  const out=new Fences(),{quays,retaining,barriers,key}=tile as Tile&{quays?:unknown;retaining?:unknown;barriers?:unknown}
  for(const [n,row] of (list(retaining)?retaining:[]).entries()){
    if(!list(row)||!numbers(row[1]))continue
    const p=row[1],guard=Number(row[2])||0,id=`${key}/${n}`
    for(let i=0;i+7<p.length;i+=4){
      const a:[number,number]=[p[i],p[i+1]],b:[number,number]=[p[i+4],p[i+5]],top:[number,number]=[p[i+3],p[i+7]]
      out.add({kind:'wall',id,a,b,low:[p[i+2],p[i+6]],high:top})
      const up=guard>=2?PARAPET:RAILING
      if(guard)out.add({kind:'railing',id,a,b,low:top,high:[top[0]+up,top[1]+up]})
    }
  }
  for(const [n,row] of (list(quays)?quays:[]).entries()){
    if(!list(row)||!numbers(row[2])||!numbers(row[3])||!row[4])continue
    const [a,b]=[row[2],row[3]]
    out.add({kind:'quay railing',id:`${key}/q${n}`,a:[a[0],a[2]],b:[b[0],b[2]],low:[a[1],b[1]],high:[a[1]+RAILING,b[1]+RAILING]})
  }
  for(const [n,row] of readBarriers(barriers).entries())for(let i=1;i<row.points.length;i++){
    const at=(p:readonly [number,number,number?]):[number,number,number]=>[tile.x+p[0],p[2]??localSurface(tile,tile.x+p[0],tile.z+p[1]).y,tile.z+p[1]]
    const a=at(row.points[i-1]),b=at(row.points[i])
    out.add({kind:'road barrier',id:`${key}/b${n}`,a:[a[0],a[2]],b:[b[0],b[2]],low:[a[1],b[1]],high:[a[1]+row.height,b[1]+row.height]})
  }
  for(const [n,row] of readEnclosures(tile).entries())if(row.kind&&row.kind!==PORTAL)for(let i=1;i<row.points.length;i++){
    const [a,b]=[row.points[i-1],row.points[i]],low:[number,number]=[localSurface(tile,...a).y,localSurface(tile,...b).y]
    out.add({kind:'fence',id:`${key}/f${n}`,a,b,low,high:[low[0]+row.height,low[1]+row.height]})
  }
  return out
}

/** Signs and boards draw text on a canvas. What they draw does not matter here. */
export function fakeCanvas(){
  const pen:object=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:1}):key==='getImageData'?(_x:number,_y:number,w:number,h:number)=>({data:new Uint8ClampedArray(4*w*h)}):
    key==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(4*w*h)}):
    String(key).includes('Gradient')||key==='createPattern'?()=>({addColorStop(){}}):()=>undefined,set:()=>true})
  const canvas=()=>({getContext:()=>pen,width:1,height:1,style:{},toDataURL:()=>''})
  Object.assign(globalThis,{document:{createElement:canvas,createElementNS:canvas},OffscreenCanvas:function(){return canvas()}})
}

const siiliTiles=new Set(['28_-21','28_-22'])
export class World{
  readonly routes:Record<string,Route>
  readonly paths:Record<string,unknown>
  readonly ground:Ground
  readonly own:Set<string>
  private readonly trams:ReturnType<typeof trackFinder>
  private readonly rata:ReturnType<typeof createRata>
  /** The cutting of the Metro that the game fits to a few tiles west of Itäkeskus. */
  private readonly trench?:ReturnType<typeof readReleasedTrench>
  private readonly trunk:MetroData['directions']=[]
  /** Station models, drawn by the game itself. */
  readonly models:Object3D[]=[]
  /** Parts of the game that could not be built here, so that a report can say what it left out. */
  readonly missing:string[]=[]
  /** Tiles that the game cannot open, with the reason, and those that it can. */
  readonly broken=new Map<string,string>()
  readonly opened=new Set<string>()
  private readonly outlines=new WeakMap<Tile,{id:string;one:Pick<Tile,'walls'>;box:number[]}[]>()
  private readonly fenced=new Map<string,Fences>()
  constructor(readonly city:string,private readonly room=60){
    fakeCanvas()
    const read=(name:string)=>this.read(name)
    let paths=read('paths.rc') as Record<string,unknown>
    const rows=paths.crossings
    if(!list(rows))throw Error('Missing crossings')
    const piers=existsSync(join(city,'piers.rc'))?read('piers.rc'):undefined
    // The same decks as src/scene/city.ts, which draws some of them from models of its own.
    paths={...paths,crossings:rows.filter(d=>record(d)&&!(piers&&d.way==='w1032714874')&&!(paths.pasila&&replacedWays.includes(String(d.way))))}
    this.routes=routesFrom(paths)
    const signals=existsSync(join(city,'signals.rc'))?read('signals.rc'):undefined
    if(signals!==undefined&&!validSignals(signals))throw Error('Invalid tram signals')
    this.trams=trackFinder(this.routes,SIZE,signals?.heads)
    paths.bridges=fitBridges(fittings(paths).bridges,this.routes)
    if(!levelPaths(paths))throw Error('Invalid paths')
    const world=this
    this.ground=new class extends Ground{
      override surface(x:number,z:number,y=NaN):Surface{world.tile(x,z);return super.surface(x,z,y)}
    }(read('city.json'),paths,section)
    this.paths=paths
    const {ground}=this
    const model=<R,>(name:string,build:()=>R):R|undefined=>{
      try{return build()}catch(error){this.missing.push(name+': '+String(error).slice(0,120))}
    }
    if(piers)ground.piers=model('piers',()=>createPiers(piers))
    const rata=model('railway stations',()=>createRata(paths as Parameters<typeof createRata>[0],true))
    ground.halli=model('Hakaniemi hall',()=>createHalli())
    ground.terminus=model('Helsinki station',()=>createTerminus(paths.yard as Parameters<typeof createTerminus>[0],0,true))
    model('southern landmarks',()=>createSouth(new Group(),ground,0,true,paths.vanhahalli))
    if(paths.pasila){
      ground.pasila=model('Pasilansilta',()=>createPasilansilta(paths as Parameters<typeof createPasilansilta>[0],undefined,rata?.openPasila))??undefined
      ground.rata=rata??undefined
      ground.redi=model('Redi',()=>createRedi(false,new Set(),true))
      ground.tripla=model('Tripla',()=>createTripla((paths.pasila as {rows:Parameters<typeof createTripla>[0]}).rows,'solids',rata?.openPasila))
    }
    if(rata)this.models.push(rata.group)
    this.rata=rata??null
    this.own=new Set([...cityReplacements(!!this.routes['15-0']),...rata?.shells??[]])
    const has=(name:string)=>existsSync(join(city,name))
    if(has('trunk/metro-world.rc')){
      for(const id of [...eastShells,...[...stationShells.values()].flat()])this.own.add(id)
      this.trunk=(read('trunk/metro.rc') as MetroData).directions
      const {core}=read('trunk/metro-world.rc') as {core:{sections:{trench:unknown}}},files=read('trunk/release.json') as Record<string,string>
      this.trench=model('Itäkeskus cutting',()=>readReleasedTrench(core.sections.trench,files))
    }
    if(has('vuosaari.json')){
      const {stations}=read('vuosaari.json') as MetroData
      for(const {replaces} of model('Vuosaari stations',()=>vuosaariWalks(stations.slice(1)))?.mapped.values()??[])for(const id of replaces??[])this.own.add(id)
    }
  }
  read(name:string):unknown{
    const data=readFileSync(join(this.city,name))
    return JSON.parse((data[0]===31&&data[1]===139?gunzipSync(data):data).toString())
  }
  tile(x:number,z:number):Tile|undefined{
    const key=cellKey(x,z),{tiles,keys}=this.ground
    if(!keys.has(key)||this.broken.has(key))return
    let tile=tiles.get(key)
    if(!tile){
      const [i,k]=key.split('_').map(Number)
      try{tile=hydrate(this.read('tiles/'+key+'.rc'),false,this.trams(i*SIZE,k*SIZE))}catch(error){
        // The game cannot open it either. Go on without it, so that one bad tile does not hide the rest.
        this.broken.set(key,error instanceof Error?error.message:String(error))
        return
      }
      this.opened.add(key)
      // The game takes away what stands on platforms, stairs and passages when it loads a tile, as in src/scene/city.ts.
      for(const id of this.rata?.inTheWay(tile as Parameters<NonNullable<typeof this.rata>['inTheWay']>[0])??[])this.own.add(id)
      if(this.trench)tile=siiliTiles.has(key)?siiliTerrainTile(tile):openBed(correctItisTrench(tile,this.trench),this.trunk)
      const rata=this.rata,roofs=rata?.roofs
      if(rata)tile.plants=tile.plants.filter(p=>rata.keepPlant(p as unknown as Parameters<typeof rata.keepPlant>[0]))
      if(roofs&&tile.walls)tile.walls=tile.walls.filter(row=>!roofs.has(row[0]))
      const oldest=tiles.keys().next()
      if(tiles.size>=this.room&&!oldest.done){tiles.delete(oldest.value);this.fenced.delete(oldest.value)}
      tiles.set(key,tile)
    }
    return tile
  }
  fences(x:number,z:number){
    const tile=this.tile(x,z)
    if(!tile)return
    let out=this.fenced.get(tile.key)
    if(!out)this.fenced.set(tile.key,out=fences(tile))
    return out
  }
  /** Height of the bare ground, without decks and floors. */
  bare(x:number,z:number){
    const tile=this.tile(x,z)
    return tile?localSurface(tile,x,z).y:NaN
  }
  /** What stops somebody at a place that the game calls blocked. */
  outline(x:number,z:number){
    const tile=this.tile(x,z)
    if(!tile)return
    let rows=this.outlines.get(tile)
    if(!rows)this.outlines.set(tile,rows=(tile.walls??[]).map(row=>{
      const ring=row[1][0],xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1])
      return {id:row[0],one:{walls:[row]},box:[Math.min(...xs)-.4,Math.max(...xs)+.4,Math.min(...zs)-.4,Math.max(...zs)+.4]}
    }))
    // The body has a width, so its middle may still be a hand's breadth outside.
    for(const [u,v] of [[0,0],[-.35,0],[.35,0],[0,-.35],[0,.35]]){
      const a=x+u,b=z+v,id=rows.find(({box,one})=>a>box[0]&&a<box[1]&&b>box[2]&&b<box[3]&&occupied(one,a,b))?.id
      if(id!==undefined)return id
    }
  }
}

/** World coordinates of every triangle below a model, nine numbers each. */
export function triangles(root:Object3D,each:(name:string,corners:Float64Array)=>void){
  root.updateMatrixWorld(true)
  const v=new Vector3()
  root.traverse(o=>{
    if(!(o instanceof Mesh)||'isInstancedMesh' in o)return
    const {position}=o.geometry.attributes,index=o.geometry.index
    if(!position)return
    const out=new Float64Array((index?.count??position.count)*3)
    for(let i=0;i<out.length/3;i++)v.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(o.matrixWorld).toArray(out,3*i)
    each(o.name||o.parent?.name||'model',out)
  })
}
