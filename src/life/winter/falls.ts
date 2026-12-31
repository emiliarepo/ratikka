import * as T from 'three'
import {laden,SUNKEN} from '../../render/winter-day.js'
import {blowAt,wind} from '../../render/wind.js'
import {addressOf,awned,AWNING,shopsOf} from '../../town/buildings/shopfronts/model.js'
import {shoeOf} from '../../vehicles/shoe.js'
import {cellKey,type Tile} from '../../town/ground/spatial.js'
import type {Puffs} from './puffs.js'

export interface Standing {tile:Tile}
export interface Tram {uid:string|number;train:{group:T.Object3D};speed:number}
type Spot={x:number;y:number;z:number}
type Edge=Spot&{away:{x:number;z:number};wide:number}
interface Parts {
  puffs:Puffs
  /** The snow on the edges of the roofs nearby. */
  eaves:T.Object3D
  /** The shops of the city, as `fronts.json` lists them. */
  fronts:unknown
  ground:{surface(x:number,z:number,y?:number):{readonly y:number;readonly missing?:boolean};tiles:ReadonlyMap<string,Tile>}
}

/** Metres from the eye within which snow comes down, and seconds between two falls right after a snowfall. They are rare, or a street would crumble. */
const REACH=48,PAUSE=[24,70] as const
/** How hard it has to blow before a crown lets go, and seconds in which one tram shakes the wire once. */
const GUST=.42,SHAKE=26

