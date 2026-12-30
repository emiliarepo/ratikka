import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,cos,cross,dot,exp,float,floor,fract,length,max,min,mix,mod,positionGeometry,renderGroup,select,sin,smoothstep,step,
  uniformArray,varying,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {dryRooms,MOST_BODIES} from './dry.js'
import type {Display} from './gpu/display.js'
import {number,pair,triple} from './gpu/nodes.js'
import type {Cabin} from './optics/cinema.js'
import type {Cover} from './optics/cover.js'
import {lampAir} from './lamplight.js'
import type {Sky,SkyTime} from './weather.js'
import {falling} from './wetness.js'
import {behindAt,storm} from './storm.js'
import {stormy} from './sky.js'
import {blowAt,wind as gusts} from './wind.js'

/** Drops around the eye on Light and Medium, on phones, on High, and on Ultra. */
const FEW=2800,PHONE=9000,MANY=36000,MOST=60000
/** Metres across the two cubes of drops. The wide one makes the rain at the end of the street. */
const NEAR=30,WIDE=84
/** Seconds for which the eye holds a drop, and a flake. */
const HELD=.028,FLAKE=.007
/** Metres behind the edge of a storm at which its first drops fall and its wall of water stands. */
const DROPS=90,WALL=400
/** Metres a second of a strong wind between houses. */
const GALE=5.6

/** How the rain goes past the eye: metres a second in the world, how far it has fallen that way, and how hard it rains. */
export const rainPast={way:new T.Vector3(0,-7,0),gone:0,amount:0}

/** Where rain and snow go when the city itself is put together from several pictures: a drop is somewhere else in each of them. `clear` tells
 * how much shows of what is so many metres along the view. */
export interface Over {scene:T.Scene;clear(ahead:Node<'float'>):Node<'float'>}

/** Rooms in one frame, turned from the axes of the city, where nothing falls. */
export interface Shelter {x:number;z:number;cos:number;sin:number;boxes:readonly {u0:number;u1:number;v0:number;v1:number;top:number}[]}

