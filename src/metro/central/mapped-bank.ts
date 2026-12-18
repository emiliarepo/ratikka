import {CanvasTexture,Group,Plane,SRGBColorSpace,Vector3} from 'three'
import {escalatorHeight,escalatorSpeed,createEscalator} from '../escalator/index.js'
import {createKompassFinish} from './kompass-finish.js'
import {createKompassUpperBacking} from './kompass-upper-backing.js'
import {createCompassSideBank,type CompassSide} from './compass-side-bank.js'
import {createSquareStair,squareStairLocal,squareStairRun} from './square-stair.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'

// The centreline is the average of OSM ways 1113147176 and 1113147178,
// projected to the city's grid. Rise uses the existing packed decks, not
// guessed heights from the passenger map.
export const centralBankFoot=[-342.92,-22,-58.664] as const
export const centralBankHead=[-305.017,-4.2,-60.418] as const
const dx=centralBankHead[0]-centralBankFoot[0],dz=centralBankHead[2]-centralBankFoot[2]
const rise=centralBankHead[1]-centralBankFoot[1]
export const centralBankRun=Math.hypot(dx,dz)
const tx=dx/centralBankRun,tz=dz/centralBankRun
const width=7.2,side=width/2
export const centralBankWorld=([s,y,d]:Point):Point=>
  [centralBankFoot[0]+s*tx-d*tz,centralBankFoot[1]+y,centralBankFoot[2]+s*tz+d*tx]
export function centralBankLocal([x,y,z]:Point):Point{
  const a=x-centralBankFoot[0],b=z-centralBankFoot[2]
  return [a*tx+b*tz,y-centralBankFoot[1],-a*tz+b*tx]
}

/** The already-authored, under-deck Compass floor and both shoulders.
 * Shared by the A/B native link only; never hide water in the forecourt. */
export function centralCompassDry(x:number,z:number){
  const [s,,d]=centralBankLocal([x,.2,z])
  return s>=centralBankRun-9&&s<=centralBankRun+13&&Math.abs(d)<=13.2
}
export function centralCompassSeaCut(){
  const n=(v:number)=>v.toFixed(7),[x,,z]=centralBankFoot
  return `{vec2 p=vSurface.xz-vec2(${n(x)},${n(z)});
    float s=dot(p,vec2(${n(tx)},${n(tz)})),d=dot(p,vec2(${n(-tz)},${n(tx)}));
    if(s>=${n(centralBankRun-9)}&&s<=${n(centralBankRun+13)}&&abs(d)<=13.2)discard;
  }`
}

export const centralBankStation='1000103'
// Plan footprint of this one opening. Used on the room material only, never
// as a screen mask or as a clipping plane on a train or on the city.
export function centralBankCut(){
  const [x,y,z]=centralBankFoot
  const to=new Vector3(tx,0,tz),sideways=new Vector3(-tz,0,tx)
  const origin=new Vector3(x,y,z),s=origin.dot(to),d=origin.dot(sideways)
  return [new Plane(to.clone().negate(),s-1.6),new Plane(to,s*-1-centralBankRun-5),
    new Plane(sideways.clone().negate(),d-3.68),new Plane(sideways,-d-3.68),
    new Plane(new Vector3(0,-1,0),y+2.6)]
}
export function centralBankContains([x,y,z]:Point){
  const [s,h,d]=centralBankLocal([x,y,z])
  const shaft=s>=-.02&&s<=centralBankRun&&Math.abs(d)<3.64
  // Only test upper rooms from their own levels; don't steal the footprint
  // of the platform 18 metres below the public floor.
  const hall=h>rise-.28&&s>=centralBankRun-9&&s<=centralBankRun+13&&Math.abs(d)<=13.2
  return shaft||hall
}

