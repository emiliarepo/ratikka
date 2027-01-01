import type {PolishedHall} from '../../render/rainlight/reflection.js'
import {packCopies,plainPiece} from '../../render/packed.js'
import {initialLevel} from '../../render/levels.js'
import {lightPlatforms,platformPaint} from '../../render/platform-light.js'
import {NEED,works} from '../../core/works.js'
import {centralHall} from './central-hall.js'
import {centralPassage} from './central-passage.js'
import {centralCuts} from './central-tunnel-plan.js'
import {pasila,pasilaOpening,pasilaPlatforms,insidePasilaRamp} from './pasila.js'
import {haaga,haagaRoofs} from './haaga.js'
import {atVehkala,northIsland,northOpenings,northVantaa,stations,vehkalaBands} from './north-vantaa.js'
import {helsinki} from './helsinki.js'
import {depot} from './depot.js'
import {equipment} from './equipment.js'
import type {Sky} from '../../render/weather.js'
import {mainLineBands,northMain,northPlatform,northMainRoofs} from './north-main.js'
import {puistola} from './puistola.js'
import {glassRoof} from './coast-parts.js'
import {atHiekkaharju,brickLines,hiekkaBands,hiekkaharju} from './hiekkaharju.js'
import {fitEdges,plainSides} from '../../town/track/platform.js'
import {platformsBeside,trackBands} from './platform-edge.js'
import {clearance,deckFloor} from './coast-clearance.js'
import {coastSteps,coastClearance,coastHouses,coastIslands,type Hole} from './coast.js'
import {joinIslands,mainLine,mainLineRoofs,islandOpenings,islandPaving,mainCanopy} from './main-line.js'
import {stationLifts} from './station-lifts.js'
import {westVantaa,islands as westIslands} from './west-vantaa.js'
import {myyrmaki,myyrmakiData,type Myyrmaki} from './myyrmaki.js'
import {dixi,dixiData,type Dixi} from './dixi.js'
import {dixiPaving} from './dixi-hall.js'
import {TileSheets} from './passages.js'
import {frame} from './station-frame.js'
import {fitTerminal} from './airport-halls.js'
import type {Tile} from '../../town/ground/spatial.js'
import {heightOn,openPlatform,sinkGround,type GroundTile} from './platform-ground.js'
import {entrances} from './airport-plan.js'
import {airportPortals,airportTunnel,mouthFace,shortCut,tubeSections,type AirportTunnel} from './airport.js'
import {kivisto,kivistoBands} from './kivisto.js'
import {malminkartano} from './malminkartano.js'
import {railLift,liftData,type Lift} from './lift.js'
import {accessData,accessDeck,bridgeEnd,deckAt,slab,stairOpenings,type Access} from './access.js'
import {entranceSigns,openWays} from './entrances.js'
import {atLeinela,leinela,leinelaBands} from './leinela.js'
import {plainFloor} from './slabs.js'
import {atKoivukyla,koivukylaBands,koivukylaRoof} from './koivukyla.js'
import {huopalahti,malmi,platformRoof,rekola,vantaankoski,type Look} from './platform-roofs.js'
import {atTapanila,tapanilaBands,tapanilaRoof} from './tapanila.js'
import {atIlmala,ilmala,ilmalaHouses,ilmalaLower} from './ilmala.js'
import {platformRamps} from './ramps.js'
import {stairwell,tiled,wellData,wellHole,type Well} from './stairwell.js'
import {SOAKS} from '../../render/soak.js'
import {depthMark,inRain,underSky,type Depth} from './exposure.js'
import {BoxGeometry,Color,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,BufferAttribute,Float32BufferAttribute,ShapeUtils,Vector2,Vector3,type Group,type Object3D,type BufferGeometry,MeshLambertMaterial,type Material,type Sphere} from 'three'
import {shelter,underCanopy,type Canopy} from './canopy.js'
import {advertCases,posterLight} from './advert-cases.js'
import {Batch,group,paint,xyz,lerp3,type LinePose,type Point} from '../../render/mesh.js'
import {StationBatch} from './station-batch.js'
import {woodRoofs,type WoodRoof} from './wood-roof.js'
import {jointsAlong,poseAt,tangent,turnoutPlan,type Plan,type Joint,type MappedLine,type Track} from './turnouts.js'
import {heavy,hash,Trackbed,type Knock} from '../../core/trackbed.js'
import {layStones,PRINT,railMark,railPaint,sleeperPaint,sleeperShape,steelRail,stoneBed,stonePrint,weeds,type Lay,type RailMark} from './bed.js'
import {NearTrack,type Length} from './near-track.js'
import {atPlatform,belowGlass,withYard,yardOf,yardStones} from './central-yard.js'
import {drawJoint,plainRail,tie,type Tie} from './switch-rails.js'
import {roomLight} from '../../render/room-light.js'
import {furnish,openLamps} from './platform-fittings.js'
import {signedBerths,type Berth} from './berths.js'
import type {Departures} from './departures.js'
import type {Lamp} from '../../render/optics/lamps.js'
import {Points} from '../../core/survey.js'
import {underDecks} from '../../core/decks.js'
import {eyeAt,depthUnder,tunnelSight} from '../../core/tunnel-sight.js'
import {finite,list,numbers,record} from '../../core/rc.js'
import {finish,fitCuts,levelFaces,plainCuts,reaches,type Cut,type Fit,type HeightTile,type Work} from './ground-cuts.js'

type Line={points:Point[],depot?:boolean,electrified?:boolean}
type Switch=[x:number,y:number,z:number,tx:number,ty:number,tz:number]
type Portal={z:number,y:number,posts:number[],tracks:number[]}
type Axis=[x:number,z:number][]
type Pier=[x:number,y:number,z:number,top:number]
type Span={points:Point[],road:number,direction?:Axis[number],axes?:Axis[],thickness:number,piers?:Pier[]}
type Island={points:Point[],ids:string[],canopy?:Canopy,roofs?:Canopy[],wells?:Well[],shafts?:Hole[],coast?:true,paved?:true,plain?:readonly number[],seams?:number[],faces?:number[][]}
type Bore={points:Point[],width:number}
type RataData={tunnels?:Bore[],equipment?:unknown,depotScene?:unknown,myyrmaki?:Myyrmaki,dixi?:Dixi,dixiFlights?:Access[],
  /** The map has opened the northern underpass of Tikkurila as far as Ratatie. */
  dixiWest?:boolean,airportTunnel?:AirportTunnel,kivisto?:Point[][],rockStation?:[Point,Point],lift?:Lift,access?:Access[],lines:Line[],points:Switch[],portals:Portal[],spans:Span[],islands:Island[],footbridge:Point[]}
type Segment={a:LinePose,b:LinePose,n:number,track:Track,s:number,depot?:boolean,electrified?:boolean,yard?:boolean,next:number}
type Eye={x:number,z:number}
type RailMesh=Mesh<BufferGeometry,MeshLambertMaterial> & {userData:{dispose:()=>void}}
/** The points `from` to `to` of a track, each with the length that ends there. Lengths on the way are worked out when they are drawn. */
type Run=Pick<Segment,'track'|'next'|'depot'|'electrified'|'yard'>&{from:number,to:number}
type Section={runs:Run[],joints:Joint[],portals:Portal[],marks:(RailMark&{pose:LinePose})[],lengths?:Length[],steel?:Mesh<BufferGeometry,Material>&{userData:{dispose:()=>void}}|null,
  x0:number,x1:number,z0:number,z1:number,sphere?:Sphere|null,deep?:boolean,approx?:{center:Eye,radius:number},
  bed?:Mesh<BufferGeometry,Material>&{userData:{dispose:()=>void}}|null,distant?:RailMesh|null,near?:RailMesh|null,
  /** Its sleepers and close rails lie there. `near` can be empty even then, as in a yard without weeds and wires of its own. */
  laid?:boolean,work?:Work<void>,sleepers?:ReturnType<typeof sleepers>|null}

function rows<T>(value:unknown,read:(row:unknown)=>row is T,min=0):value is T[]{
  if(!list(value)||value.length<min)return false
  for(const entry of value)if(!read(entry))return false
  return true
}
function point(value:unknown):value is Point{return numbers(value)&&value.length===3}
function pair(value:unknown):value is Axis[number]{return numbers(value)&&value.length===2}
function pier(value:unknown):value is Pier{return numbers(value)&&value.length===4}
function turnout(value:unknown):value is Switch{return numbers(value)&&value.length===6}
function line(value:unknown):value is Line{
  return record(value)&&rows(value.points,point,2)&&(value.depot===undefined||typeof value.depot==='boolean')&&(value.electrified===undefined||typeof value.electrified==='boolean')
}
function mast(value:unknown):value is Portal{
  return record(value)&&finite(value.z)&&finite(value.y)&&numbers(value.posts)&&value.posts.length>0&&numbers(value.tracks)
}
function deck(value:unknown):value is Span{
  return record(value)&&rows(value.points,point,4)&&finite(value.thickness)&&finite(value.road)&&
    (value.direction===undefined||pair(value.direction))&&
    (value.axes===undefined||rows(value.axes,(axis):axis is Axis=>rows(axis,pair,2)))&&
    (value.piers===undefined||rows(value.piers,pier))
}
function canopy(roof:unknown):roof is Canopy{
  return record(roof)&&typeof roof.id==='string'&&typeof roof.name==='string'&&
    finite(roof.width)&&roof.width>0&&rows(roof.axis,point,2)&&roof.axis.length===2&&length(roof.axis[0],roof.axis[1])>10
}
function island(value:unknown):value is Island{
  if(!record(value))return false
  if(value.canopy!==undefined&&!canopy(value.canopy)||value.roofs!==undefined&&!rows(value.roofs,canopy))return false
  if(value.wells!==undefined&&!rows(value.wells,wellData))return false
  if(!rows(value.points,point,4))return false
  const n=value.points.length-1
  if(value.faces!==undefined&&!rows(value.faces,(face):face is number[]=>numbers(face)&&face.length===3&&
    face.every(i=>Number.isInteger(i)&&i>=0&&i<n),1))return false
  return (value.seams===undefined||numbers(value.seams))&&rows(value.ids,(id):id is string=>typeof id==='string',1)
}
function tunnel(value:unknown):value is AirportTunnel{
  return record(value)&&rows(value.tubes,(path):path is Point[]=>rows(path,point,2))&&value.tubes.length===6&&
    rows(value.airport,point,2)&&rows(value.aviapolis,point,2)
}
function bore(value:unknown):value is Bore{
  return record(value)&&rows(value.points,point,2)&&finite(value.width)&&value.width>2
}
function rataData(value:unknown):value is RataData{
  return record(value)&&(value.tunnels===undefined||rows(value.tunnels,bore))&&(value.myyrmaki===undefined||myyrmakiData(value.myyrmaki))&&
    (value.dixi===undefined||dixiData(value.dixi)&&rows(value.dixiFlights,accessData,3))&&(value.airportTunnel===undefined||tunnel(value.airportTunnel))&&(value.kivisto===undefined||
    rows(value.kivisto,(path):path is Point[]=>rows(path,point,2))&&value.kivisto.length===2)&&
    (value.rockStation===undefined||
    rows(value.rockStation,point,2)&&value.rockStation.length===2&&length(value.rockStation[0],value.rockStation[1])>1)&&
    (value.lift===undefined||liftData(value.lift))&&(value.access===undefined||rows(value.access,accessData))&&rows(value.lines,line)&&rows(value.points,turnout)&&rows(value.portals,mast)&&
    rows(value.spans,deck)&&rows(value.islands,island)&&rows(value.footbridge,point,2)
}

