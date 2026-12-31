import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,cos,cross,dot,exp,float,floor,fract,length,luminance,max,min,mix,mod,positionGeometry,renderGroup,screenSize,screenUV,select,sin,smoothstep,step,
  texture,uniformArray,varying,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {dryRooms,MOST_BODIES} from './dry.js'
import {airDrift} from './rain/air.js'
import type {Display} from './gpu/display.js'
import {beamOf} from './gpu/beam.js'
import {WINDOW} from './gpu/lamplight.js'
import {number,pair,triple} from './gpu/nodes.js'
import type {Cabin} from './optics/cinema.js'
import type {Cover} from './optics/cover.js'
import {lampAir} from './lamplight.js'
import type {Sky,SkyTime} from './weather.js'
import {falling} from './wetness.js'
import {behindAt,storm} from './storm.js'
import {blizzard,curtain} from './blizzard.js'
import {sticky} from './frost.js'
import {stormy} from './sky.js'
import {blowAt,wind as breath} from './wind.js'
import {wintry} from './winter-day.js'

/** Drops around the eye on Light and Medium, on phones, on High, and on Ultra. */
const FEW=2800,PHONE=9000,MANY=36000,MOST=60000
/** Metres across the two cubes of drops. The wide one makes the rain at the end of the street. */
const NEAR=30,WIDE=84
/** Seconds for which the eye holds a drop, and a flake, and for which the shutter of a camera is open on Ultra. */
const HELD=.028,FLAKE=.007,SHUTTER=1/60
/** Seconds of a falling drop that one picture holds on Ultra. An eye never sees a drop, only its way, and so does a film at 30 pictures a second. A short
 * bright dash is what a photograph with a flash shows. */
const WAY=1/30
/** The same on top for the flakes of a snowstorm, which the eye sees as short dashes. */
const DRIVEN=.011
/** The eye looks at things this many metres off. A drop closer than that is out of focus, at the lens by so many metres on top of its own width. */
const FOCUS=9,OPEN=.0035
/** Metres across the smallest flake on Ultra and how many times as wide the largest is as a power of e, each in deep frost and near zero, and what the eye
 * adds to one right before it. */
const FINE=[.0049,.0058],TEN=[1.65,2.45],NEARBY=.012
/** Seconds for which the shutter sees a flake on Ultra, which draws it into a short soft line. */
const SOFT=.012
/** Metres behind the edge of a storm at which its first drops fall and its wall of water stands. */
const DROPS=90,WALL=400
/** Metres a second of a strong wind between houses. */
const GALE=5.6

/** How the rain goes past the eye: metres a second in the world, how far it has fallen that way, and how hard it rains. */
export const rainPast={way:new T.Vector3(0,-7,0),gone:0,amount:0}

/** Where rain and snow go when the city itself is put together from several pictures: a drop is somewhere else in each of them. `clear` tells
 * how much shows of what is so many metres along the view. */