// One reusable world-space escalator and two physical comb aprons. This is
// the central fixture, not a second fake stair placed at the platform.
export function createMappedCentralBank(quality:'light'|'high',enclosed=false,streetSides?:ReadonlySet<CompassSide>,openNorthBalcony=false,upperBacking=true){
  const group=new Group(),bank=createEscalator({run:centralBankRun,rise,width,quality,lanes:4})
  group.name='Rautatientori · mapped main escalators'
  bank.group.position.set(...centralBankFoot)
  bank.group.rotation.y=Math.atan2(-tz,tx)
  group.add(bank.group)
  const geometry=new Batch(centralBankWorld)
  const end=centralBankRun
  // Outer lip geometry and the after-probe enclosure must agree on the
  // exact same openings. No new panels close the active A or B mouths.
  const hallDoor=(side:number)=>side<0&&streetSides?.has('A')?[29.6,openNorthBalcony?38.94:34.3] as const:
    side>0&&streetSides?.has('B')?[28,32.4] as const:undefined
  geometry.quad([-5,0,-side],[.02,0,-side],[.02,0,side],[-5,0,side],0xa7a4a0)
  const apronEnd=enclosed?end+.005:end+5
  geometry.quad([end-.02,rise,-side],[apronEnd,rise,-side],[apronEnd,rise,side],[end-.02,rise,side],0xa7a4a0)
  // The lower and upper aprons of the mapped square-side stair belong to
  // this very scene. Keep the far upper edge a physical barrier until it
  // has an actual onward passage.
  const squareStair=enclosed&&!streetSides?createSquareStair():undefined
  if(squareStair)group.add(squareStair.group)
  const sideBanks=streetSides?Array.from(streetSides,side=>createCompassSideBank(side,quality)):[]
  if(sideBanks.length)group.add(...sideBanks.map(b=>b.group))
  let banner:CanvasTexture|undefined,disposeBanner:(()=>void)|undefined
  if(enclosed){
    const skin=0x9d8b7b,dark=0x343238
    const n=Math.ceil(end/1.1)
    for(let i=0;i<n;i++){
      const a=i*end/n,b=(i+1)*end/n
      const u=escalatorHeight(a,end,rise),v=escalatorHeight(b,end,rise)
      for(const k of [-1,1]){
        const d=k*3.65
        geometry.quad([a,u-.55,d],[b,v-.55,d],[b,v+3.45,d],[a,u+3.45,d],skin,[.63,.69,.97,.98])
        const e=d-k*.17
        geometry.quad([a,u+3.24,e],[b,v+3.24,e],[b,v+3.3,e],[a,u+3.3,e],0xfff0cf,[1.34,1.34,1.34,1.34])
      }
      geometry.quad([a,u+3.47,-3.65],[b,v+3.47,-3.65],[b,v+3.47,3.65],[a,u+3.47,3.65],dark,[.76,.86,.92,.72])
      geometry.box(a+.052,u+3.365,0,.074,.109,7.3,0x1f2227)
    }
    for(const k of [-1,1]){
      geometry.box(-.98,0,k*3.55,.18,3.41,.4,0x39464d)
    }
    // The operator photo shows opened leaves below a ribbed dark head and
    // red names, not an opaque board where the stairs should be visible.
    geometry.box(-.98,2.52,0,.24,1.66,7.44,0x222328)
    geometry.box(-.98,2.53,0,.253,.205,7.46,0xca3026)
    geometry.box(-.98,2.41,0,.255,.116,7.46,0xc0cfcc)
    for(let i=0;i<78;i++)geometry.box(-1.111,2.77,(i-38.5)*.094,.026,1.41,.039,0x39383a)
    for(const d of [-3.58,-1.8,0,1.8,3.58]){
      for(const end of [-1.12,-.19])geometry.box(end,0,d,.055,2.41,.056,0x576369)
      geometry.box(-.655,2.365,d,.94,.045,.055,0x697176)
      geometry.box(-.655,.36,d,.94,.042,.054,0x677479)
      geometry.box(-.42,1.05,d,.36,.065,.09,0xb3b6b0)
    }
    if(typeof document!=='undefined'){
      const label=document.createElement('canvas')
      label.width=1024;label.height=64
      const ctx=label.getContext('2d')!
      ctx.fillStyle='#bd241b';ctx.fillRect(0,0,1024,64)
      ctx.fillStyle='#fff8e9';ctx.font='bold 34px sans-serif';ctx.textAlign='center'
      ctx.fillText('Rautatientori  ·  Järnvägstorget  ·  Central Railway Station',512,44,990)
      banner=new CanvasTexture(label);banner.colorSpace=SRGBColorSpace
      const bannerBatch=new Batch(centralBankWorld,banner)
      bannerBatch.quad([-1.112,2.55,-3.69],[-1.112,2.55,3.69],[-1.112,2.734,3.69],[-1.112,2.734,-3.69],0xffffff)
      disposeBanner=bannerBatch.finish(group)
    }
    const floor=rise,back=end+13,edge=13.2
    // Portal spans are in the main bank coordinate frame. They only cut
    // above the upper gallery floor; the lower hall retains its perimeter.
    // K uses the measured upper corridor across the existing north wall.
    // Its footprint crosses the 19 cm wall from s≈34.4 to 38.83. Extend
    // only the top opening; the lower Compass boundary still stands.
    const shaft=(k:number)=>streetSides?(hallDoor(k)?[k<0?29.6:28,39.6]:undefined):
      k<0?[end-7.4,end+2.55]:undefined
    const highSide=8.05,oldOuter=11.72
    const stone=0x9c9b96, beam=0xa9a39a, lining=0x665d54, ceiling=0x69655e
    const square=(a:number,b:number,l:number,r:number,y:number,color:number)=>
      geometry.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],color)
    // Leave the actual staircase opening in the west of Kompassitaso.
    // The lower concourse shares one continuous floor with both banks'
    // mouths. The street approaches are still closed in this fixture.
    square(end+.005,back,-edge,edge,floor,stone)
    for(const k of [-1,1]){
      const [l,r]=k<0?[-edge,-3.7]:[3.7,edge]
      square(end-9,end+.005,l,r,floor,stone)
      geometry.box(end-4.5,floor,k*3.77,9,1.08,.14,0x444645)
      geometry.box(end-9,floor,k*8.46,.17,4.71,9.52,lining)
      const wall=(lo:number,hi:number,height:number)=>{
        if(hi>lo)geometry.box((lo+hi)/2,floor,k*edge,hi-lo,height,.19,lining)
      }
      const door=hallDoor(k),well=shaft(k)
      if(door){
        const [l,h]=door
        wall(end-9,l,4.71);wall(h,back,4.71);wall(Math.max(l,end-9),h,3.39)
      }else wall(end-9,back,4.71)
      const slab=(lo:number,hi:number)=>{
        if(hi>lo)geometry.box((lo+hi)/2,floor+3.38,k*10.86,hi-lo,.34,4.41,beam)
      }
      if(well){
        slab(end-8.8,well[0])
        slab(well[1],end+12)
        // The small legacy fixture had a fixed rim. The two surveyed
        // landings instead carry the upper floor in their own mesh.
        if(!streetSides)geometry.box((well[0]+well[1])/2,floor+3.38,-12.36,well[1]-well[0],.34,1.28,beam)
      }else slab(end-8.8,end+12)
      geometry.box(end+1.6,floor+3.63,k*8.65,20.8,.065,.09,0x3e4543)
      for(let u=end-7.9;u<end+11.5;u+=2.08){
        geometry.box(u,floor+3.68,k*8.65,.05,1.03,.06,0x737973)
        geometry.box(u,floor+3.23,k*8.8,.92,.07,.29,0xfff0cc)
      }
    }
    // Match the broad low coffered ceiling and column rhythm in the
    // operator photograph, without pretending these are surveyed walls.
    const cuts=[...new Set([end-9,back,...[-1,1].flatMap(k=>[...shaft(k)??[],...hallDoor(k)??[]])
      .filter(s=>s>end-9&&s<back)])].sort((a,b)=>a-b)
    const raised=(s:number,d:number)=>{
      const well=shaft(Math.sign(d)),door=hallDoor(Math.sign(d))
      return Math.abs(d)>highSide&&(
        !!door&&s>=door[0]-.09&&s<=door[1]+.09||
        !!well&&s>=well[0]-.09&&s<=well[1]+.09&&(!!streetSides||Math.abs(d)<oldOuter+.09))
    }
    const bands=streetSides?[-edge,-highSide,highSide,edge]:[-edge,-oldOuter,-highSide,highSide,edge]
    for(let n=1;n<cuts.length;n++)for(let v=1;v<bands.length;v++){
      const a=cuts[n-1],b=cuts[n],l=bands[v-1],r=bands[v]
      square(a,b,l,r,floor+(raised((a+b)/2,(l+r)/2)?6.6:4.8),ceiling)
    }
    for(let d=-12.6;d<13;d+=2.1)
      for(let n=1;n<cuts.length;n++){
        const a=cuts[n-1],b=cuts[n]
        if(!raised((a+b)/2,d))geometry.box((a+b)/2,floor+4.52,d,b-a,.29,.17,beam)
      }
    for(let u=end-8;u<back;u+=2.22)for(let v=1;v<bands.length;v++){
      const l=bands[v-1],r=bands[v]
      if(!raised(u,(l+r)/2))geometry.box(u,floor+4.52,(l+r)/2,.17,.29,r-l,beam)
    }
    if(!streetSides)geometry.box(end+1.65,floor+3.4,-9.95,.18,2.44,3.55,0x615f5a)
    for(const u of [end+.9,end+8.9])for(const d of [-5.7,5.7])
      geometry.box(u,floor,d,.7,4.53,.76,0xb0a99b)
    geometry.box(back,floor,0,.19,4.8,26.45,lining)
    // The compass laid flush with the tiled circulation floor.
    const su=end+7.61,cv=0
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8
      const p=(a:number,r:number):Point=>[su+r*Math.cos(a),floor+.004,cv+r*Math.sin(a)]
      const inner=p(a,0),tip=p(a,i%2?2.45:3.85),tipB=p(b,2.38)
      geometry.quad(inner,tip,tipB,p(b,.015),i%2?0x686665:0x525253)
    }
    for(const d of [-2.24,2.24]){
      geometry.box(end+2.45,floor,d,.23,1.14,.28,0x4a4b49)
      geometry.box(end+2.45,floor+1.09,d,.245,.09,.3,0x245d92)
    }
  }
  const disposeAprons=geometry.finish(group)
  const probe=eastMeshProbe(group)
  // Visible shop fronts and finish are not collision surrogates. The probe
  // has already indexed the actual structural mesh at this point.
  const finish=streetSides&&createKompassFinish(centralBankWorld,{end,floor:rise,quality})
  if(finish)group.add(finish.group)
  const backing=upperBacking&&enclosed&&streetSides?.has('A')&&streetSides.has('B')&&
    createKompassUpperBacking(centralBankWorld,{end,floor:rise,half:13.2,open:hallDoor})
  if(backing)group.add(backing.group)
  const contact:StationContact={
    floor(from,x,z){
      const [s,,d]=centralBankLocal([x,from[1],z])
      const [,,old]=centralBankLocal(from)
      const lane=(v:number)=>Math.min(3,Math.max(0,Math.floor((v+side)/1.8)))
      if(s>0&&s<end&&Math.abs(d)<3.66){
        const y=centralBankFoot[1]+escalatorHeight(s,end,rise)
        const inside=Math.abs(d-(lane(d)-1.5)*1.8)<=.48
        if(!inside||Math.abs(y-from[1])>.20)return
        // Adjacent lanes cannot be crossed through a divider.
        if(lane(d)!==lane(old)&&Math.abs(old)<side)return
        return y
      }
      for(const b of sideBanks){
        const p:Point=[x,from[1],z],[s,,d]=b.frame.local(p)
        // The combs meet the shared hall floor and must use its wider
        // support samples. Only the inclined moving lane owns a slope.
        if(s>0&&s<b.frame.run&&Math.abs(d)<1.82&&b.frame.contains(p))return b.contact.floor(from,x,z)
      }
      if(squareStair){
        const y=squareStair.contact.floor(from,x,z)
        if(y!==undefined)return y
        const [u,h,v]=squareStairLocal([x,from[1],z])
        // No gallery/slab fallback can catch a walker inside the shaft.
        if(u>0&&u<squareStairRun&&h>.24&&Math.abs(v)<1.44)return
      }
      return probe.contact(from,x,z)
    },
    obstructed(from,to){return sideBanks.some(b=>b.contact.obstructed(from,to))||probe.body(from,to,false)},
    carry(p){
      for(const b of sideBanks){const carry=b.contact.carry?.(p);if(carry)return carry}
      const [s,,d]=centralBankLocal(p)
      if(s<=.55||s>=end-.55||Math.abs(d)>=side)return
      const speed=escalatorSpeed(end,rise)*(d<0?-1:1)
      return {x:tx*speed,z:tz*speed}
    },
  }
  return {group,contact,renderedFloor:probe.renderedFloor,update(time:number){bank.update(time);for(const b of sideBanks)b.update(time);group.updateMatrixWorld(true)},
    dispose(){if(backing)backing.dispose();if(finish)finish.dispose();disposeAprons();disposeBanner?.();banner?.dispose();squareStair?.dispose();for(const b of sideBanks)b.dispose();bank.dispose();group.removeFromParent();group.clear()}}
}