/** The paths of the timetable trains. */
function trainPaths(routes:unknown){
  const found:Point[][]=[]
  if(record(routes))for(const route of Object.values(routes))
    if(record(route)&&route.vehicle==='sm5'&&rows(route.points,point))found.push(route.points)
  return found
}

/** Only Ultra draws every stone. The level is known only after all files are read. */
const fine=()=>initialLevel.passes===3
const iron=0x59483f,head=0xc6c4bd,steel=0x40585c,stone=0x99958c
const lift=([x,y,z]:Point,h:number):Point=>[x,y+h,z]
const length=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
function pose(p:Point,a:Point,b:Point):LinePose{
  const n=length(a,b)||1
  return {x:p[0],y:p[1],z:p[2],tx:(b[0]-a[0])/n,tz:(b[2]-a[2])/n}
}

function* lay(track:Track,lines:readonly MappedLine[],section:(x:number,z:number)=>Section):Work<void>{
  const {p,s,source}=track
  let next=.31,run:Run|undefined
  for(let i=1;i<p.length;i++){
    const n=s[i]-s[i-1]
    if(n<.001)continue
    const [ax,,az]=p[i-1],[bx,,bz]=p[i]
    const row=section((ax+bx)/2,(az+bz)/2),{depot,electrified,yard}=lines[source[i-1]]
    if(run&&row.runs.at(-1)===run&&run.depot===depot&&run.electrified===electrified&&run.yard===yard)run.to=i
    else row.runs.push(run={track,from:i,to:i,next,depot,electrified,yard})
    row.x0=Math.min(row.x0,ax,bx)
    row.x1=Math.max(row.x1,ax,bx)
    row.z0=Math.min(row.z0,az,bz)
    row.z1=Math.max(row.z1,az,bz)
    next=sleeperAfter(next,n)
    if(!(i&63))yield
  }
}
/** Keep sleeper spacing continuous across the 144 m section boundaries. */
function sleeperAfter(next:number,n:number){
  while(next<n)next+=.65
  return next-n
}
/** Whether all of a section lies under the ground. */
function deepDown(row:Section,sight:Pick<ReturnType<typeof tunnelSight>,'within'>){
  for(const {a} of segments(row))if(!sight.within(a))return false
  return true
}
/** Every length of track in a section. */
function* segments({runs}:Section):Generator<Segment,void>{
  for(const {track,from,to,depot,electrified,yard,...run} of runs){
    const {p,s}=track
    const frame=(i:number):LinePose=>{
      const [tx,tz]=tangent(p,i),[x,y,z]=p[i]
      return {x,y,z,tx,tz}
    }
    let {next}=run,a=frame(from-1)
    for(let i=from;i<=to;i++){
      const b=frame(i),n=s[i]-s[i-1]
      if(n>=.001){
        yield {a,b,n,track,s:s[i-1],depot,next,electrified,yard}
        next=sleeperAfter(next,n)
      }
      a=b
    }
  }
}

// Build the ballast and the distant rails separately from the masts, sleepers
// and close rails. The latter account for most of the yard's geometry.
function ballast(row:Section,root:Group,gravel:Material,mat:MeshLambertMaterial,oil:(x:number,z:number)=>number,depth:Depth){
  const base=new Batch(),far=new Batch(),places:Lay=[]
  for(const {a,b,track,s,n,yard} of segments(row)){
    if(fine())layStones(base,places,a,b,track,s,n,oil,yard)
    else base.stripe(a,b,-1.86,1.86,-.2,0x918b82)
    for(const s of [-1,1]){
      if(!fine())base.stripe(a,b,s*1.86,s*2.28,-.2,0x7d776f,-.44)
      const r=s*.762
      far.stripe(a,b,r-.102,r+.102,0,0x99918a)
    }
  }
  const bed=base.add(root,gravel,'Sepeli'),distant=plainPiece(far.add(root,mat,'Kiskot'))
  if(!bed||!distant)throw new Error('Empty mainline ballast section')
  const g=bed.geometry,p=g.attributes.position,uv=new BufferAttribute(new Float32Array(p.count*2),2)
  // Count from a whole picture near by, because metres from the middle of the city lose their last digits out here.
  const x0=Math.floor(p.getX(0)/PRINT)*PRINT,z0=Math.floor(p.getZ(0)/PRINT)*PRINT,one=fine()?1:PRINT
  for(let i=0;i<uv.count;i++)uv.setXY(i,(p.getX(i)-x0)/one,(p.getZ(i)-z0)/one)
  if(fine())g.setAttribute('lay',new Float32BufferAttribute(places,3))
  g.setAttribute('uv',uv)
  if(!initialLevel.compact)underSky(g,depth)
  row.bed=bed
  row.distant=distant
  row.sphere=g.boundingSphere
  return {bed,distant}
}

function* closeTracks(row:Section,root:Group,mat:MeshLambertMaterial,tieShape:BufferGeometry,tiePaint:Material,steel:Material|undefined,free:(x:number,z:number)=>boolean,depth:Depth):Work<void>{
  const detail=new Batch(),rails=steel?new Batch():detail,ties:Tie[]=[]
  for(const {a,b,n,track,s:from,depot,next,electrified,yard} of segments(row)){
    const joints=jointsAlong(track,from,n)
    for(const s of [-1,1]){
      const r=s*.762
      if(!steel)detail.stripe(a,b,r-.088,r+.088,-.142,iron)
      for(const [u,v] of plainRail(track,joints,from,n,s)){
        const p=u>0?poseAt(track,from+u*n):a,q=v<1?poseAt(track,from+v*n):b
        if(steel){
          steelRail(rails,p,q,r)
          continue
        }
        for(const edge of [r-.037,r+.037])detail.stripe(p,q,edge,edge,0,iron,-.143)
        detail.stripe(p,q,r-.038,r+.038,0,head)
      }
    }
    if(steel&&!depot&&!yard)weeds(detail,a,n,from,track,free)
    for(let i=next;i<n;i+=.65){
      const u=i/n,row=tie(track,joints,from+i,{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u,
        tx:(b.x-a.x)/n,tz:(b.z-a.z)/n},depot)
      if(row)ties.push(row)
    }
    if(electrified??(!depot||a.z> -2400)){
      const contact=(q:LinePose)=>xyz(q,0,q.z< -3020?5.518:5.98)
      detail.wire(contact(a),contact(b),.019,0x373c3b)
    }
    yield
  }
  for(const joint of row.joints){
    drawJoint(joint,rails)
    yield
  }
  for(const {pose,...mark} of row.marks)railMark(rails,pose,mark)
  for(const data of row.portals)portal(data,detail)
  yield
  row.near=plainPiece(detail.add(root,mat,'Raiteet ja vaihteet'))
  if(steel){
    row.steel=rails.add(root,steel,'Kiskoteräs')
    if(row.steel)underSky(row.steel.geometry,depth)
  }
  row.sleepers=sleepers(ties,tieShape,tiePaint,depth)
  root.add(row.sleepers)
  row.laid=true
}

function release(row:Section,key:'bed'|'distant'|'near'|'sleepers'|'steel'){
  const mesh=row[key]
  if(!mesh)return
  mesh.removeFromParent()
  mesh.userData.dispose()
  row[key]=null
}

function sleepers(ties:readonly Tie[],geometry:BufferGeometry,mat:Material,depth:Depth){
  const mesh=new InstancedMesh(geometry,mat,ties.length)
  const matrix=new Matrix4(),size=new Vector3(),timber=new Color(0x73635a),cement=new Color(0xa69b8c),tint=new Color()
  mesh.name='Ratapölkyt'
  mesh.receiveShadow=fine()
  for(let i=0;i<ties.length;i++){
    const [x,y,z,yaw,wood,length]=ties[i]
    matrix.makeRotationY(yaw).scale(size.set(length/2.6,1,1)).setPosition(x,y,z)
    mesh.setMatrixAt(i,matrix)
    tint.copy(wood?timber:cement)
    // Each was cast in another batch and has lain there for another time.
    if(fine())tint.multiplyScalar(.82+.36*hash(977,i))
    if(!initialLevel.compact)tint.addScalar(depthMark(depth({x,y,z})))
    mesh.setColorAt(i,tint)
  }
  if(initialLevel.compact)packCopies(mesh)
  const userData:Record<string,unknown> & {dispose:()=>void}=Object.assign(mesh.userData,{dispose:()=>mesh.dispose()})
  return Object.assign(mesh,{userData})
}