// Tile two seeded cubes about the observer. World-space drift avoids
// gluing the drops to the windscreen. The opaque depth buffer hides indoor rain,
// and the map of `cover` ends each drop at the roof above it.
export function showers(scene:T.Scene,sky?:Sky,display?:Display,cover?:Cover,phone=false,shelter?:Shelter,over?:Over){
  let state=1292
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  const rich=!!cover&&!phone,steps=rich?MOST:phone?PHONE:FEW, data=new Float32Array(steps*4)
  for(let i=0;i<steps;i++){
    // The first drops are the near cube of old. The rest are mostly far. A negative share marks those.
    const far=i>=FEW&&i%5>1,box=far?WIDE:NEAR
    data.set([rand()*box,rand()*box,rand()*box,far?-rand()-.001:rand()],i*4)
  }
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,-.5,1,0,.5,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  g.setAttribute('seed',new T.InstancedBufferAttribute(data,4))
  g.instanceCount=FEW
  const outside=number(),/** How far the drops keep to the way of the wind, whatever the tram does. */leans=number(),lampShare=number(),mapped=number(),sunk=number(),pour=number(),tm=number(),flakes=number(),night=number(),roof=number(),blown=pair(),wind=pair(),carry=triple(),high=sky?.u.high??number(),under=sky?.u.cover??number()
  const rooms=dryRooms(),dry=number()
  const list=(values:T.Vector4[])=>uniformArray(values,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'vec4'>}
  const floors=list(rooms.a),ways=list(rooms.b)
  const given=attribute<'vec4'>('seed','vec4'),seed=vec4(given.xyz,abs(given.w)),wide=step(given.w,0)
  // Use the same flakes closer to the eye on a small screen. The far
  // cube overlaps the near one before its edges fade out.
  const box=phone?mix(mix(NEAR,23,flakes),mix(WIDE,49,flakes),wide):mix(NEAR,WIDE,wide)
  const half=box.mul(.5),one=float(1),corner=positionGeometry
  const shown=varyingProperty('float','rainShown'),lit=varyingProperty('vec3','rainLit'),blurred=varyingProperty('float','rainBlurred'),slim=varyingProperty('float','rainSlim'),across=varying(vec2(corner.x,corner.y.sub(.5))),deep=varyingProperty('float','rainAhead')
  const mat=new NodeMaterial()
  Object.assign(mat,{name:'Rain',transparent:true,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  mat.vertexNode=Fn(()=>{
    // Few drops are large. Those fall fast, and small ones drift with every gust.
    const heavy=mix(seed.w.mul(seed.w),seed.w.sqrt(),pour).toVar(),light=mix(1.15,.7,heavy).toVar(),fall=mix(mix(5.2,9.4,heavy),seed.w.mul(.5).add(.8),flakes).toVar()
    const p=(phone?seed.xyz.mul(box.div(mix(NEAR,WIDE,wide))):seed.xyz).add(vec3(blown.x.mul(light),fall.negate().mul(tm),blown.y.mul(light))).toVar()
    p.xz.addAssign(flakes.mul(.53).mul(vec2(sin(seed.y.add(tm.mul(.78))),cos(seed.z.add(tm)))))
    p.assign(mod(p.sub(cameraPosition).add(half),box).sub(half))
    const range=length(p).toVar()
    const overlap=phone?mix(1,.75,flakes):float(1)
    const outer=mix(1,smoothstep(overlap.mul(8),overlap.mul(15),range),wide)
    const close=smoothstep(8,1.5,range).mul(outside).mul(flakes.oneMinus()).toVar(),alpha=smoothstep(mix(.17,2.1,roof),mix(1.3,3.8,roof),range).mul(one.sub(smoothstep(half.mul(.66),half,range)).mul(outer)).mul(heavy.mul(.62).add(.38)).toVar()
    const at=p.add(cameraPosition).toVar(),mv=cameraViewMatrix.mul(vec4(at,1)).toVar(),ahead=mv.z.negate()
    // Most drops are beside or behind the eye, or too far off to see. They ask for no roof and no lamp, and fold up
    // outside the picture. A streak or a soft flake reaches less than 1.5 m past the middle of its drop.
    const drip=float(0).toVar(),place=vec4(2,2,2,1).toVar(),edge=cameraProjectionMatrix.mul(vec4(abs(mv.x).sub(1.5),abs(mv.y).sub(1.5),mv.z,1)).toVar(),room=max(ahead,0).add(.1)
    If(alpha.greaterThan(.002).and(ahead.greaterThan(-1.5)).and(edge.x.lessThan(room)).and(edge.y.lessThan(room)),()=>{
      if(cover){
        const open=cover.open(at).toVar()
        // Under the edge of a roof, an awning or a shelter some drops gather and fall, large and straight down.
        If(open.lessThan(.5).and(flakes.lessThan(.5)).and(wide.lessThan(.5)).and(seed.w.greaterThan(.58)),()=>{
          for(const [x,z] of [[.3,.1],[-.3,-.1],[-.1,.3],[.1,-.3]])open.assign(max(open,cover.open(at.add(vec3(x,0,z)))))
          drip.assign(open)
        })
        alpha.mulAssign(open)
        // Vehicles are not on that map, as they move. No drop falls inside one, which shows through doors and windows.
        Loop(MOST_BODIES,({i})=>{
          If(float(i).greaterThanEqual(dry),()=>{Break()})
          const floor=floors.element(i),way=ways.element(i).toVar(),off=at.sub(floor.xyz).toVar(),along=dot(off.xz,way.xz).toVar()
          const aside=abs(off.x.mul(way.z).sub(off.z.mul(way.x))),up=off.y.sub(along.mul(way.y)).toVar()
          If(abs(along).lessThan(1).and(aside.lessThan(way.w)).and(up.greaterThan(-.5)).and(up.lessThan(floor.w)),()=>{alpha.assign(0);Break()})
        })
      }
      // The rain of a storm ends at a line in the street, which comes closer.
      // Before that line only single heavy drops fall.
      if(!phone&&stormy())If(storm.on.greaterThan(0),()=>{
        const behind=behindAt(at.xz.sub(cameraPosition.xz)).toVar(),share=smoothstep(DROPS,DROPS+60,behind).mul(.06).add(smoothstep(WALL,WALL+40,behind).mul(.94))
        alpha.mulAssign(step(one.sub(share),seed.w))
      })
      // The halls that people walk into are dry on every device, also where no map of roofs is drawn.
      if(shelter){
        const d=at.xz.sub(vec2(shelter.x,shelter.z)).toVar()
        const u=d.x.mul(shelter.cos).sub(d.y.mul(shelter.sin)).toVar(),v=d.x.mul(shelter.sin).add(d.y.mul(shelter.cos)).toVar()
        for(const {u0,u1,v0,v1,top} of shelter.boxes)
          alpha.mulAssign(select(u.greaterThan(u0).and(u.lessThan(u1)).and(v.greaterThan(v0)).and(v.lessThan(v1)).and(at.y.lessThan(top)),0,1))
      }
      // Somebody in the street sees fewer single drops close by, and beyond them a grey veil.
      alpha.mulAssign(mix(1,select(wide.greaterThan(.5),.8,step(.6,fract(seed.x.mul(7.31).add(seed.z.mul(3.17))))),outside.mul(flakes.oneMinus())))
      // Lamps light the drops around them.
      lit.assign(vec3(0))
      const sight=p.div(range).toVar()
      if(phone)If(alpha.greaterThan(.01).and(lampShare.greaterThan(0)),()=>{lit.assign(lampAir(at).mul(1.6))})
      if(rich)If(alpha.greaterThan(.01).and(lampShare.greaterThan(0)),()=>{
        display?.lamps?.around(at,(place,light)=>{
          const delta=place.xyz.sub(at).toVar(),d=dot(delta,delta).toVar(),reach=floor(place.w).div(16),share=max(0,one.sub(d.div(reach.mul(reach)))).toVar()
          // A drop throws most light onwards, so rain shines between the eye and a lamp. A headlight only lights what is ahead of it.
          const onwards=dot(delta,sight).div(d.sqrt().max(.01)),ahead=mix(mix(smoothstep(.2,.99,onwards).mul(4.6).add(1.1),smoothstep(.72,.995,onwards).mul(4.2).add(.12),outside),smoothstep(.2,1,onwards).add(.7),flakes)
          lit.addAssign(light.rgb.mul(share.mul(share)).div(d.add(6)).mul(ahead).mul(select(light.w.greaterThan(0),.03,1)))
        })
      })
      // A flake right before the eye is out of focus: wide, soft and faint.
      // So is a drop, for somebody in the street.
      blurred.assign(max(one.sub(smoothstep(1.6,7,range)).mul(flakes),close))
      alpha.mulAssign(mix(1,mix(.3,.16,flakes),blurred))
      // Sheets of rain drift down the street with the gusts.
      alpha.mulAssign(sin(at.x.sub(blown.x).mul(.13).add(at.y.mul(.05))).mul(sin(at.z.sub(blown.y).mul(.11).add(1.3))).mul(.5).mul(flakes.oneMinus()).add(1))
      // What the eye sees is the way of a drop past the camera while it looks: down with the wind, and towards a tram at speed.
      const calm=drip.oneMinus(),trail=cameraViewMatrix.mul(vec4(vec3(wind.x.mul(light).mul(calm),fall.negate(),wind.y.mul(light).mul(calm)).sub(carry).mul(mix(HELD,FLAKE,flakes)),0)).xyz.negate().toVar()
      // Rain looks parallel from a place in the street, all leaned over to one side by the wind.
      If(leans.mul(flakes.oneMinus()).greaterThan(0),()=>{
        const breeze=length(wind).mul(light)
        trail.x.addAssign(select(trail.x.lessThan(0),breeze.mul(-HELD),breeze.mul(HELD)).mul(leans).mul(.75))
        trail.z.mulAssign(mix(1,.1,leans))
      })
      trail.mulAssign(outside.mul(flakes.oneMinus()).mul(close.mul(1.6).add(1.1)).add(1))
      const back=mv.xyz.div(range.negate()).toVar(),path=trail.sub(back.mul(dot(trail,back))).toVar()
      // Right before the eye a long streak would cross the whole picture.
      const long=length(path).toVar(),kept=min(1,range.mul(outside.mul(.2).add(.09)).div(max(long,.0001))).toVar()
      trail.mulAssign(kept)
      long.mulAssign(kept)
      const along=path.add(cameraViewMatrix.mul(vec4(0,.0001,0,0)).xyz).normalize().toVar(),aside=cross(along,back).toVar()
      // A far drop is thinner than a pixel. It keeps a pixel's width and gives up as much of its light.
      const thick=mix(min(heavy.mul(.0052).add(.0034).mul(drip.mul(.6).add(1)).mul(close.mul(4.5).add(1)),range.mul(close.mul(.009).add(.0016))),seed.w.mul(.03).add(.018).mul(blurred.mul(.7).add(1)),flakes).toVar(),grown=max(1,range.mul(mix(outside.mul(.0007).add(.00085),.0018,flakes)).div(thick)).toVar()
      alpha.divAssign(grown.pow(mix(.45,.35,flakes)))
      thick.mulAssign(grown)
      slim.assign(thick.div(long.add(thick)))
      mv.xyz.addAssign(trail.mul(corner.y).add(along.mul(corner.y.sub(.5)).add(aside.mul(corner.x)).mul(thick)))
      // Under a deck that the map leaves out, only the drops close by go. Rain out in the open still shows.
      const near=cover?one.sub(smoothstep(7,22,range).mul(mapped)):one
      shown.assign(alpha.mul(one.sub(high.mul(smoothstep(.01,.92,under)).mul(near))).mul(one.sub(sunk)))
      if(over)deep.assign(mv.z.negate())
      place.assign(cameraProjectionMatrix.mul(mv))
    })
    return place
  })()
  // A drop shows a small wide picture of the whole street. Before the sky it hardly shows, and by night only lamps bring it out.
  const air=sky?mix(sky.u.skyMid,sky.u.horizon,.4):mix(vec3(.74,.82,.92),vec3(.05,.07,.10),night)
  /** How fast the light of lamps in a drop grows, and the most of it. */
  const streak=(lamp=2.1,most=1.6)=>Fn(()=>{
    // A streak with round ends. A flake that hardly moves is a dot.
    const off=vec2(across.x,max(0,abs(across.y).sub(.5).add(slim.mul(.5))).div(max(slim,.001))).toVar()
    const v=shown.mul(one.sub(smoothstep(mix(mix(.05,.15,flakes),0,blurred),.5,length(off)))).toVar()
    // A falling drop trembles, which leaves its streak in beads.
    v.mulAssign(sin(across.y.div(slim.max(.004)).mul(.55)).mul(.22).mul(flakes.oneMinus()).mul(outside.oneMinus()).add(1))
    const soft=one.sub(exp(lit.mul(lampShare).mul(mix(lamp,1,flakes)).negate())).mul(most<1.6?mix(most,1.6,flakes):most),cover=v.mul(mix(mix(.34,.17,night).mul(outside.mul(-.42).add(1)),phone?1:.92,flakes))
    const tint=mix(air,mix(vec3(.81,.88,.95),vec3(.21,.30,.42),night),flakes)
    return vec4(tint.mul(cover).add(soft.mul(v).mul(mix(outside.mul(-1.05).add(1.7),.9,flakes))),cover)
  })()
  mat.fragmentNode=streak()
  let above:NodeMaterial|undefined
  if(over){
    above=new NodeMaterial()
    // On High the pictures before take up to half of the light from a bright drop. Nothing does here, and each one glared.
    Object.assign(above,{name:'Rain over the city',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,vertexNode:mat.vertexNode,fragmentNode:streak(2.7,.8).mul(over.clear(deep))})
  }
  const rain=new T.Mesh(g,mat)
  rain.name='Sade'
  rain.renderOrder=9000
  rain.frustumCulled=false
  scene.add(rain)
  const before=new T.Vector3(),way=new T.Vector3()
  let last=NaN
  /** Follow the wind and the camera. After a cut, drops fall as if it stood still. */
  function drift(time:number,eye?:T.Camera){
    // Without an eye it is the wind of the middle of the city.
    const dt=time-last,gust=GALE*(eye?blowAt(eye.position.x,eye.position.z):gusts.strength.value)
    last=time
    wind.value.copy(gusts.way.value).multiplyScalar(gust)
    const flows=dt>0&&dt<.5
    if(flows)blown.value.set((blown.value.x+wind.value.x*dt)%8192,(blown.value.y+wind.value.y*dt)%8192)
    if(!eye)return
    way.setFromMatrixPosition(eye.matrixWorld)
    const cut=!flows||before.distanceTo(way)>45*dt
    before.subVectors(way,before).divideScalar(flows?dt:1)
    if(cut)carry.value.set(0,0,0)
    // A camera that glides along outside shows the rain as somebody who stands there sees it. The heavy drops of a storm
    // fall too fast for a tram to make them come out of one point.
    else carry.value.lerp(before.multiplyScalar(1-leans.value),1-Math.exp(-dt/.08))
    before.copy(way)
    rainPast.way.set(wind.value.x-carry.value.x,-7-carry.value.y,wind.value.y-carry.value.z)
    if(flows)rainPast.gone=(rainPast.gone+rainPast.way.length()*dt)%4096
  }
  return Object.assign(function update(ctx:Pick<SkyTime,'time'|'weather'|'turning'|'wind'>&{night:number,below?:number,cabin?:Cabin|null},view:{view:string},quality=0,eye?:T.Camera,vehicles:Iterable<T.Object3D>=[]){
    const amount=falling(ctx)
    rainPast.amount=ctx.weather==='snow'?0:amount*(1-(ctx.below??0))
    rain.visible=amount>0&&(ctx.below??0)<.98
    // On High the mist of the open air asks for the roofs of stations too.
    if(eye)cover?.update(eye,rain.visible||rich&&quality>=2,rain.visible&&rich&&quality>=2)
    if(!rain.visible)return
    // The edge of a storm is cut in the shader, and needs all drops.
    const count=!phone&&storm.on.value&&storm.behind.value<WALL+170?1:amount
    g.instanceCount=Math.ceil((phone?PHONE:!rich||quality<2?FEW:quality>2?MOST:MANY)*count)
    if(eye)dry.value=rooms.collect(vehicles,eye.position,(phone||rich&&quality>=2?WIDE:NEAR)/2,ctx.cabin)
    mapped.value=quality<2?0:1
    const apart=!!above&&quality>2,home=apart&&over?over.scene:scene
    if(rain.parent!==home){
      home.add(rain)
      rain.material=apart&&above?above:mat
    }
    sunk.value=ctx.below??0
    pour.value=storm.pour.value
    lampShare.value=quality<2&&!phone?0:ctx.night*.9
    drift(ctx.time,eye)
    // Seconds of the day are too coarse for a card. Whoever sees the drops jump once in an hour has good eyes.
    tm.value=ctx.time%4096
    night.value=ctx.night
    flakes.value=ctx.weather==='snow'?1:0
    outside.value=!phone&&view.view==='exterior'?1:0
    leans.value=Math.max(outside.value,phone?0:Math.min(1,storm.pour.value*3))
    roof.value=['cab','saloon','aisle'].includes(view.view)?1:0
  },{rain})
}
