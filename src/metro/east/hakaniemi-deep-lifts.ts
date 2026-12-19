import {Group,Plane,ShapeUtils,Vector2,Vector3} from 'three'
import {joinStationContact} from '../access/street-portal.js'
import type {StationContact} from '../access/walk-surface.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import {createLiftCar} from '../access/lift-car.js'
import {hakaniemiNorthHallLevel,hakaniemiNorthPlatform} from './hakaniemi-north-fit.js'

type XY=readonly [number,number]
export const hakaniemiDeepLevels=[hakaniemiNorthHallLevel,hakaniemiNorthPlatform] as const
const y=hakaniemiNorthPlatform, half=.81,depth=.98,clear=.541
// OSM 192045177: north at K1, south on platform level. They are two different
// through-cars, not stops on the short B street lift or on the −2 stair bank.
export const hakaniemiDeepCars=[
  {id:'n14384364966',x:222.5427,z:-1279.0367,top:'w1580250904',bottom:'w1580250903'},
  {id:'n3044136850',x:224.3685,z:-1279.1022,top:'w1212157939',bottom:'w300327913'},
] as const
export const hakaniemiDeepSlots=hakaniemiDeepCars.map(({x,z}):readonly XY[]=>[
  [x-half-.025,z-depth-.024],[x+half+.025,z-depth-.024],
  [x+half+.025,z+depth+.024],[x-half-.025,z+depth+.024],
])
// Transverse gallery w560325309 runs between two original boarding
// strips. Preserve more than 0.35m clearance from the swept stock
// envelopes and bridge only the omitted start of the central deck.
export const hakaniemiDeepGallery:readonly XY[]=[
  [220.74,-1278.16],[228.55,-1278.16],[228.55,-1274.95],[226.84,-1274.95],
  [226.84,-1268.55],[222.66,-1268.55],[222.66,-1274.95],[220.74,-1274.95],
]
export const hakaniemiDeepCut=[222.62,226.88,-1270.11,-1267.79,-20.955,-17.70] as const
export function hakaniemiDeepOpening(){
  const [x,u,z,v,y,h]=hakaniemiDeepCut
  return [new Plane(new Vector3(-1,0,0),x),new Plane(new Vector3(1,0,0),-u),
    new Plane(new Vector3(0,0,-1),z),new Plane(new Vector3(0,0,1),-v),
    new Plane(new Vector3(0,-1,0),y),new Plane(new Vector3(0,1,0),-h)]
}
export function hakaniemiDeepFloor(x:number,z:number){
  const g=hakaniemiDeepGallery
  return x>g[0][0]&&x<g[1][0]&&z>=g[0][1]&&z<g[2][1]||
    x>g[5][0]&&x<g[4][0]&&z>=g[2][1]&&z<g[4][1]
}
export function createHakaniemiDeepBank(){
  const group=new Group(),gallery=new Group(),batch=new Batch(p=>p)
  group.name='Hakaniemi • native island north lift gallery'
  gallery.name='Hakaniemi • lower cross gallery and retained deck seam'
  group.add(gallery)
  const rings=hakaniemiDeepGallery,pt=([x,z]:XY,h:number):Point=>[x,y+h,z]
  const roof=2.94
  // The exact released platform end runs from [219.8076,-1269.2333] to
  // [229.7864,-1269.5994]. Its real floor remains, even in the notch.
  const deckEnd=(x:number)=>-1269.2333+(x-219.8076)*(-.3661)/9.9788
  const floorOutline=rings.map(([x,z],i):XY=>i===4||i===5?[x,deckEnd(x)-.005]:[x,z])
  for(const faces of [floorOutline,rings]){
    const ceiling=faces===rings
    for(const face of ShapeUtils.triangulateShape(faces.map(p=>new Vector2(...p)),[])){
      const [a,b,c]=face.map(i=>pt(faces[i],ceiling?roof:0))
      batch.quad(a,b,c,c,ceiling?0x424042:0xc2bbb1,ceiling?[.62,.66,.66,.66]:[.9,.95,.91,.91])
    }
  }
  batch.box((rings[4][0]+rings[5][0])/2,y+roof,rings[4][1]-.49,rings[4][0]-rings[5][0],.46,.98,0x353236)
  const slab=0xc6beb1,oxide=0x3f3c3b,steel=0x687477
  for(let i=1;i<13;i++){
    const z=rings[0][1]+i*.66
    const [x,x2]=z< -1274.95?[220.74,228.55]:[222.66,226.84]
    batch.box((x+x2)/2,y+.001,z,x2-x,.001,.009,0x897f74)
  }
  for(let i=-5;i<=5;i++){
    const x=224.75+i*.669,z=Math.abs(i)>3?-1274.95:deckEnd(x)-.006
    batch.box(x,y+.001,(z+rings[0][1])/2,.008,.001,z-rings[0][1],0x897f74)
  }
  for(const [i,a] of rings.entries()){
    if(i===4)continue // only opening onto the exact original island floor
    const b=rings[(i+1)%rings.length]
    // The two fitted landing doors occupy their own apertures on this side,
    // not a continuous fake mouth in front of the pair.
    const parts:readonly (readonly [XY,XY])[]=i===0?[
      [a,[hakaniemiDeepCars[0].x-.834,a[1]]],
      [[hakaniemiDeepCars[0].x+.834,a[1]],[hakaniemiDeepCars[1].x-.834,a[1]]],
      [[hakaniemiDeepCars[1].x+.834,a[1]],b],
    ]:[[a,b]]
    for(const [p,q] of parts){
      batch.quad(pt(p,0),pt(q,0),pt(q,.12),pt(p,.12),steel)
      const dx=q[0]-p[0],dz=q[1]-p[1],length=Math.hypot(dx,dz),n=Math.ceil(length/.74)
      const point=(k:number,h:number,inset=0)=>pt([p[0]+dx*k/n-dz*inset/length,p[1]+dz*k/n+dx*inset/length],h)
      for(let j=0;j<n;j++){
        const glow=.73+.34*Math.cos(2.42*j)**2
        batch.quad(point(j,.12),point(j+1,.12),point(j+1,2.34),point(j,2.34),slab,[.48,.58,glow,glow+.12])
        batch.quad(point(j,.12,.005),point(j+.014,.12,.005),point(j+.014,2.34,.005),point(j,2.34,.005),steel)
        for(let l=0;l<8;l++){
          const a=j+l/8,b=a+.043
          batch.quad(point(a,2.34,.013),point(b,2.34,.013),point(b,roof,.013),point(a,roof,.013),0x83796b,[.87,1.14,.73,.43])
        }
      }
      batch.quad(pt(p,2.34),pt(q,2.34),pt(q,roof),pt(p,roof),oxide)
      batch.quad(point(0,2.27,.011),point(n,2.27,.011),point(n,2.34,.011),point(0,2.34,.011),0xc43e28)
    }
    if(i===0)batch.quad(pt(a,2.49),pt(b,2.49),pt(b,roof),pt(a,roof),oxide)
  }
  for(const z of [-1277.26,-1275.63,-1273.49,-1271.18]){
    const w=z< -1274.95?2.64:1.39
    for(const k of [-1,1]){
      const x=224.76+k*w*.55
      batch.box(x,y+roof-.073,z,w,.065,.253,0x242226)
      batch.box(x,y+roof-.08,z,w-.071,.014,.178,0xfffcf4)
    }
  }
  // Dark linear delineation near each cab on the public approach. These
  // are fitted styling only; the real station finish remains underneath.
  for(const c of hakaniemiDeepCars)batch.box(c.x,y+.006,-1277.31,1.27,.008,.17,0x69625d)
  const disposeGallery=batch.finish(gallery),probe=eastMeshProbe(gallery)
  const cars=hakaniemiDeepCars.map((c,i)=>createLiftCar({cx:c.x,cz:c.z,width:half,depth,door:clear,levels:hakaniemiDeepLevels,
    upperSide:-1,travel:16.65,name:'Hakaniemi north lower bank '+c.id,cab:'Metro platform lift '+String(i+1),
    hint:'Hakaniemi north · platform lift '+String(i+1),destinations:['To north ticket hall','To Metro platform'],atBottom:i===1}))
  for(const car of cars)group.add(car.group)
  const lower=(at:Point)=>Math.abs(at[1]-y)<.16&&hakaniemiDeepFloor(at[0],at[2])
  const galleryContact:StationContact={
    floor(from,x,z){return lower([x,from[1],z])?y:undefined},
    obstructed:(from,to)=>probe.body(from,to),
    ownsFloor:lower,
    // Do not encode platform-level checkpoints in the provisional
    // added footprint; original island saves remain as before.
    canSave:at=>!lower(at),
  }
  const contact=joinStationContact(joinStationContact(cars[0].contact,cars[1].contact),galleryContact)
  return {group,contact,contains:(at:Point)=>lower(at)||cars.some(c=>c.contains(at)),
    update:()=>cars.forEach(c=>c.update()),liftStates:()=>cars.map(c=>c.state()),
    dispose(){for(const c of cars)c.dispose();disposeGallery();gallery.removeFromParent()}}
}