/** Snow that does not stay: a veil out of a crown in a gust, lumps off the edge of a roof and powder from a wire below which a tram passes. */
export function createFalls({puffs,eaves,fronts,ground}:Parts,random:()=>number=Math.random){
  let due:number=PAUSE[0],shook=-Infinity
  const at=new T.Vector3()
  const near=(eye:Spot,x:number,z:number,most=REACH)=>(x-eye.x)**2+(z-eye.z)**2<most*most
  /** Powder that the wind draws out of a crown. It hangs in the air for seconds. */
  function veil(clock:number,{x,y,z}:Spot,wide:number,high:number,much:number){
    const {x:east,y:south}=wind.way.value,hard=1+2.2*blowAt(x,z)
    for(let i=0;i<much;i++){
      const a=random()*Math.PI*2,r=Math.sqrt(random())*wide
      puffs.add('powder',clock+random()*1.3,x+Math.cos(a)*r,y-random()*high,z+Math.sin(a)*r,east*hard+(random()-.5)*.5,-.55-random()*.5,south*hard+(random()-.5)*.5,2.6+random()*2,.3,1.1+random()*.9,.17+random()*.12)
    }
  }
  /** A lump breaks into a few pieces as it falls, with powder behind it. */
  function lump(clock:number,{x,y,z}:Spot,floor:number,away:{x:number;z:number},wide:number){
    const drop=Math.max(.5,y-floor),life=Math.sqrt(drop/4.9)
    for(let i=0;i<16;i++){
      const along=(random()-.5)*wide,late=random()*.35
      puffs.add('lump',clock+late,x-away.z*along,y,z+away.x*along,away.x*(.3+random()*.5),0,away.z*(.3+random()*.5),life,.1+random()*.16,.08,1)
      puffs.add('powder',clock+late+life*random(),x-away.z*along,y-drop*random(),z+away.x*along,away.x*.4,-.7,away.z*.4,1.2+random(),.15,.7,.2)
    }
    // It bursts on the pavement.
    for(let i=0;i<14;i++){
      const a=random()*Math.PI*2
      puffs.add('powder',clock+life+random()*.3,x+(random()-.5)*wide,floor+.1,z+(random()-.5)*wide,Math.cos(a)*1.3,.5*random(),Math.sin(a)*1.3,.9+random()*.8,.2,.9,.3)
    }
  }
  function crown(eye:Spot,tiles:readonly Tile[]){
    let found:Spot&{tall:number}|undefined,seen=0
    for(const {plants} of tiles)for(const [x,y,z,tall] of plants)
      if(tall>4&&near(eye,x,z)&&blowAt(x,z)>GUST&&random()*++seen<1)found={x,y,z,tall}
    return found
  }
  /** A place on the front bar of an awning in this street. */
  function cloth(eye:Spot,tile:Tile|undefined){
    let found:Edge|undefined,seen=0
    for(const b of tile?.buildings??[]){
      const address=addressOf(b)
      for(const {wall:[ax,az,bx,bz],shops} of shopsOf(fronts,tile!,b)){
        if(!near(eye,(ax+bx)/2,(az+bz)/2,REACH*1.5))continue
        const run=Math.hypot(bx-ax,bz-az),dx=(bx-ax)/run,dz=(bz-az)/run
        for(const shop of shops)if(awned(shop,address,true)){
          const x=ax+dx*shop.x-dz*AWNING.out,z=az+dz*shop.x+dx*AWNING.out
          if(near(eye,x,z)&&random()*++seen<1)found={x,y:shop.y+AWNING.high,z,away:{x:-dz,z:dx},wide:Math.min(shop.width*.7,1.8)}
        }
      }
    }
    return found
  }
  /** A place on the snow that hangs over the edge of a roof. */
  function eave(eye:Spot){
    let found:Edge|undefined,seen=0
    for(const mesh of eaves.children)if(mesh instanceof T.Mesh&&mesh.geometry instanceof T.BufferGeometry){
      const {position,normal}=mesh.geometry.attributes
      // Four points stand across each step of the lip, and the second one looks into the street.
      for(let n=0;n<12;n++){
        const i=Math.floor(random()*position.count/4)*4+1,x=position.getX(i),z=position.getZ(i)
        if(!near(eye,x,z)||random()*++seen>=1)continue
        const long=Math.hypot(normal.getX(i),normal.getZ(i))||1,away={x:normal.getX(i)/long,z:normal.getZ(i)/long}
        found={x:x+away.x*.1,y:position.getY(i),z:z+away.z*.1,away,wide:1.1}
      }
    }
    return found
  }
  return {
    /** One picture. */
    update(clock:number,seconds:number,eye:Spot,standing:Iterable<Standing>,trams:Iterable<Tram>){
      const load=(laden.value-SUNKEN)/(1-SUNKEN)
      if(!(seconds>0&&seconds<1)||load<.12)return
      if(clock-shook>SHAKE||clock<shook)for(const {train,speed} of trams){
        if(Math.abs(speed)<5)continue
        const p=shoeOf(train,at)
        if(!near(eye,p.x,p.z)||random()>seconds*.5)continue
        shook=clock
        for(let i=0;i<20;i++)puffs.add('powder',clock+random()*.5,p.x+(random()-.5)*2.4,p.y+.1,p.z+(random()-.5)*2.4,(random()-.5)*.4,-.8,(random()-.5)*.4,1.5+random(),.05,.4,.32*load+.08)
        break
      }
      due-=seconds*load
      if(due>0)return
      due=PAUSE[0]+random()*(PAUSE[1]-PAUSE[0])
      const tiles=[...standing].map(({tile})=>tile),tree=crown(eye,tiles),own=ground.tiles.get(cellKey(eye.x,eye.z)),roof=tree&&random()<.5?undefined:random()<.5?cloth(eye,own)??eave(eye):eave(eye)??cloth(eye,own)
      if(roof){
        const floor=ground.surface(roof.x,roof.z)
        if(!floor.missing&&floor.y<roof.y)lump(clock,roof,floor.y,roof.away,roof.wide)
      }
      else if(tree)veil(clock,{x:tree.x,y:tree.y+tree.tall*.85,z:tree.z},tree.tall*.2,tree.tall*.4,34)
    },
    veil,lump,
    /** For checks: the next fall comes now. */
    hurry(){due=0},
  }
}