function portal({z,y,posts,tracks}:Portal,m:Batch){
  const left=posts[0]-.35,right=posts[posts.length-1]+.35
  for(const x of posts){
    m.beam([x,y-.45,z],[x,y+.6,z],.55,.55,stone)
    m.beam([x,y+.6,z],[x,y+8.77,z],.23,.26,steel)
    for(const s of [-1,1]){
      if(x+s*2>left&&x+s*2<right)m.beam([x,y+6.85,z],[x+s*1.8,y+8.14,z],.12,.13,steel)
    }
  }
  for(const h of [8.14,8.69])m.beam([left,y+h,z],[right,y+h,z],.16,.13,steel)
  const n=Math.ceil((right-left)/1.34)
  for(let i=0;i<n;i++){
    const a=left+(right-left)*i/n,b=left+(right-left)*(i+1)/n
    m.beam([a,y+8.14+.55*(i%2),z],[b,y+8.69-.55*(i%2),z],.058,.061,steel)
  }
  for(const x of tracks){
    m.beam([x,y+8.15,z],[x,y+(z< -3020?5.518:5.98),z],.038,.038,steel)
    m.beam([x,y+8.11,z],[x,y+7.78,z],.16,.16,0x343936)
  }
}

function span({points,road,axes,direction=[0,1],thickness:thick,piers=[]}:Span,m:Batch,openings:ReturnType<typeof stairOpenings>){
  const rim=points.slice(0,-1)
  const faces=ShapeUtils.triangulateShape(rim.map(([x,,z])=>new Vector2(x,z)),[])
  // The dark olive has the shade below a bridge painted in. On Ultra the light itself finds that shade, so there it is plain concrete.
  const below=initialLevel.passes===3?stone:0x696759
  for(const h of [0,-thick]){
    const offset=m.p.length/3
    for(const a of rim)m.vertex(lift(a,h),h?below:0x756d62)
    for(const [a,b,c] of faces)m.i.push(offset+a,offset+c,offset+b)
  }
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],u=lift(a,-thick),v=lift(b,-thick)
    m.quad(a,b,v,u,stone)
    if(axes)continue
    const dx=b[0]-a[0],dz=b[2]-a[2],[tx,tz]=direction
    if(Math.abs(dx*tx+dz*tz)>Math.abs(dx*tz-dz*tx)){
      m.beam(a,b,.36,.33,0xc0bcae)
      m.beam(lift(a,1.12),lift(b,1.12),.065,.065,steel)
      const n=Math.ceil(length(a,b)/1.8)
      for(let j=0;j<n;j++){
        const p=lerp3(a,b,j/n)
        m.beam(p,lift(p,1.12),.054,.054,steel)
      }
    }else bridgeEnd(m,u,v,road-.5,openings)
  }
  for(const [x,y,z,top] of piers){
    m.post([x,y-.16,z],.58,top-y-.24,stone,.58,10)
    m.post([x,top-.41,z],.59,.48,0x77746b,1.05,10)
  }
  if(axes)for(const [i,axis] of axes.entries()){
    const [a,b]=axis.map(([x,z]):Point=>[x,road+.04,z]),r=i?1.88:3.25
    const p=pose(a,a,b),q=pose(b,a,b)
    m.stripe(p,q,-r,r,0,i?0x938e84:0x555557)
    for(const s of [-1,1]){
      const outer=s*(r+.18)
      m.stripe(p,q,s*r,s*r,-.33,stone,4.52)
      m.stripe(p,q,s*r,outer,.095,0xb7b4a8)
      for(const end of [p,q])m.axis(end,s*r,2,0,.34,4.68,.52,stone)
      m.stripe(p,q,s*r,s*r,.57,0x466469,.76)
    }
    m.stripe(p,q,-r,r,3.8,0x76736b)
    m.beam(xyz(p,0,3.74),xyz(q,0,3.74),.12,.06,0xffefcf)
  }
}

function crossing(axis:Point[],m:Batch){
  const a=axis[0],b=axis[axis.length-1]
  const p=pose(a,a,b),q=pose(b,a,b)
  m.stripe(p,q,-2.46,2.46,0,0x97795d)
  for(const s of [-1,1]){
    const r=2.41*s
    for(const h of [-.25,1.14,3.55])m.beam(xyz(p,r,h),xyz(q,r,h),.17,h<0?.55:.14,steel)
    for(let i=0;i<20;i++){
      const at=(k:number,h:number)=>lerp3(xyz(p,r,h),xyz(q,r,h),k/20)
      m.beam(at(i,0),at(i,3.55),.14,.14,steel)
      m.beam(at(i,(i%2)*3.55),at(i+1,((i+1)%2)*3.55),.15,.15,steel)
    }
  }
  for(const end of [p,q]){
    m.axis(end,0,-4,0,5.25,8,1.25,stone)
    m.beam(xyz(end,-2.41,0),xyz(end,-2.41,3.55),.16,.16,steel)
    m.beam(xyz(end,2.41,0),xyz(end,2.41,3.55),.16,.16,steel)
  }
  return (x:number,z:number,y:number)=>{
    const t=((x-p.x)*p.tx+(z-p.z)*p.tz)/length(a,b)
    const r=Math.abs((z-p.z)*p.tx-(x-p.x)*p.tz)
    if(t<0||t>1||r>2.46||y<12)return null
    return {x,y:p.y+t*(q.y-p.y),z,blocked:r>2.16,id:'w122872053',kind:'bridge'}
  }
}

/** Lay a platform. Its floor goes into a batch of its own when it has a texture, and is white there when the texture brings the colour. */
function platform({points,ids,seams,wells,shafts,paved,plain,faces:packed}:Island,m:Batch,deck:Batch,coloured:boolean){
  const rim=points.slice(0,-1)
  const east=rim.map(p=>p[0]),south=rim.map(p=>p[2])
  const x0=Math.min(...east),x1=Math.max(...east),z0=Math.min(...south),z1=Math.max(...south)
  const faces=packed??ShapeUtils.triangulateShape(rim.map(([x,,z])=>new Vector2(x,z)),[])
  const north=northPlatform(ids,points)
  const floor=paved?0xc6c0b4:slab,stairs:Hole[]=[...wells?.map(wellHole)??[],...shafts??[]]
  const ramp=pasilaOpening(ids),openings=ramp??north??islandOpenings(ids)??northOpenings(ids)??
    (stairs.length&&{pose:stairs[0].pose,holes:stairs,colour:floor})
  if(openings){
    for(const [a,b,c] of faces)islandPaving(deck,[rim[a],rim[c],rim[b]],openings)
  }else{
    const k=deck.p.length/3
    for(const a of rim)deck.vertex(a,coloured?0xffffff:floor)
    for(const [a,b,c] of faces)deck.i.push(k+a,k+c,k+b)
  }
  for(let i=1;i<points.length;i++){
    if(seams?.includes(i-1)||north?.seams.includes(i-1))continue
    const a=points[i-1],b=points[i]
    if(ramp&&(insidePasilaRamp(a)||insidePasilaRamp(b)))continue
    m.quad(a,b,lift(b,-1.15),lift(a,-1.15),0x75736e)
    if(!paved&&!plain?.includes(i-1))m.beam(a,b,.19,.04,0xe2c069)
  }
  // Sample the rendered triangles including the graded north ends.
  const top=heightOn(rim,faces)
  return (x:number,z:number,y:number)=>{
    if(x<x0||x>x1||z<z0||z>z1||ramp&&insidePasilaRamp([x,y,z]))return null
    const h=top(x,z)
    if(h===undefined||Math.abs(h-y)>1.65)return null
    return {x,z,y:h,blocked:false,kind:'platform',id:ids[0]}
  }
}

type StationData=Pick<RataData,'islands'|'myyrmaki'|'dixi'|'dixiFlights'|'dixiWest'|'lift'|'rockStation'|'kivisto'> & {
  access:Access[],berths:Berth[],central?:{routes:unknown},airport?:{tunnel:AirportTunnel,terminal:boolean}
}

const looks:Partial<Record<string,Look>>={Huopalahti:huopalahti,Malmi:malmi,Vantaankoski:vantaankoski,Rekola:rekola}