export interface Over {scene:T.Scene;clear(ahead:Node<'float'>):Node<'float'>
  /** The metres from there to what the eye sees behind it, below 0 if that stands before it. */
  rest(ahead:Node<'float'>):Node<'float'>
  /** Where in front of the eye the thing lies that shows at a place of the picture, counted from the lower left corner, and what it looks like. */
  eyeAt(uv:Node<'vec2'>):Node<'vec3'>
  /** The way that surface faces, seen from the eye. */
  normalAt(uv:Node<'vec2'>):Node<'vec3'>
  picture(uv:Node<'vec2'>):Node<'vec3'>
  /** For soft clouds: drawn at half the size, under the drops of `scene`. */
  veil:T.Scene}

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
  const /** How far the drops keep to the way of the wind, whatever the tram does. */leans=number(),lampShare=number(),mapped=number(),sunk=number(),pour=number(),tm=number(),flakes=number(),night=number(),roof=number(),blown=pair(),wind=pair(),carry=triple(),high=sky?.u.high??number(),under=sky?.u.cover??number()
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
  const grains=sky&&texture(sky.u.grains.value),gusts=grains&&((p:Node<'vec2'>)=>(grains.sample(p.div(256)).level(float(0)) as unknown as Node<'vec4'>).x)
  /** Where a drop is and how it looks. With `lens`, those close by are out of focus and those far off fine and pale. */
  const fly=(lens:boolean)=>Fn(()=>{
    const held=lens?mix(WAY,SHUTTER,flakes):HELD
    // Few drops are large. Those fall fast, and small ones drift with every gust.
    const heavy=mix(seed.w.mul(seed.w),seed.w.sqrt(),pour).toVar(),light=(lens?mix(mix(1.02,.86,heavy),mix(1.15,.7,heavy),flakes):mix(1.15,.7,heavy)).toVar(),fall=mix(mix(5.2,9.4,heavy),seed.w.mul(.5).add(.8),flakes).toVar()
    const p=(phone?seed.xyz.mul(box.div(mix(NEAR,WIDE,wide))):seed.xyz).add(vec3(blown.x.mul(light),fall.negate().mul(tm),blown.y.mul(light))).toVar()
    p.xz.addAssign(flakes.mul(.53).mul(vec2(sin(seed.y.add(tm.mul(.78))),cos(seed.z.add(tm)))))
    // Flakes within a few metres of each other sway together, and each one circles a little on its own way down.
    if(lens)p.addAssign(flakes.mul(one.sub(blizzard.hard)).mul(vec3(sin(seed.z.mul(.7).add(seed.y.mul(.3)).add(tm.mul(.9))).mul(.34).add(sin(tm.mul(seed.w.mul(2).add(1.6)).add(seed.w.mul(91))).mul(.05)),
      sin(seed.x.mul(.6).add(tm.mul(.7))).mul(.22),sin(seed.x.mul(.8).sub(seed.y.mul(.4)).add(tm.mul(.8))).mul(.34).add(cos(tm.mul(seed.w.mul(2).add(1.6)).add(seed.w.mul(91))).mul(.05)))))
    p.assign(mod(p.sub(cameraPosition).add(half),box).sub(half))
    const range=length(p).toVar()
    const overlap=phone?mix(1,.75,flakes):float(1)
    const outer=mix(1,smoothstep(overlap.mul(8),overlap.mul(15),range),wide)
    // From a seat a flake right behind the glass is seen too. What lies inside the car is taken out below.
    const alpha=smoothstep(lens?mix(mix(.8,2.1,roof),.5,flakes.mul(one.sub(blizzard.hard))):mix(.17,2.1,roof),lens?mix(mix(3.4,3.8,roof),1.1,flakes.mul(one.sub(blizzard.hard))):mix(1.3,3.8,roof),range).mul(one.sub(smoothstep(half.mul(.66),half,range)).mul(outer)).mul(heavy.mul(.62).add(.38)).toVar()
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
      // Lamps light the drops around them.
      lit.assign(vec3(0))
      const sight=p.div(range).toVar()
      if(phone)If(alpha.greaterThan(.01).and(lampShare.greaterThan(0)),()=>{lit.assign(lampAir(at).mul(1.6))})
      if(rich)If(alpha.greaterThan(.01).and(lampShare.greaterThan(0)),()=>{
        display?.lamps?.around(at,(place,light)=>{
          const delta=place.xyz.sub(at).toVar(),d=dot(delta,delta).toVar(),reach=floor(place.w).div(16),share=max(0,one.sub(d.div(reach.mul(reach)))).toVar()
          // A drop throws most light onwards, so rain shines between the eye and a lamp. A headlight only lights what is ahead of it.
          const onwards=dot(delta,sight).div(d.sqrt().max(.01)),ahead=mix(smoothstep(lens?.75:.2,.99,onwards).mul(4.6).add(lens?.3:1.1),lens?mix(smoothstep(.45,1,onwards).pow2().mul(1.9).add(.25),smoothstep(.2,1,onwards).add(.7),blizzard.hard):smoothstep(.2,1,onwards).add(.7),flakes)
          lit.addAssign(light.rgb.mul(share.mul(share)).div(d.add(6)).mul(ahead).mul(select(light.w.greaterThan(0),select(light.w.lessThan(WINDOW),beamOf(delta.div(d.sqrt().max(.01)),light.w,reach,delta.y,true).mul(.006),.03),1)))
        })
      })
      // A flake right before the eye is out of focus: wide, soft and faint.
      const flat=lens?seed.w.mul(seed.w).mul(mix(TEN[0],TEN[1],sticky)).exp().mul(mix(FINE[0],FINE[1],sticky)).toVar():undefined,haze=lens?max(0,one.sub(range.div(FOCUS))).mul(NEARBY).toVar():undefined
      if(flat&&haze){
        // It gives its white to all of the soft disc that the eye makes of it.
        const disc=haze.div(haze.add(flat)).toVar(),old=one.sub(smoothstep(1.6,7,range)).toVar()
        blurred.assign(mix(disc,old,blizzard.hard).mul(flakes))
        alpha.mulAssign(mix(1,mix(one.sub(disc).pow(.8),mix(1,.09,old),blizzard.hard),flakes))
      }else{
        blurred.assign(one.sub(smoothstep(1.6,7,range)).mul(flakes))
        alpha.mulAssign(mix(1,phone?.16:blizzard.hard.mul(-.07).add(.16),blurred))
      }
      if(!phone)If(blizzard.hard.greaterThan(0),()=>{alpha.mulAssign(mix(1,curtain(at.xz).mul(1.5).add(.45),blizzard.hard))})
      // Sheets of rain drift down the street with the gusts.
      if(lens&&gusts){
        // They lean with the wind, run faster than the drops in them, and leave the air between them nearly empty.
        const front=at.xz.sub(blown.mul(1.35)).add(breath.way.mul(at.y.mul(.5))).toVar(),thickly=gusts(front.div(17)).mul(.6).add(gusts(front.yx.div(6.1)).mul(.4))
        alpha.mulAssign(mix(smoothstep(.3,.72,thickly).mul(1.75).add(.3),mix(smoothstep(.32,.68,thickly).mul(1).add(.7),1,blizzard.hard),flakes))
      }else alpha.mulAssign(sin(at.x.sub(blown.x).mul(.13).add(at.y.mul(.05))).mul(sin(at.z.sub(blown.y).mul(.11).add(1.3))).mul(.5).mul(flakes.oneMinus()).add(1))
      // What the eye sees is the way of a drop past the camera while it looks: down with the wind, and towards a tram at speed.
      // In a storm every flake swings on a way of its own, and a gust turns whole flocks of them.
      const turned=phone?vec3(0):vec3(sin(at.z.mul(.7).add(seed.w.mul(91)).add(blown.x.mul(.21))),sin(at.x.mul(.55).add(seed.w.mul(57)).add(blown.y.mul(.27))).mul(1.15),sin(at.y.mul(.9).add(seed.w.mul(33)).add(blown.x.mul(.17)))).mul(blizzard.gust.mul(1.5).add(1)).mul(blizzard.hard).mul(flakes)
      const calm=drip.oneMinus(),trail=cameraViewMatrix.mul(vec4(vec3(wind.x.mul(light).mul(calm),fall.negate(),wind.y.mul(light).mul(calm)).add(turned).sub(carry).mul(mix(held,phone?FLAKE:lens?mix(SOFT,FLAKE+DRIVEN,blizzard.hard):blizzard.hard.mul(DRIVEN).add(FLAKE),flakes)),0)).xyz.negate().toVar()
      // Rain looks parallel from a place in the street, all leaned over to one side by the wind.
      If(leans.mul(flakes.oneMinus()).greaterThan(0),()=>{
        const breeze=length(wind).mul(light)
        trail.x.addAssign(select(trail.x.lessThan(0),breeze.negate(),breeze).mul(held).mul(leans).mul(.75))
        trail.z.mulAssign(mix(1,.1,leans))
      })
      const back=mv.xyz.div(range.negate()).toVar(),path=trail.sub(back.mul(dot(trail,back))).toVar()
      // Right before the eye a long streak would cross the whole picture. In a storm each flake keeps a length of its own.
      const own=fract(seed.w.mul(37.7))
      const long=length(path).toVar(),kept=min(1,range.mul(lens?mix(.13,.09,flakes):.09).mul(phone?1:mix(1,own.mul(own).mul(.85).add(.15),blizzard.hard.mul(flakes))).div(max(long,.0001))).toVar()
      trail.mulAssign(kept)
      long.mulAssign(kept)
      const along=path.add(cameraViewMatrix.mul(vec4(0,.0001,0,0)).xyz).normalize().toVar(),aside=cross(along,back).toVar()
      // A far drop is thinner than a pixel. It keeps a pixel's width and gives up as much of its light.
      const drop=heavy.mul(lens?.0024:.0052).add(lens?.0014:.0034).mul(drip.mul(.6).add(1)).toVar(),wash=lens?max(0,one.sub(range.div(FOCUS))).mul(OPEN).toVar():undefined
      const white=seed.w.mul(.03).add(.018).mul(blurred.mul(phone?.7:blizzard.hard.mul(.5).add(.7)).add(1)).mul(phone?1:blizzard.hard.mul(.35).add(1))
      // A line narrower than a pixel and a half breaks into dots.
      const hair=lens?float(3.2).div(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y.mul(screenSize.y)):float(0)
      // On Ultra a flake also turns over as it falls, and is narrower from the side.
      const sized=flat&&haze?mix(flat.add(haze).mul(sin(tm.mul(seed.w.mul(5).add(2)).add(seed.w.mul(57))).mul(.2).mul(one.sub(blurred)).add(.9)),white,blizzard.hard):white
      const thick=mix(wash?drop:min(drop,range.mul(.0016)),sized,flakes).toVar(),grown=max(1,range.mul(mix(lens?hair:leans.mul(.0008).add(.00085),.0018,flakes)).div(thick)).toVar()
      if(wash)grown.assign(max(grown,mix(drop.add(wash).div(drop),1,flakes)))
      alpha.divAssign(grown.pow(mix(lens?.7:.45,lens?mix(.45,.35,blizzard.hard):.35,flakes)))
      thick.mulAssign(grown)
      if(wash)blurred.assign(max(blurred,wash.div(wash.add(drop)).mul(flakes.oneMinus())))
      slim.assign(thick.div(long.add(thick)))
      // The further a flake runs while the eye looks, the less of its white lies on each spot.
      if(lens)alpha.mulAssign(mix(1,mix(slim.pow(.4),slim.mul(.85).add(.15),blizzard.hard),flakes))
      else if(!phone)alpha.mulAssign(mix(1,slim.mul(.85).add(.15),blizzard.hard.mul(flakes)))
      mv.xyz.addAssign(trail.mul(corner.y).add(along.mul(corner.y.sub(.5)).add(aside.mul(corner.x)).mul(thick)))
      // Under a deck that the map leaves out, only the drops close by go. Rain out in the open still shows.
      const near=cover?one.sub(smoothstep(7,22,range).mul(mapped)):one
      shown.assign(alpha.mul(one.sub(high.mul(smoothstep(.01,.92,under)).mul(near))).mul(one.sub(sunk)))
      if(over)deep.assign(mv.z.negate())
      place.assign(cameraProjectionMatrix.mul(mv))
    })
    return place
  })()
  mat.vertexNode=fly(false)
  // A drop shows a small wide picture of the whole street. Before the sky it hardly shows, and by night only lamps bring it out.
  const air=sky?mix(sky.u.skyMid,sky.u.horizon,.4):mix(vec3(.74,.82,.92),vec3(.05,.07,.10),night)
  /** How fast the light of lamps in a drop grows, the most of it, and how bright it is `behind` the drop. */
  const streak=(lamp=2.1,most=1.6,behind?:Node<'float'>)=>Fn(()=>{
    // A streak with round ends. A flake that hardly moves is a dot.
    const off=vec2(across.x,max(0,abs(across.y).sub(.5).add(slim.mul(.5))).div(max(slim,.001))).toVar()
    const v=shown.mul(one.sub(smoothstep(mix(mix(.05,phone?.15:blizzard.hard.mul(-.15).add(.15),flakes),0,blurred),.5,length(off)))).toVar()
    // It comes into the look and leaves it: the ends of a streak are fainter.
    if(behind)v.mulAssign(mix(smoothstep(mix(.3,.05,blurred),.5,abs(across.y)).oneMinus(),1,flakes))
    // A falling drop trembles, which leaves its streak in beads.
    v.mulAssign(sin(across.y.div(slim.max(.004)).mul(.55)).mul(.22).mul(behind?blurred.oneMinus().mul(flakes.oneMinus()):flakes.oneMinus()).add(1))
    const soft=one.sub(exp(lit.mul(lampShare).mul(mix(lamp,1,flakes)).negate())).mul(most<1.6?mix(most,1.6,flakes):most),cover=v.mul(mix(behind?mix(.14,.1,night):mix(.34,.17,night),phone?1:.92,flakes)).toVar()
    // A flake has the light of the whole sky and of the snow below, about half of what the sky itself has. So it is dark before the sky and pale before a wall. After dark the snow and the lamps below are brighter than the sky.
    const known=mix(vec3(.81,.88,.95),vec3(.21,.30,.42),night),tint=mix(air,behind&&sky?mix(mix(air,sky.u.vault,sky.u.lid).mul(mix(.5,1.5,night)),known,blizzard.hard):known,flakes).toVar()
    // As bright as the sky, it is lost before the sky and stands out before a dark wall.
    if(behind)cover.mulAssign(mix(smoothstep(-.1,.8,one.sub(behind.div(luminance(tint).max(.001)))).mul(1.3).add(.14),1,flakes))
    return vec4(tint.mul(cover).add(soft.mul(v).mul(mix(1.7,.9,flakes))),cover)
  })()
  mat.fragmentNode=streak()
  let above:NodeMaterial|undefined
  if(over){
    above=new NodeMaterial()
    // On High the pictures before take up to half of the light from a bright drop. Nothing does here, and each one glared.
    Object.assign(above,{name:'Rain over the city',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,vertexNode:fly(true),fragmentNode:streak(1.8,.46,luminance(over.picture(vec2(screenUV.x,screenUV.y.oneMinus())))).mul(over.clear(deep))})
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
    const dt=time-last,gust=GALE*(eye?blowAt(eye.position.x,eye.position.z):breath.strength.value)
    last=time
    wind.value.copy(breath.way.value).multiplyScalar(gust)
    const flows=dt>0&&dt<.5
    if(flows)blown.value.set((blown.value.x+wind.value.x*dt)%8192,(blown.value.y+wind.value.y*dt)%8192)
    airDrift.value.copy(blown.value)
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
    if(eye)cover?.update(eye,rain.visible||rich&&quality>=2,(rain.visible||wintry.value>0)&&rich&&quality>=2)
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
    leans.value=phone?0:view.view==='exterior'?1:Math.min(1,storm.pour.value*3)
    roof.value=['cab','saloon','aisle'].includes(view.view)?1:0
  },{rain})
}
