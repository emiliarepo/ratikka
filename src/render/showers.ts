import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,cos,dot,float,floor,length,max,min,mix,mod,positionGeometry,renderGroup,select,sin,smoothstep,step,
  uniformArray,varying,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {dryRooms,MOST_BODIES} from './dry.js'
import type {Display} from './gpu/display.js'
import {number} from './gpu/nodes.js'
import type {Cabin} from './optics/cinema.js'
import type {Cover} from './optics/cover.js'
import {lampAir} from './lamplight.js'
import type {Sky,SkyTime} from './weather.js'
import {falling} from './wetness.js'

/** Drops around the eye on Light and Medium, on phones, on High, and on Ultra. */
const FEW=2800,PHONE=9000,MANY=36000,MOST=60000
/** Metres across the two cubes of drops. The wide one makes the rain at the end of the street. */
const NEAR=30,WIDE=84

/** Rooms in one frame, turned from the axes of the city, where nothing falls. */
export interface Shelter {x:number;z:number;cos:number;sin:number;boxes:readonly {u0:number;u1:number;v0:number;v1:number;top:number}[]}

// Tile two seeded cubes about the observer. World-space drift avoids
// gluing the drops to the windscreen. The opaque depth buffer hides indoor rain,
// and the map of `cover` ends each drop at the roof above it.
export function showers(scene:T.Scene,sky?:Sky,display?:Display,cover?:Cover,phone=false,shelter?:Shelter){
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
  const lampShare=number(),mapped=number(),sunk=number(),tm=number(),flakes=number(),night=number(),roof=number(),high=sky?.u.high??number(),under=sky?.u.cover??number(),streak=phone?float(1):high
  const rooms=dryRooms(),dry=number()
  const list=(values:T.Vector4[])=>uniformArray(values,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'vec4'>}
  const floors=list(rooms.a),ways=list(rooms.b)
  const given=attribute<'vec4'>('seed','vec4'),seed=vec4(given.xyz,abs(given.w)),wide=step(given.w,0)
  // Use the same flakes closer to the eye on a small screen. The far
  // cube overlaps the near one before its edges fade out.
  const box=phone?mix(mix(NEAR,23,flakes),mix(WIDE,49,flakes),wide):mix(NEAR,WIDE,wide)
  const half=box.mul(.5),one=float(1),corner=positionGeometry
  const shown=varyingProperty('float','rainShown'),lit=varyingProperty('vec3','rainLit'),blurred=varyingProperty('float','rainBlurred'),across=varying(vec2(corner.x,corner.y.sub(.5)))
  const mat=new NodeMaterial()
  Object.assign(mat,{name:'Rain',transparent:true,depthWrite:false,fog:false,lights:false,side:T.DoubleSide})
  mat.vertexNode=Fn(()=>{
    const p=(phone?seed.xyz.mul(box.div(mix(NEAR,WIDE,wide))):seed.xyz).add(vec3(1.43,mix(11.9,1.08,flakes).negate().mul(seed.w.mul(.26).add(.83)),-.64).mul(tm)).toVar()
    p.xz.addAssign(flakes.mul(.53).mul(vec2(sin(seed.y.add(tm.mul(.78))),cos(seed.z.add(tm)))))
    p.assign(mod(p.sub(cameraPosition).add(half),box).sub(half))
    const range=length(p).toVar()
    const overlap=phone?mix(1,.75,flakes):float(1)
    const outer=mix(1,smoothstep(overlap.mul(8),overlap.mul(15),range),wide)
    const alpha=smoothstep(mix(.17,2.1,roof),mix(1.3,3.8,roof),range).mul(one.sub(smoothstep(half.mul(.66),half,range)).mul(outer)).mul(seed.w.mul(.6).add(.36)).toVar()
    const at=p.add(cameraPosition).toVar(),mv=cameraViewMatrix.mul(vec4(at,1)).toVar(),ahead=mv.z.negate()
    // Most drops are beside or behind the eye, or too far off to see. They ask for no roof and no lamp, and fold up
    // outside the picture. A streak or a soft flake reaches less than 1.5 m past the middle of its drop.
    const place=vec4(2,2,2,1).toVar(),edge=cameraProjectionMatrix.mul(vec4(abs(mv.x).sub(1.5),abs(mv.y).sub(1.5),mv.z,1)).toVar(),room=max(ahead,0).add(.1)
    If(alpha.greaterThan(.002).and(ahead.greaterThan(-1.5)).and(edge.x.lessThan(room)).and(edge.y.lessThan(room)),()=>{
      if(cover){
        alpha.mulAssign(cover.open(at))
        // Vehicles are not on that map, as they move. No drop falls inside one, which shows through doors and windows.
        Loop(MOST_BODIES,({i})=>{
          If(float(i).greaterThanEqual(dry),()=>{Break()})
          const floor=floors.element(i),way=ways.element(i).toVar(),off=at.sub(floor.xyz).toVar(),along=dot(off.xz,way.xz).toVar()
          const aside=abs(off.x.mul(way.z).sub(off.z.mul(way.x))),up=off.y.sub(along.mul(way.y)).toVar()
          If(abs(along).lessThan(1).and(aside.lessThan(way.w)).and(up.greaterThan(-.5)).and(up.lessThan(floor.w)),()=>{alpha.assign(0);Break()})
        })
      }
      // The halls that people walk into are dry on every device, also where no map of roofs is drawn.
      if(shelter){
        const d=at.xz.sub(vec2(shelter.x,shelter.z)).toVar()
        const u=d.x.mul(shelter.cos).sub(d.y.mul(shelter.sin)).toVar(),v=d.x.mul(shelter.sin).add(d.y.mul(shelter.cos)).toVar()
        for(const {u0,u1,v0,v1,top} of shelter.boxes)
          alpha.mulAssign(select(u.greaterThan(u0).and(u.lessThan(u1)).and(v.greaterThan(v0)).and(v.lessThan(v1)).and(at.y.lessThan(top)),0,1))
      }
      // Lamps light the drops around them.
      lit.assign(vec3(0))
      if(phone)If(alpha.greaterThan(.01).and(lampShare.greaterThan(0)),()=>{lit.assign(lampAir(at).mul(1.6))})
      if(rich)If(alpha.greaterThan(.01).and(lampShare.greaterThan(0)),()=>{
        display?.lamps?.around(at,(place,light)=>{
          const delta=place.xyz.sub(at).toVar(),d=dot(delta,delta).toVar(),reach=floor(place.w).div(16),share=max(0,one.sub(d.div(reach.mul(reach)))).toVar()
          // Drops scatter light in all directions, but a headlight only lights those ahead of it.
          lit.addAssign(light.rgb.mul(share.mul(share)).div(d.add(6)).mul(select(light.w.greaterThan(0),.02,1)))
        })
      })
      // A flake right before the eye is out of focus: wide, soft and faint.
      blurred.assign(one.sub(smoothstep(1.6,7,range)).mul(flakes))
      alpha.mulAssign(mix(1,.16,blurred))
      // A far drop is thinner than a pixel. It keeps a pixel's width and gives up as much of its light.
      const thin=mix(.012,.043,flakes),grown=max(1,range.mul(mix(.0011,.0021,flakes)).div(thin)).toVar()
      alpha.divAssign(mix(1,grown.pow(mix(.7,.35,flakes)),wide))
      If(streak.greaterThan(0).and(flakes.lessThan(.5)),()=>{
        // Project a short segment of the actual drop trajectory. Looking
        // sideways changes the wind slope, looking up shortens the streak.
        const trail=cameraViewMatrix.mul(vec4(vec3(-1.43,seed.w.mul(.26).add(.83).mul(11.9),.64).mul(.019),0)).xyz.toVar()
        const axis=trail.xy.sub(mv.xy.mul(trail.z).div(min(mv.z,-.25))).toVar(),extent=max(.0001,length(axis)).toVar()
        // Right before the eye a drop is a thin faint streak, or a lamp would turn it into a white blob.
        const close=one.sub(smoothstep(1.5,7,range)).toVar()
        lit.mulAssign(one.sub(close.mul(.8)))
        alpha.mulAssign(one.sub(close.mul(.5)))
        const width=seed.w.mul(.009).add(.007).mul(one.sub(close.mul(.6))).mul(smoothstep(1,8,range).mul(.15).add(.85)).mul(mix(1,grown,wide))
        mv.xy.addAssign(vec2(axis.y,axis.x.negate()).div(extent).mul(width).mul(corner.x).add(axis.mul(min(1,range.mul(close.mul(.07).add(.064)).div(extent))).mul(corner.y)))
        alpha.mulAssign(smoothstep(.04,.21,extent).mul(.30).add(.70))
      }).Else(()=>{
        mv.xy.addAssign(vec2(corner.x.mul(mix(.016,.043,flakes)),corner.y.mul(mix(.278,.044,flakes))).mul(seed.w.mul(.76).add(.68)).mul(mix(1,grown,wide.mul(flakes))).mul(blurred.mul(.7).add(1)))
        mv.x.subAssign(corner.y.mul(one.sub(flakes)).mul(.044))
      })
      // Under a deck that the map leaves out, only the drops close by go. Rain out in the open still shows.
      const near=cover?one.sub(smoothstep(7,22,range).mul(mapped)):one
      shown.assign(alpha.mul(one.sub(high.mul(smoothstep(.01,.92,under)).mul(near))).mul(one.sub(sunk)))
      place.assign(cameraProjectionMatrix.mul(mv))
    })
    return place
  })()
  mat.fragmentNode=Fn(()=>{
    const v=shown.mul(one.sub(smoothstep(mix(.15,0,blurred),.55,length(across)))).mul(mix(.50,phone?1.18:.92,flakes)).toVar()
    const tint=mix(vec3(.81,.88,.95),vec3(.46,.61,.8),night).toVar()
    If(streak.greaterThan(0).and(flakes.lessThan(.5)),()=>{
      tint.assign(mix(vec3(.74,.82,.92),vec3(.21,.30,.42),night))
      v.mulAssign(float(1.24).sub(across.y.mul(.48)))
    })
    tint.addAssign(min(lit.mul(lampShare),vec3(3)))
    v.assign(min(v.mul(float(1).add(max(lit.x,max(lit.y,lit.z)).mul(lampShare).mul(.8))),.95))
    return vec4(tint,v)
  })()
  const rain=new T.Mesh(g,mat)
  rain.name='Sade'
  rain.renderOrder=9000
  rain.frustumCulled=false
  scene.add(rain)
  return function update(ctx:Pick<SkyTime,'time'|'weather'|'turning'>&{night:number,below?:number,cabin?:Cabin|null},view:{view:string},quality=0,eye?:T.Camera,vehicles:Iterable<T.Object3D>=[]){
    const amount=falling(ctx)
    rain.visible=amount>0&&(ctx.below??0)<.98
    // On High the mist of the open air asks for the roofs of stations too.
    if(eye)cover?.update(eye,rain.visible||rich&&quality>=2,rain.visible&&rich&&quality>=2)
    if(!rain.visible)return
    g.instanceCount=Math.ceil((phone?PHONE:!rich||quality<2?FEW:quality>2?MOST:MANY)*amount)
    if(eye)dry.value=rooms.collect(vehicles,eye.position,(phone||rich&&quality>=2?WIDE:NEAR)/2,ctx.cabin)
    mapped.value=quality<2?0:1
    sunk.value=ctx.below??0
    lampShare.value=quality<2&&!phone?0:ctx.night*.9
    tm.value=ctx.time
    night.value=ctx.night
    flakes.value=ctx.weather==='snow'?1:0
    roof.value=['cab','saloon','aisle'].includes(view.view)?1:0
  }
}