/** Build a station a part at a time, so that frames can be drawn in between. */
function* buildStation(site:Site,lit:MeshBasicMaterial,sky?:Sky){
  const {data}=site
  const mat=platformPaint(),root=group('Rautatieasema'),station=new StationBatch(),drawn=[station.solid],structures:Batch[]=[station],lamps:Lamp[]=[],seats:Point[]=[]
  yield
  const central=data.central?yield* centralPassage(root,station,sky?.u.night):null
  if(central)drawn.push(central.solid)
  const entrance=data.central?centralHall(root,lit,lamps,data.central.routes):null
  yield
  if(data.central)helsinki(root,station,data.central.routes)
  const coloured=data.islands.find(i=>i.canopy?.id==='w58530742')?.canopy
  const paving=new Batch()
  yield
  const floors=station.floor,islands:ReturnType<typeof platform>[]=[]
  for(const island of joinIslands(data.islands)){
    yield
    const own=!!data.kivisto||!!data.airport||atIlmala(island)||atLeinela(island)||atTapanila(island)||atKoivukyla(island)||
      !!coloured&&island.ids.some(id=>id==='w166810743'||id==='w462170320')
    islands.push(platform({...northIsland(island,data.islands),...data.kivisto&&{paved:true}},station,own?paving:floors,own))
  }
  function level(x:number,z:number,y:number){
    for(const sample of islands){
      const hit=sample(x,z,y)
      if(hit)return hit.y
    }
    throw Error('Station fixture outside platform')
  }
  yield
  // Stations with a roof of their own. The others share one.
  const barriers:((x:number,z:number)=>boolean)[]=[]
  const styled=(c:Canopy,named:boolean,wells?:readonly Well[])=>{
    if(c.name==='Koivukylä'){
      const escalator=koivukylaRoof(c,station,root,paving,level)
      if(escalator)barriers.push(escalator)
      return
    }
    const look=looks[c.name]
    return c===coloured?puistola(c,root,station,paving,level,sky):
      c.name==='Leinelä'?leinela(c,station,root,paving,level):
      c.name==='Tapanila'?tapanilaRoof(c,station,root,paving,level):
      c.name==='Hiekkaharju'?hiekkaharju(c,station,root,level):
      look?platformRoof(c,look,station,root,level,named,wells):shelter(c,root,station,level,named,wells)
  }
  const stands:Parameters<typeof advertCases>[0][number][]=[]
  for(const i of data.islands)if(i.canopy&&i.canopy.id!=='w323876056'){
    styled(i.canopy,!mainCanopy(i.canopy),i.wells)
    yield
  }
  const panes=new Batch()
  const wooden:WoodRoof[]=[]
  for(const i of data.islands)for(const roof of i.roofs??[]){
    if(roof.wood)wooden.push({roof:{...roof,wood:roof.wood},wells:i.wells,shafts:i.shafts})
    else{
      const posts=roof.glass?glassRoof(roof,station,panes,i.wells,i.shafts):styled(roof,true,i.wells)
      stands.push({roof,posts:posts??[],wells:i.wells,shafts:i.shafts})
    }
    yield
  }
  woodRoofs(wooden,station,panes,root)
  yield
  const wells=data.islands.flatMap(i=>i.wells?.map(well=>
    stairwell(well,station,panes,underCanopy(well,[...i.canopy?[i.canopy]:[],...i.roofs??[]]),tiled[i.canopy?.name??'']))??[])
  yield
  if(data.myyrmaki)myyrmaki(data.myyrmaki,station,root)
  yield
  const eastern=mainLine(data.islands.flatMap(i=>i.canopy?[i.canopy]:[]),station,root,!!data.dixi,data.dixiWest)
  for(const [i,{seams=[]}] of joinIslands(data.islands).entries()){
    const island=data.islands[i]
    if(!atHiekkaharju(island))continue
    trackBands({...island,plain:[...island.plain??[],...seams]},station,hiekkaBands)
    brickLines(island.points,station,(x,z,y)=>eastern.surface(x,z,y)?.blocked?undefined:islands.map(sample=>sample(x,z,y)).find(Boolean)?.y)
  }
  const platformIds=new Set(data.islands.flatMap(i=>i.ids))
  yield
  const western=haaga(platformIds,station,root,panes,level)
  yield
  const vantaa=yield* northVantaa(platformIds,station,root,level)
  for(const [i,island] of data.islands.entries()){
    const bands=mainLineBands(island.ids)
    if(bands)trackBands(island,station,bands)
    if(atTapanila(island))trackBands({...island,plain:[...island.plain??[],...joinIslands(data.islands)[i].seams??[]]},station,tapanilaBands)
    if(atVehkala(island))trackBands(island,station,vehkalaBands)
    if(atLeinela(island))trackBands(island,station,leinelaBands)
    if(atKoivukyla(island))trackBands(island,station,koivukylaBands)
    if(data.kivisto)trackBands({...island,plain:northIsland(island,data.islands).seams},station,kivistoBands)
  }
  yield
  const north=northMain(platformIds,station,root,panes)
  wells.push(...north.wells)
  yield
  const concourse=data.dixi&&data.dixiFlights&&(yield* dixi(data.dixi,data.dixiFlights,station,root,data.berths))
  if(concourse)barriers.push(concourse.blocked)
  const bricks=data.dixi&&new TileSheets()
  if(data.dixi&&bricks){
    // Stairs and shafts stay free.
    yield* dixiPaving(frame(data.dixi.hall),data.islands,(x,z)=>{
      const y=islands.map(sample=>sample(x,z,20.2)).find(Boolean)?.y,way=y===undefined?undefined:eastern.surface(x,z,y)
      return way&&(way.blocked||Math.abs(way.y-y!)>.04)?undefined:y
    },station,bricks)
    bricks.add(root)
  }
  yield
  const hill=ilmala(data.islands,station,panes,paving,root)
  yield
  const west=yield* coastSteps(data.islands,station,root,panes)
  // The K and T trains take nobody along yet, so the platforms where only they stop have no furniture. People still walk there.
  if(!data.berths.length)for(const i of data.islands)if(i.coast&&i.canopy)openLamps(i.canopy,
    (x,z,y)=>{for(const sample of islands){const hit=sample(x,z,y);if(hit)return hit}return null},
    (i.wells??[]).flatMap(({points})=>points.slice(1).flatMap((b,k)=>[0,.25,.5,.75,1].map(t=>lerp3(points[k],b,t)))),station)
  entranceSigns(data.islands,station,root)
  const windows=panes.i.length?paint({transparent:true,opacity:.28,depthWrite:false}):null
  if(windows)panes.add(root,windows,'Portaikkojen lasit')
  yield
  const cave=data.rockStation&&malminkartano(data.rockStation,station,root)
  yield
  const covers=data.kivisto&&(yield* kivisto(data.kivisto,station,paving,root,sky))
  yield
  const mouths=data.airport&&(yield* airportTunnel(data.airport.tunnel,root,structures,paving,data.airport.terminal))
  yield
  const bole=data.islands.some(i=>i.ids.includes('w688162493'))?yield* pasila(root,station,level,data.berths):null
  if(bole)stands.push(...bole.roofs)
  const papers=advertCases(stands,station,level,west.posters)
  yield
  const original=yield* stationLifts(root,[...(concourse?.lifts??[]),...hill?.lifts??[],...eastern.lifts,...north.lifts,...vantaa.lifts,...western.lifts,...(bole?.lifts??[]),...(central?.lifts??[]),...west.lifts],data.lift&&railLift(data.lift))
  yield
  const car=westVantaa(platformIds,data.myyrmaki,station,root,level,original)
  const cuts=[...car.cuts,...cave?.cuts??[],...covers?.cuts??[],...mouths?.cuts??[],...eastern.cuts,...hill?.cuts??[],...north.cuts,
    ...vantaa.cuts,...western.cuts,...bole?.cuts??[],...central?.cuts??[],...west.cuts,...wells.map(w=>w.cut)]
  // Distant ground needs only these openings, long before meshing and furnishing the platforms.
  site.cuts=cuts
  if(cave)barriers.push(cave.blocked)
  yield
  const links=[...data.access,...west.links].sort((a,b)=>b.steps-a.steps).map(path=>accessDeck(path,station,data.lift))
  const slope=platformRamps(data.islands,station)
  const hallBelow=data.myyrmaki?.hall
  function surface(x:number,z:number,y:number){
    const cabin=mouths?.surface(x,z,y)??car.surface(x,z,y)
    if(cabin)return cabin
    const passage=central?.surface(x,z,y)??entrance?.surface(x,z,y)??bole?.surface(x,z,y)??hill?.surface(x,z,y)??eastern.surface(x,z,y)??north.surface(x,z,y)??vantaa.surface(x,z,y)??western.surface(x,z,y)??west.surface(x,z,y)
    if(passage)return passage
    const hall=concourse?.surface(x,z,y)
    if(hall)return hall
    const hit=deckAt(links,x,z,y)
    if(hit)return hit
    for(const well of wells){
      const hit=well.surface(x,z,y)
      if(hit)return hit
    }
    for(const sample of islands){
      const hit=sample(x,z,y)
      if(hit){
        hit.blocked=drawn.some(s=>s.meets(x,z,hit.y))||barriers.some(blocks=>blocks(x,z))
        if(mouths&&mouths.platforms.has(hit.id))return {...hit,blocked:hit.blocked||mouths.blocked(x,z),object:mouths}
        // The hall walls are at street level below the Myyrmäki platforms.
        if(hallBelow&&hit.y>hallBelow.center[1]+hallBelow.top&&
          Math.hypot(x-hallBelow.center[0],z-hallBelow.center[2])<Math.hypot(hallBelow.length,hallBelow.width)/2+1)
          return {...hit,object:hallBelow}
        return hit
      }
    }
    // A ramp reaches a little under the platform.
    return slope(x,z,y)
  }
  const slabbed=plainFloor(station.floor,root,data.islands)
  for(const batch of structures){
    yield
    const mesh=plainPiece(yield* batch.meshing(mat,'Sillat ja laiturit'))
    if(mesh)root.add(mesh)
    batch.clear()
    if(!(batch instanceof StationBatch))continue
    batch.glow.add(root,lit,'Valaisimet')
    batch.glow.clear()
    lamps.push(...batch.lamps)
    seats.push(...batch.seats)
  }
  const fittings=data.berths.length?yield* furnish(data.berths,root,surface,lamps,seats,[...west.clocks,...central?.clocks??[]],station.names,[...west.screens,...bole?.screens??[],...central?.screens??[]],data.airport?.terminal?9:undefined):null
  const paper:MeshBasicMaterial[]=[]
  const posters=papers&&group('Mainokset'),takeDown=papers&&posters&&(yield* papers(posters,paper))
  if(posters)root.add(posters)
  const unhang=central&&(yield* central.hangPosters())
  if(fittings){
    const {batch,details}=fittings
    drawn.push(batch.solid)
    plainPiece(batch.add(details,mat,'Kalusteet'))
    batch.glow.add(details,lit,'Valaisimet')
    lamps.push(...batch.lamps)
    root.add(details)
  }
  // Metres from the platforms up to the ground above an underground hall.
  const depth=data.airport?data.airport.terminal?38:20:data.kivisto?7.3:0,ceiling=depth+(data.islands[0]?.points[0][1]??0)
  const fade=data.kivisto?1.2:3
  const indoor=depth?roomLight(paint(),ceiling,undefined,fade):undefined,own=new Set<Material>()
  if(indoor)root.traverse(o=>{
    if(!(o instanceof Mesh))return
    if(o.material===mat)o.material=indoor
    else if(o.material instanceof MeshLambertMaterial&&!own.has(o.material)){
      own.add(o.material)
      roomLight(o.material,ceiling,undefined,fade)
    }
  })
  const unlight=sky&&data.islands.length?lightPlatforms(root,lamps,data.islands[0].points[0][1],sky.u.night):undefined
  let known:Float32Array|undefined
  function* faces(portals:readonly Cut[]):Work<Float32Array>{
    return known??=yield* levelFaces(root,[...cuts,...portals])
  }
  return {root,surface,cuts,faces,lamps,standing:fittings?.standing??[],keepPlant:car.keepPlant,passages:car.passages,
    update:mouths?.update,below:central?.show,updateHall:entrance?.update,polishedHall:entrance?.polishedHall??bole?.polishedHall,
    evening(night:number){for(const material of paper)material.color.setScalar(posterLight(night))},
    /** Small things, drawn only from nearby, and the clocks. */
    furniture(distance:number,clock?:number,departures?:Departures,height=Infinity){
      // From the platforms of Pasila nobody sees into the hall above.
      bole?.show(distance<FURNITURE&&height>26.6)
      if(bole&&clock!==undefined&&distance<FURNITURE)bole.update(clock,departures)
      if(clock!==undefined)concourse?.update(distance<FURNITURE,clock,departures)
      if(posters)posters.visible=distance<FURNITURE
      if(central&&clock!==undefined&&distance<FURNITURE)central.update(clock)
      if(!fittings)return
      fittings.details.visible=distance<FURNITURE
      if(fittings.details.visible&&clock!==undefined)fittings.update(clock,departures)
    },
    dispose(){
      root.removeFromParent()
      takeDown?.()
      unhang?.()
      central?.dispose()
      fittings?.dispose()
      entrance?.dispose()
      bole?.dispose()
      vantaa.dispose()
      mouths?.dispose()
      covers?.dispose()
      car.dispose()
      unlight?.()
      mat.dispose()
      indoor?.dispose()
      windows?.dispose()
      slabbed?.()
      west.dispose()
      concourse?.dispose()
      bricks?.dispose()
      root.userData.dispose()
    },
    lift(p:Eye & {y:number},apply=false){return mouths?.lift(p,apply)??car.lift(p,apply)},
    shaft:original.shaft,
    contact(from:Point,x:number,z:number){
      if(drawn.some(s=>s.stops(from,x,z)))return false
      const room=entrance?.contact(from,x,z)
      if(room!==undefined)return room
      const cabin=mouths?.contact(from,x,z)??car.contact(from,x,z)
      if(cabin!==undefined||!western.overTram(from,x,z))return cabin
      const deck=surface(x,z,from[1])
      if(deck?.kind==='platform'&&!deck.blocked)return deck.y
    },
    advanceStreetLifts(p:Eye & {y:number},dt:number){mouths?.advance(p,dt);car.advanceStreetLifts(p,dt);vantaa.advance(p,dt);west.advance(p,dt);concourse?.advance(p,dt);bole?.ride(p,dt);central?.advance(p,dt)},
    /** Somebody walks here, and automatic doors open for them. */
    approach:bole?.approach,
    canSave(p:Eye & {y:number}){return mouths?.canSave(p)!==false&&car.canSave(p)}}
}

type Station=ReturnType<typeof buildStation> extends Work<infer S>?S:never
// Lamps farther off than this are never drawn.
const LIT=150
// Metres from a station within which its benches and clocks are drawn.
const FURNITURE=260
// A plant or lamp this near the height of a floor stands on it or comes through it.
const ROOTED=1
// Metres: start to build a station, add it to the scene, draw it, and have it ready whatever it costs.
const START=1000,SEEN=832,DRAWN=740,SOON=400
// Milliseconds of building in one frame.
const STEP=1.5
// A train at 30 m/s has 200 pictures at 10 Hz between START and SOON.
// The largest station needed nearly two seconds for the platforms alone on a slowed phone.
const APPROACH=12,PER_METRE=4
// The same for planning the switches, once after loading.
const PLAN=3
type Site={x0:number,x1:number,z0:number,z1:number,data:StationData,live?:Station,job?:Work<Station>,cuts?:readonly Cut[],shown?:boolean
  /** All openings known from the plan, without waiting for the model. */
  planned?:readonly Cut[]
  /** Compiles its shaders and uploads it. */
  priming?:ReturnType<typeof works.add>,primed?:boolean}

function stationSites(data:RataData,central:StationData['central'],berths:readonly Berth[]){
  const sites:Site[]=[]
  // Join adjacent halves of a station before computing seams and access.
  function site(points:Point[],planned?:readonly Cut[]){
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[2])
    const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs)
    const existing=sites.find(s=>x0<s.x1+250&&x1>s.x0-250&&z0<s.z1+250&&z1>s.z0-250)
    if(existing){
      // Neither plan alone describes both halves.
      existing.planned=undefined
      existing.x0=Math.min(existing.x0,x0);existing.x1=Math.max(existing.x1,x1)
      existing.z0=Math.min(existing.z0,z0);existing.z1=Math.max(existing.z1,z1)
      return existing.data
    }
    const result:StationData={islands:[],access:[],berths:[]}
    sites.push({x0,x1,z0,z1,data:result,planned})
    return result
  }
  for(const island of data.islands)site(island.points).islands.push(island)
  for(const path of data.access??[])site(path.points).access.push(path)
  if(central)site([[-200,0,-100],[-340,0,-490]],centralCuts).central=central
  if(data.myyrmaki)site([data.myyrmaki.hall.center]).myyrmaki=data.myyrmaki
  if(data.dixi){
    const row=site([data.dixi.hall.center])
    row.dixi=data.dixi
    row.dixiFlights=data.dixiFlights
    row.dixiWest=data.dixiWest
  }
  if(data.lift){
    const [x,z]=data.lift.center
    site([[x,0,z]]).lift=data.lift
  }
  if(data.rockStation)site(data.rockStation).rockStation=data.rockStation
  if(data.kivisto)site(data.kivisto.flat()).kivisto=data.kivisto
  if(data.airportTunnel)for(const terminal of [false,true]){
    const row=site(terminal?data.airportTunnel.airport:data.airportTunnel.aviapolis)
    row.airport={tunnel:data.airportTunnel,terminal}
  }
  for(const berth of berths){
    const {x,z}=berth.at(0)
    sites.find(s=>x>s.x0-15&&x<s.x1+15&&z>s.z0-15&&z<s.z1+15)?.data.berths.push(berth)
  }
  return sites
}

/** At Huopalahti, Pasila and Kannelmäki the mapped track can run farther from the platform edge. */
const walled=new Set(['w852607670','w852607669','w688162493','w22889182','w22889185'])
function fitIslands(mapped:RataData,coast:boolean){
  const rails=mapped.lines.map(line=>line.points)
  // The map fits only the platforms of the Ring Rail trains to their tracks. At Pasila the others stood up to a metre too far away.
  const islands=mapped.islands.map(island=>{
    const {ids}=island,points=ids.some(id=>pasilaPlatforms.has(id))?fitEdges(island.points,rails):island.points
    const plain=plainSides(points,rails,ids.some(id=>walled.has(id))?3.4:undefined)
    const paved=mainLineBands(ids)||atIlmala(island)||atVehkala(island)||atLeinela(island)||atTapanila(island)||atKoivukyla(island)
    return {...island,points,plain,...paved&&{paved:true as const}}
  })
  return coast?coastIslands(islands):islands
}
/** Every roof over a railway track, however thin the ground on it is, by the middle of what it covers. */
export function trainTunnels(paths:unknown):Point[][]{
  if(!record(paths)||!rataData(paths.rata))return []
  const {tunnels=[],airportTunnel:airport,rockStation,kivisto=[]}=paths.rata
  return [...tunnels.map(({points})=>points),...airport?[...airport.tubes,airport.airport,airport.aviapolis]:[],...rockStation?[rockStation]:[],...kivisto]
}
export function createRata(paths:unknown,stream=false,sky?:Sky){
  if(!record(paths)||!paths.rata)return null
  const mapped=paths.rata
  if(!rataData(mapped))throw new Error('Bad RC Helsinki–Pasila railway')
  const dixiWest=list(paths.crossings)&&paths.crossings.some(c=>record(c)&&String(c.way).startsWith('w462166790-mouth'))
  const data:RataData={...mapped,dixiWest,islands:fitIslands(mapped,record(paths.routes)&&!!paths.routes['A-0'])}
  const root=group('Helsinki – Pasila'),parts=new Map<number,Section>()
  const section=(x:number,z:number)=>{
    const key=Math.floor(z/144)*65536+Math.floor(x/192)
    let row=parts.get(key)
    if(!row){
      row={runs:[],joints:[],portals:[],marks:[],x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity}
      parts.set(key,row)
    }
    return row
  }
  const {lines,portals:masts}=data,{routes}=paths,terminus=yardOf(paths),laid=terminus?withYard(lines,terminus):lines
  let plan:Pick<Plan,'shift'>|undefined
  function* layTracks():Work<void>{
    const found=yield* turnoutPlan(laid,trainPaths(routes))
    for(const track of found.tracks)yield* lay(track,found.lines,section)
    for(const joint of found.joints){
      nearest(joint.at[0],joint.at[2]).joints.push(joint)
      yield
    }
    for(const row of masts){
      nearest(row.tracks[0]??row.posts[0],row.z).portals.push({...row,tracks:row.tracks.map(x=>found.shift(x,row.z)[0])})
      yield
    }
    for(const row of parts.values()){
      const x=(row.x0+row.x1)/2,z=(row.z0+row.z1)/2
      row.approx={center:{x,z},radius:Math.hypot(x-row.x0,z-row.z0)+5}
    }
    if(fine())for(const [key,route] of Object.entries(record(routes)?routes:{}))yield* knocks(key,route)
    // The tracks are laid. Only the wires still ask how far they moved.
    plan={shift:found.shift}
  }
  /** Welds and joints lie where the wheels of a train knock. */
  function* knocks(key:string,route:unknown):Work<void>{
    if(!record(route)||route.vehicle!=='sm5'||!finite(route.length)||!rows(route.points,point,2))return
    const {points,length:whole}=route,step=whole/(points.length-1),found:Knock[]=[]
    new Trackbed(key,[],heavy).visit(0,whole-1,knock=>found.push(knock))
    for(const [i,{s,kind,rail}] of found.entries()){
      const at=Math.min(Math.floor(s/step),points.length-2),a=points[at],b=points[at+1],p=lerp3(a,b,s/step-at)
      const row=parts.get(Math.floor(p[2]/144)*65536+Math.floor(p[0]/192))
      if(row&&(kind==='weld'||kind==='joint'))row.marks.push({kind,rail,pose:pose(p,a,b)})
      if(!(i&63))yield
    }
  }
  /** Plans the switches while the title or a ride goes on. No track is drawn before that is done. */
  const laying=layTracks()
  function layFor(ms:number){
    const end=performance.now()+ms
    while(!plan&&performance.now()<end&&!laying.next().done);
    return !!plan
  }
  const railNear=({x,z}:Eye)=>laid.some(line=>line.points.some(p=>Math.abs(p[0]-x)<SEEN&&Math.abs(p[2]-z)<SEEN))
  /** Have the tracks ready before a journey that begins beside them. The loading screen must be up. */
  async function prepareTracks(eye:Eye,rest:()=>Promise<unknown>){
    if(!plan&&railNear(eye))while(!layFor(8))await rest()
  }
  function nearest(x:number,z:number){
    let best:Section|undefined,d=Infinity
    for(const row of parts.values()){
      const distance=Math.hypot(Math.max(row.x0-x,0,x-row.x1),Math.max(row.z0-z,0,z-row.z1))
      if(distance<d){best=row;d=distance}
    }
    if(!best)throw Error('Missing railway section')
    return best
  }
  const structures:Batch[]=[]
  const sections:{x:number,z:number,radius:number,draw:(m:Batch)=>void,mesh?:RailMesh|null}[]=[]
  function register(points:Point[],draw:(m:Batch)=>void){
    if(!stream){
      const batch=new Batch()
      draw(batch)
      structures.push(batch)
      return
    }
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
    for(const [x,,z] of points){
      left=Math.min(left,x);right=Math.max(right,x)
      top=Math.min(top,z);bottom=Math.max(bottom,z)
    }
    sections.push({x:(left+right)/2,z:(top+bottom)/2,radius:Math.hypot(right-left,bottom-top)/2+5,draw})
  }
  const openings=stairOpenings([...(data.access??[]),...data.islands.some(atIlmala)?[ilmalaLower]:[]])
  for(const deck of data.spans){
    const bounds=deck.points.concat(deck.piers?.map(([x,y,z]):Point=>[x,y,z])??[])
    for(const axis of deck.axes??[])for(const [x,z] of axis)bounds.push([x,deck.road,z])
    register(bounds,m=>span(deck,m,openings))
  }
  const airport=data.airportTunnel?.tubes??[],firstBore=sections.length
  for(const path of airport)tubeSections(path,register)
  // Short tunnels are open at both ends.
  const short=(data.tunnels??[]).flatMap(({points,width})=>[points,points.toReversed()].map(path=>({path,width})))
  for(const {points,width} of data.tunnels??[])tubeSections(points,register,width)
  const tubes=new Set(sections.slice(firstBore)),bores=[...airport,...(data.tunnels??[]).map(t=>t.points)]
  for(const {path,width} of short)register([path[0]],m=>mouthFace(path,width,m))
  // The first pair and the last pair of tubes open to the air at their outer ends.
  const ends=[...airport.length?[airport[0],airport[1],airport[4].toReversed(),airport[5].toReversed()]:[],...short.map(s=>s.path)]
  const sight=tunnelSight(bores,ends.map(path=>({at:eyeAt(path[0]),inner:eyeAt(path[Math.min(4,path.length-1)])})),
    data.airportTunnel?[data.airportTunnel.airport,data.airportTunnel.aviapolis]:[])
  // The regional bake extrudes even open OSM shelter roofs as solid houses.
  // Match only the exact outlines rebuilt by this overlay, including tile halos.
  const roofs=new Set(data.islands.flatMap(i=>[...i.canopy?[i.canopy]:[],...i.roofs??[]].map(c=>'b'+c.id).concat(i.wells?.map(w=>'b'+w.house)??[])))
  const shells=new Set(roofs)
  if(data.dixi){
    for(const id of ['bw395613727','bw395613728','bw395613730']){
      shells.add(id)
      roofs.add(id)
    }
    for(const f of [data.dixi.north23,data.dixi.north45,data.dixi.east6,data.dixi.east])roofs.add('b'+f.id)
    for(const f of Object.values(data.dixi)){
      shells.add('b'+f.id)
      // The map closes the arcade below the shops with a wall.
      if(f.bottom>0||f===data.dixi.shops)roofs.add('b'+f.id)
    }
  }
  if(data.myyrmaki){
    for(const f of Object.values(data.myyrmaki))shells.add('b'+f.id)
    for(const f of [data.myyrmaki.one,data.myyrmaki.two])roofs.add('b'+f.id)
  }
  const updateEquipment=equipment(data.equipment,root,(x,z)=>plan?.shift(x,z)??[x,z])
  const yard=depot(data.depotScene,register)
  for(const id of yard.shells)shells.add(id)
  for(const id of yard.roofs)roofs.add(id)
  const ids=new Set(data.islands.flatMap(i=>i.ids))
  const canopies=data.islands.flatMap(i=>i.canopy?[i.canopy]:[])
  const replacements=[...haagaRoofs(ids),...northMainRoofs(ids),...mainLineRoofs(canopies),...data.islands.some(atIlmala)?ilmalaHouses:[],...coastHouses(data.islands)]
  for(const station of stations)if(station.ids.some(id=>ids.has(id)))replacements.push(...station.shells.map(id=>'bw'+id))
  for(const a of westIslands)if(ids.has(a.id)&&ids.has(a.other))replacements.push(a.roof)
  if(data.airportTunnel)for(const e of entrances)replacements.push(...e.shells.map(id=>'bw'+id))
  for(const id of replacements){shells.add(id);roofs.add(id)}
  const clear=coastClearance(data.islands),clearWay=openWays()
  const overhead=clearance(data.islands.map(({points})=>deckFloor(points))),feet=new Map<string,number>()
  const portals=[...data.airportTunnel?airportPortals(data.airportTunnel):[],...short.map(s=>shortCut(s.path,s.width))]
  const sites=stationSites(data,record(paths.routes)&&paths.routes['I-0']&&paths.routes['P-0']&&paths.yard?{routes:paths.routes}:undefined,
    signedBerths(paths))
  const bridge=new Batch(),walk=crossing(data.footbridge,bridge)
  structures.push(bridge)
  // Light fittings glow brighter as it gets dark. The lamps beside them light the floor.
  const lit=new MeshBasicMaterial({vertexColors:true})
  let lamps:readonly Lamp[]=[]
  const mat=paint(),print=stonePrint(),gravel=fine()?stoneBed():inRain(paint({map:print}),SOAKS.granite),fill=paint({map:print}),steel=fine()?railPaint():undefined
  const decks=structures.map(batch=>plainPiece(batch.add(root,mat,'Sillat ja laiturit'))).filter(mesh=>mesh!==null)
  // People stand dry under rail bridges. Only Ultra knows how much light comes back from the street below, so only there do they cast a shadow.
  const covers=(deck:Mesh)=>{deck.userData.roof=true;deck.castShadow=initialLevel.passes===3}
  decks.forEach(covers)
  for(const batch of structures)batch.clear()
  const tieShape=fine()?sleeperShape():new BoxGeometry(2.6,.14,.236),tiePaint=fine()?sleeperPaint():inRain(paint({vertexColors:false}),SOAKS.concrete)
  const stands=platformsBeside(data.islands)
  const tunnels=depthUnder(trainTunnels(paths)),depth:Depth=terminus?p=>Math.max(tunnels(p),belowGlass(p.x,p.z)):tunnels
  const oil=(x:number,z:number)=>stands(x,z,3.4)||terminus&&atPlatform(x,z)?1:0,free=(x:number,z:number)=>!stands(x,z,1.1)
  const filling=terminus?yardStones(terminus,root,gravel,depth):null
  const nearTrack=fine()?new NearTrack(root,oil,depth):undefined
  if(!stream)layFor(Infinity)
  if(!stream)for(const row of parts.values()){
    const {distant}=ballast(row,root,gravel,mat,oil,depth)
    finish(closeTracks(row,root,mat,tieShape,tiePaint,steel,free,depth))
    distant.visible=false
  }
  // Terrain and walking queries can precede the camera (including on restore).
  // Allow one pending site each for a walker and a terrain patch.
  const pending=new Set<Site>()
  // Stations out of sight whose cuts the distant ground will need soon.
  const surveys=new Set<Site>()
  // How many tiles are being fitted to a station. A released station is empty, and its tile would close over it.
  const held=new Map<Site,number>()
  function releaseStation(site:Site){
    pending.delete(site)
    site.live?.dispose()
    site.live=site.job=undefined
    if(site.priming)works.cancel(site.priming)
    site.priming=undefined
    site.shown=site.primed=false
  }
  function* prepare(site:Site):Work<Station>{
    while(!site.live){
      const step=(site.job??=buildStation(site,lit,sky)).next()
      if(step.done){
        site.live=step.value
        site.job=undefined
      }else yield
    }
    return site.live
  }
  function* reserve(site:Site):Work<Station>{
    if(site.live)return site.live
    const live=yield* prepare(site)
    if(site.shown||pending.has(site))return live
    for(const other of pending){
      if(pending.size<2)break
      if(!held.has(other))releaseStation(other)
    }
    pending.add(site)
    return live
  }
  const load=(site:Site)=>finish(reserve(site))
  /** Build what comes into range in steps. Close by, after a jump, build it at once. */
  function show(site:Site,far:number,until:number){
    if(site.shown)return
    const work=prepare(site)
    let step=work.next()
    while(!step.done&&(far<SOON||performance.now()<until))step=work.next()
    if(!step.done||far>=SEEN)return
    pending.delete(site)
    site.shown=true
    root.add(step.value.root)
  }
  /** Far away, a station waits until drawing it costs little. Without a Metro nobody prepares it. */
  function primed(site:Site,{root}:Station,far:number){
    const {prepare}=works
    if(site.primed||!stream||!prepare||far<NEED)return true
    site.priming??=works.add(function*(){
      yield* prepare(root)
      site.priming=undefined
      site.primed=true
    })
    site.priming.left=works.secondsTo(far)
    return false
  }
  function distance(s:Site,x:number,z:number,size=0){
    const u=Math.max(s.x0-x-size,0,x-s.x1),v=Math.max(s.z0-z-size,0,z-s.z1)
    return Math.sqrt(u*u+v*v)
  }
  // Entrances can extend beyond the packed platform, especially at Puistola.
  const accessMargin=260
  const planted=sites.filter(s=>s.data.myyrmaki||s.data.islands.some(i=>westIslands.some(a=>i.ids.includes(a.id))))
  // Every walker asks for the ground several times a frame. A square knows its stations.
  const squares=new Map<number,readonly Site[]>(),square=512
  function around(x:number,z:number){
    const i=Math.floor(x/square),k=Math.floor(z/square),key=i+k*4096
    let found=squares.get(key)
    if(!found)squares.set(key,found=sites.filter(s=>distance(s,i*square,k*square,square)<accessMargin))
    return found
  }
  const within=(s:Site,x:number,z:number)=>distance(s,x,z)<accessMargin
  const nearby=(x:number,z:number)=>around(x,z).filter(s=>within(s,x,z)).map(load)
  const fitted=new WeakMap<HeightTile,Pick<Fit,'shader'|'floor'>>(),shaders=new Map<string,string>()
  const neighbours:{cuts:readonly Cut[],faces:()=>Work<Float32Array[]>}[]=[]
  /** Fit the street cuts of a Metro station by the same rule. Call this before any ground is drawn. */
  function shareGround(cuts:readonly Cut[],models:readonly Object3D[]){
    let known:Float32Array[]|undefined
    neighbours.push({cuts,*faces(){
      if(known)return known
      const found:Float32Array[]=[]
      for(const model of models)found.push(yield* levelFaces(model,cuts))
      return known=found
    }})
  }
  // Ground covers the platforms of the tunnel stations.
  const open=sites.filter(({data:s})=>!s.airport&&!s.rockStation&&!s.kivisto).flatMap(s=>s.data.islands.map(openPlatform))
  function* fitting(tile:HeightTile|GroundTile):Work<Fit>{
    if('ground' in tile)yield* sinkGround(tile,open)
    const near=sites.filter(site=>distance(site,tile.x,tile.z,192)<=accessMargin)
    for(const site of near)held.set(site,(held.get(site)??0)+1)
    try{return yield* fittingTo(tile,near)}
    finally{
      for(const site of near){
        const others=held.get(site)!-1
        if(others)held.set(site,others)
        else held.delete(site)
      }
    }
  }
  function* fittingTo(tile:HeightTile|GroundTile,near:readonly Site[]):Work<Fit>{
    const {x,z}=tile,stations:Station[]=[]
    for(const site of near)stations.push(yield* reserve(site))
    // The fitted paths have their own slopes. Keep the street above and cut only at walking height.
    if('ground' in tile)for(const {passages} of stations)if(passages){
      if(tile.key&&list(tile.retaining))tile.retaining=passages.retaining(tile.key,tile.retaining)
      if(tile.props)tile.props=tile.props.filter(([kind,x,y,z])=>kind!=='light'||passages.clearAt(x,y,z,ROOTED))
    }
    if('plants' in tile&&tile.plants&&stations.length){
      const kept:Tile['plants']=[]
      for(const [i,plant] of tile.plants.entries()){
        if(i%200===199)yield
        const [px,y,pz]=plant
        // The map plants bushes where it has no paving. None grows out of a floor.
        if(!stations.some(({surface})=>{const floor=surface(px,pz,y);return floor&&Math.abs(floor.y-y)<ROOTED}))kept.push(plant)
      }
      tile.plants=kept
    }
    const cuts=[...portals,...stations.flatMap(station=>station.cuts)].filter(cut=>reaches(cut,x,z,192))
    const faces:Float32Array[]=[]
    if(cuts.length)for(const station of stations)faces.push(yield* station.faces(portals))
    for(const other of neighbours){
      const shared=other.cuts.filter(cut=>reaches(cut,x,z,192))
      if(!shared.length)continue
      cuts.push(...shared)
      faces.push(...yield* other.faces())
    }
    return yield* fitCuts(cuts,faces,tile)
  }
  const fitGround=(tile:HeightTile|GroundTile)=>finish(fitting(tile))
  // Keep only what the tile draws, not the station faces it was fitted to.
  function keep(tile:HeightTile,{shader,floor}:Fit){
    const result={shader,floor}
    fitted.set(tile,result)
    shaders.set(tile.x+' '+tile.z,shader)
    return result
  }
  const fit=(tile:HeightTile)=>fitted.get(tile)??keep(tile,fitGround(tile))
  let queue=Promise.resolve()
  /** Fit one tile at a time, a few milliseconds a frame, before the tile is drawn. */
  function prepareGround(tile:HeightTile|GroundTile,budget:()=>number,rest:()=>Promise<unknown>,wanted=()=>true,
    /** What else a tile needs once its heights are final, in the same time of a frame. */
    after?:()=>Work<unknown>){
    const job=queue.then(async()=>{
      const work=(function*():Work<void>{
        keep(tile,yield* fitting(tile))
        if(after)yield* after()
      })()
      try{
        for(;;){
          const end=performance.now()+budget()
          let step=work.next()
          while(!step.done&&performance.now()<end)step=work.next()
          if(step.done)return
          await rest()
          // The train has passed it, and the next tile waits.
          if(!wanted())return
        }
      // A tile that is given up lets go of its stations.
      }finally{work.return()}
    })
    queue=job.catch(()=>{})
    return job
  }
  // Ground without its heights to hand, such as the horizon, loses the whole rectangles.
  function terrainCut(x?:number,z?:number,size=0,tile?:HeightTile){
    if(tile)return fit(tile).shader
    const known=x!==undefined&&z!==undefined&&size===192?shaders.get(x+' '+z):undefined
    if(known!==undefined)return known
    let code=plainCuts(portals,x,z,size)
    for(const site of sites){
      if(x!==undefined&&z!==undefined&&distance(site,x,z,size)>accessMargin)continue
      code+=plainCuts(site.cuts??site.planned??load(site).cuts,x,z,size)
    }
    return code
  }
  /** Learn the cuts of distant ground a little at a time, before it is laid. */
  function surveyGround(x:number,z:number,size:number){
    for(const site of sites)if(!site.cuts&&distance(site,x,z,size)<=accessMargin)surveys.add(site)
  }
  /** A distant patch can catch up with the survey. Keep its remaining work inside the patch budget. */
  function* finishSurvey(x:number,z:number,size:number){
    for(const site of sites)if(!site.cuts&&!site.planned&&distance(site,x,z,size)<=accessMargin){
      surveys.add(site)
      const work=prepare(site)
      while(!site.cuts&&!work.next().done)yield
      surveys.delete(site)
    }
  }
  function survey(until:number){
    for(const site of surveys){
      const work=prepare(site)
      while(!site.cuts&&!work.next().done)if(performance.now()>=until)return
      surveys.delete(site)
    }
  }
  /** Gravel and retaining sides that join the station floors to the ground of one tile. */
  function pitFloor(tile:HeightTile){
    const {floor}=fit(tile)
    if(!floor.count)return null
    const mesh=new Mesh(floor.geometry(),fill)
    mesh.name='Asemien pohjat'
    mesh.receiveShadow=true
    return mesh
  }
  if(!stream)for(const site of sites)show(site,0,Infinity)
  let lastX=NaN,lastZ=NaN,departures:Departures|undefined
  // Where the tracks and bridges were last looked through, and whether any of them still has to be laid.
  let seenX=NaN,seenZ=NaN,seenInside:boolean|undefined,unfinished=true
  let polishedHall:PolishedHall|null=null
  /** Lay out what only shows from a few metres. */
  function closeUp(eye:Eye&{y?:number}){
    nearTrack?.update(eye,function*(reach){
      for(const row of parts.values()){
        if(!row.laid||!row.sleepers?.visible||eye.x<row.x0-reach||eye.x>row.x1+reach||eye.z<row.z0-reach||eye.z>row.z1+reach)continue
        for(const length of row.lengths??=[...segments(row)]){
          const {a,b}=length
          if(eye.x>Math.min(a.x,b.x)-reach&&eye.x<Math.max(a.x,b.x)+reach&&eye.z>Math.min(a.z,b.z)-reach&&eye.z<Math.max(a.z,b.z)+reach)yield length
        }
      }
    })
  }
  function update(_ctx:unknown,eye?:Eye&{y?:number}|null,buried=true,sealed=false){
    polishedHall=null
    if(!eye)return
    // A train deep under the railway can plan the switches in slices. Leave the
    // last position alone so a jump into the open still gets the complete track.
    if(sealed&&!plan){layFor(PLAN);return}
    const inside=!bores.length||sight.open({x:eye.x,y:eye.y??0,z:eye.z},buried)
    const time=record(_ctx)&&finite(_ctx.time)?_ctx.time:undefined
    const clock=record(_ctx)&&finite(_ctx.clock)?_ctx.clock:undefined
    const night=record(_ctx)&&finite(_ctx.night)?_ctx.night:0
    const start=performance.now(),until=start+STEP
    const own=record(_ctx)&&record(_ctx.own)?_ctx.own:null
    const key=own&&typeof own.key==='string'?own.key:undefined,s=own&&finite(own.s)?own.s:undefined
    // Someone who has just arrived expects to see the whole neighbourhood.
    const moved=Math.hypot(eye.x-lastX,eye.z-lastZ),jumped=!(moved<100)
    const approach=start+Math.min(APPROACH,Math.max(STEP,(moved||0)*PER_METRE))
    lastX=eye.x;lastZ=eye.z
    for(const site of sites){
      const d=distance(site,eye.x,eye.z)
      if(stream&&d>START+60&&(site.live||site.job)&&!pending.has(site)&&!surveys.has(site)&&!held.has(site))releaseStation(site)
      if(d<START&&!site.shown){
        // Share the extra time only with platforms ahead on the player's track.
        // Leave the draw, retention and jump distances alone.
        const ahead=key!==undefined&&s!==undefined&&site.data.berths.some(({marks})=>marks[key]>=s)
        show(site,jumped&&d<SEEN?0:d,ahead?approach:until)
      }
      if(site.live){
        site.live.root.visible=primed(site,site.live,d)&&d<DRAWN
        if(time!==undefined)site.live.update?.(eye.x,eye.z,time)
        site.live.furniture(d,clock,departures,eye.y)
        site.live.below?.(eye)
        site.live.updateHall?.(eye,clock,night,departures)
        if(site.live.root.visible)polishedHall??=site.live.polishedHall?.(eye)??null
      }
    }
    survey(until)
    lamps=sites.filter(site=>site.live&&distance(site,eye.x,eye.z)<LIT).flatMap(site=>site.live?.lamps??[])
    lit.color.setScalar(.85+2.35*night)
    for(const site of sites)site.live?.evening(night)
    if(!unfinished&&inside===seenInside&&(eye.x-seenX)**2+(eye.z-seenZ)**2<1)return closeUp(eye)
    seenX=eye.x;seenZ=eye.z;seenInside=inside;unfinished=false
    // Lay track and bridges before they are seen, a few in a frame. The first always fits.
    const end=performance.now()+STEP
    const waits=(d:number)=>d>DRAWN&&!jumped&&performance.now()>end&&(unfinished=true)
    for(const section of sections){
      const d=Math.hypot(section.x-eye.x,section.z-eye.z)-section.radius
      if(d>1000&&section.mesh){
        section.mesh.removeFromParent()
        section.mesh.userData.dispose()
        section.mesh=null
      }
      if(d<SEEN&&!section.mesh&&!waits(d)){
        const batch=new Batch()
        section.draw(batch)
        section.mesh=plainPiece(batch.add(root,mat,'Sillat ja laiturit'))
        if(section.mesh)covers(section.mesh)
      }
      if(section.mesh)section.mesh.visible=d<DRAWN&&(inside||!tubes.has(section))
    }
    for(const mesh of filling?[...decks,filling]:decks){
      const sphere=mesh.geometry.boundingSphere
      if(!sphere)continue
      const {center,radius}=sphere
      mesh.visible=Math.hypot(center.x-eye.x,center.z-eye.z)<DRAWN+radius
    }
    // A journey that begins here has its tracks already. Anyone else who lands beside them waits.
    if(!plan&&!layFor(jumped&&railNear(eye)?Infinity:PLAN)){unfinished=true;return}
    updateEquipment(eye.x,eye.z)
    for(const row of parts.values()){
      const bounds=row.sphere??row.approx
      if(!bounds)continue
      const {center,radius}=bounds
      const d=Math.hypot(eye.x-center.x,eye.z-center.z)-radius
      if(stream&&d>408&&row.laid){
        row.laid=false
        release(row,'near')
        release(row,'steel')
        release(row,'sleepers')
      }
      if(stream&&d>1000&&row.bed){
        release(row,'bed')
        release(row,'distant')
      }
      if(!row.bed){
        if(d>SEEN||waits(d))continue
        ballast(row,root,gravel,mat,oil,depth)
      }
      if(d<255&&!row.laid){
        // Drawn from 185 m, so there is time to build it over several frames.
        const work=row.work??=closeTracks(row,root,mat,tieShape,tiePaint,steel,free,depth)
        while(row.work&&(d<195||performance.now()<end))if(work.next().done)row.work=undefined
        if(row.work)unfinished=true
        else nearTrack?.stale()
      }else if(d>408)row.work=undefined
      const seen=inside||!(row.deep??=deepDown(row,sight))
      if(row.bed)row.bed.visible=seen&&d<DRAWN
      if(row.distant)row.distant.visible=seen&&d<DRAWN&&d>=185
      if(row.laid){
        if(row.near)row.near.visible=seen&&d<185
        if(row.steel)row.steel.visible=seen&&d<185
        if(row.sleepers)row.sleepers.visible=seen&&d<116
      }
    }
    closeUp(eye)
  }
  function dispose(){
    for(const site of sites)releaseStation(site)
    root.userData.dispose()
    tieShape.dispose()
    tiePaint.dispose()
    nearTrack?.dispose()
    steel?.dispose()
    print.dispose()
    gravel.dispose()
    fill.dispose()
    mat.dispose()
    lit.dispose()
  }
  /** The stations with a part within `reach` metres. Their roofs keep the rain off. */
  function near(eye:{x:number;z:number},reach:number){
    return sites.flatMap(site=>site.live?.root.visible&&distance(site,eye.x,eye.z)<reach?[site.live.root]:[])
  }
  return {group:root,near,railway:{lines:mapped.lines,points:mapped.points},get polishedHall(){return polishedHall},tracks:lines.map(line=>Points.of(line.points)),platforms:data.islands,get lamps(){return lamps},showDepartures(source:Departures){departures=source},update,dispose,shells,roofs,decked:underDecks(data.spans),fitTerminal:data.airportTunnel?fitTerminal:undefined,
    openPasila:ids.has('w688162493'),terrainCut:sites.length||portals.length?terrainCut:undefined,surveyGround,finishSurvey,pitFloor,fitGround,prepareGround,prepareTracks,shareGround,
    /** The map compiler needs the same openings as the station floors, including ramps absent from the street map. */
    stationOpenings(){return sites.flatMap(site=>load(site).cuts)},
    /** Houses of a tile that stand on platforms, stairs or passages. Its retaining walls open for them. */
    inTheWay(tile:{key:string,buildings:readonly Record<string,unknown>[],retaining?:unknown}){
      if(list(tile.retaining))tile.retaining=clearWay.retaining(tile.key,clear.retaining(tile.key,tile.retaining))
      const ids=clear.houses(tile.key,tile.buildings.filter(({id})=>typeof id==='string'&&!roofs.has(id)))
      for(const id of ids)roofs.add(id)
      for(const [id,foot] of overhead.below(tile.key,tile.buildings))feet.set(id,foot)
      return ids
    },
    /** Walls of a tile, without the houses that gave way. A tile also holds walls of its neighbours' houses,
     * so ask again when another tile has loaded. */
    openWalls(walls:Tile['walls']){
      if(!walls?.some(([id,,foot])=>roofs.has(id)||foot===undefined&&feet.has(id)))return walls
      return walls.filter(([id])=>!roofs.has(id)).map(([id,poly,foot]):typeof walls[number]=>[id,poly,foot??feet.get(id)])
    },
    keepPlant(plant:readonly [number,number,number,number,...unknown[]]){
      const [x,,z]=plant
      return clear.plant(plant)&&clearWay.plant(plant)&&planted.every(s=>distance(s,x,z)>accessMargin||load(s).keepPlant(plant))
    },
    surface(x:number,z:number,y:number){
      for(const site of around(x,z)){
        const hit=within(site,x,z)&&load(site).surface(x,z,y)
        if(hit)return hit
      }
      return walk(x,z,y)
    },
    /** Benches, bins and posts on the platforms near a place. */
    standing:(x:number,z:number)=>nearby(x,z).flatMap(station=>station.standing),
    lift(p:Eye & {y:number},apply=false){
      for(const station of nearby(p.x,p.z)){
        const hit=station.lift(p,apply)
        if(hit!==undefined)return hit
      }
    },
    shaft:(x:number,z:number,y:number)=>nearby(x,z).some(station=>station.shaft(x,z,y)),
    contact(from:Point,x:number,z:number){
      for(const station of nearby(x,z)){
        const hit=station.contact(from,x,z)
        if(hit!==undefined)return hit
      }
    },
    /** Somebody who is not the player walks here. Automatic doors open for them. */
    approach(x:number,z:number,y:number){
      for(const station of nearby(x,z))station.approach?.(x,z,y)
    },
    advanceStreetLifts(p:Eye & {y:number},dt:number){
      for(const station of nearby(p.x,p.z))station.advanceStreetLifts(p,dt)
    },
    canSave(p:Eye & {y:number}){return nearby(p.x,p.z).every(s=>s.canSave(p))}}
}
