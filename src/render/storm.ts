import {ClampToEdgeWrapping,HalfFloatType,LinearFilter,NoColorSpace,RGBAFormat,RepeatWrapping,Vector4,type Data3DTexture} from 'three'
import {Storage3DTexture,type Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,acos,cameraPosition,clamp,cos,dot,equirectDirection,equirectUV,exp,float,floor,globalId,hash,length,max,min,mix,normalize,positionWorld,renderGroup,select,smoothstep,step,texture,texture3D,textureStore,uint,uniformArray,uvec3,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {four,number,pair} from './gpu/nodes.js'
import {Pass,passPicture,place} from './gpu/passes.js'
import type {SkyUniforms} from './weather.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** Strikes that can shine at the same time in the cloud. */
export const FLASHES=2
const places=Array.from({length:FLASHES},()=>new Vector4(0,1e5,0,0))
/** Where the thunderstorm stands around the eye, for all that is drawn of it. `src/scene/storm` writes it from its one plan in every frame.
 * Metres from the eye, with x to the east and z to the south. */
export const storm={
  on:number(),eye:pair(),
  /** The way that it moves, the way along its edge, and the way from its back edge into the cloud. */
  way:pair(0,-1),aside:pair(1,0),inward:pair(0,-1),
  /** How far the eye is behind the edge, along it, and before the back edge. */
  behind:number(-9e3),across:number(),left:number(9e3),/** Where the eye is along the back edge, counted from a place that moves with the storm. */along:number(),
  /** How far it has grown over the horizon, from 0 to 1, and where its lumps lie. */
  grown:number(),shift:pair(),churn:number(),
  /** Metres before the back edge at which the low sun comes in below the base. */
  under:number(),
  /** How hard it rains in it, how far the sun is back behind it, and how strong the rainbow is. */
  rain:number(),clear:number(),bow:number(),
  /** What is left of the light of the day in it, as a share of the light where the eye is. */
  level:number(1),
  /** How far the rain at the eye is more than a usual one, how far a strike takes the place of the sun, and the lamps that dip: metres of the city to the east and
   * south, metres across, and what is lost. */
  pour:number(),struck:number(),/** Height of the ground below the eye. */foot:number(),dip:four(0,0,1,0),
  /** Its strikes: metres to the east, up and to the south of the eye, and their light now. */
  places,
}
const flashes=uniformArray(places,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):V4}
/** The light of a strike. */
export const STRIKE=[.74,.84,1.12] as const

/** Shapes of the shelf in metres: the height of its base, how far its lip leans back up to its shoulder, the height of one plate, and its top. */
const BASE=560,BOW=16000,SHOULDER=1050,LEANS=1750,PLATE=165,TOP=8200
/** Metres behind the edge at which the curtain of rain stands, and those in which it takes most of a view. */
const CURTAIN=390,THICK=430
/** Metres along the back edge for each tower, the most round heads that stand on each other in one, and how far into the cloud they reach. */
const TOWER=1050,HEADS=6,TOWERS=4400,/** Over how many metres two heads melt together. */MELT=260
/** Metres from the back edge to the last rain, once that lies behind the towers. */
const BEYOND=1700
/** How far a view goes. */
const FAR=24000
const LUMA=vec3(.21,.72,.07)
/** Metres up to the roof of ice, and how far it runs before the edge. */
const ANVIL=5200,AHEAD=6200

export const behindAt=(q:V2)=>{const c=storm.across.add(dot(q,storm.aside));return storm.behind.sub(dot(q,storm.way)).sub(c.mul(c).div(2*BOW)).add(storm.across.mul(storm.across).div(2*BOW))}
const leftAt=(q:V2)=>storm.left.add(dot(q,storm.inward))

/** The share of the sun that the storm lets through to a place in the city. Its edge is a line that sweeps over the streets. */
export const stormShade=(p:V2)=>{
  const q=p.sub(storm.eye),lit=max(smoothstep(-260,70,behindAt(q)).oneMinus(),smoothstep(-200,130,leftAt(q).sub(storm.under)).oneMinus())
  return mix(1,lit,storm.on.mul(storm.struck.oneMinus())) as unknown as F
}

/** What is left of the current of the lamps at a place in the city. */

/** The same light in the colour of a storm: blue-grey, with `kept` of the tone that the hour gives. Some real storms are green, but over a warm evening
 * that green made the whole sky olive. */
const slate=(c:V3,kept:F|number=.25)=>mix(vec3(.85,.99,1.2).mul(dot(c,LUMA)),c,kept) as unknown as V3
/** The colour of the rain below the cloud. Low over the ground the bright air behind it shines through. */
function rainColour(u:SkyUniforms,up:F){
  const low=smoothstep(.09,0,up),c=mix(u.cloudShade.mul(.82),u.horizon.mul(low.mul(storm.level.oneMinus().max(0)).mul(.9).add(.66)),smoothstep(.3,0,up)).toVar() as unknown as V3
  return slate(c,low.mul(.35).add(.2) as unknown as F).mul(storm.level).mul(.93) as unknown as V3
}
/** What the strikes throw on something at a place. */
function struck(p:V3,near:number,far:number){
  const sum=float(0).toVar()
  Loop(FLASHES,({i}:{i:Node<'int'>})=>{
    const f=flashes.element(i),d=length(p.sub(f.xyz)).toVar()
    sum.addAssign(f.w.mul(exp(d.div(-near)).mul(1.1).add(exp(d.div(-far)).mul(.13))))
  })
  return sum
}

/** The light of the strikes in the rain and the cloud along a view: strong around the place where one leaves the cloud, and faint far beside it. */
function within(d:V3){
  const sum=float(0).toVar()
  Loop(FLASHES,({i}:{i:Node<'int'>})=>{
    const f=flashes.element(i),beside=length(f.xyz.sub(d.mul(max(dot(d,f.xyz),0)))).toVar()
    sum.addAssign(f.w.mul(exp(beside.div(-210)).mul(1.5).add(exp(beside.div(-900)).mul(.34)).add(exp(beside.div(-3200)).mul(.05))).mul(exp(length(f.xyz).div(-4200))))
  })
  return sum
}

/** Sunlight that comes back out of drops, by the angle to the point opposite the sun: the bow, the wider and paler one in the other order, and
 * the brighter sky inside the first. */
export function rainbow(d:V3,sunDir:V3){
  const angle=acos(clamp(dot(d,sunDir).negate(),-1,1)).mul(180/Math.PI).toVar()
  const band=(at:readonly [number,number,number],wide:number)=>{const off=vec3(angle).sub(vec3(...at)).div(wide).toVar();return exp(off.mul(off).negate())}
  return band([42.15,41.43,40.67],.64).mul(vec3(.12,.102,.114)).add(band([50.6,51.55,52.65],1.02).mul(.021)).add(smoothstep(42,26,angle).mul(.03)) as unknown as V3
}

/** How much of the bow shows before what stands behind it: all of it before the dark cloud, a trace before the blue sky, and nothing before white. */
const shown=(u:SkyUniforms,behind:V3)=>smoothstep(.5,.14,dot(behind,LUMA).div(dot(u.horizon,LUMA).max(.001)))

/** Rain between the eye and a surface of the city. The curtain comes down the street with the storm and takes one house after another. */
export function rainVeil(u:SkyUniforms,point:V3=positionWorld as unknown as V3){
  const q=point.xz.sub(cameraPosition.xz).toVar(),far=length(q).toVar(),a=storm.behind.toVar(),b=behindAt(q).toVar(),low=min(a,b).sub(CURTAIN),high=max(a,b).sub(CURTAIN)
  const share=select(low.greaterThan(0),1,max(high,0).div(max(high.sub(low),1))),there=smoothstep(-100,500,leftAt(q))
  const amount=exp(far.mul(share).mul(there).mul(storm.rain).div(-THICK)).oneMinus().mul(storm.on).toVar(),d=normalize(point.sub(cameraPosition)).toVar()
  const colour=rainColour(u,max(d.y,0)).toVar()
  return {amount,colour:colour.add(u.sunlight.mul(rainbow(d,u.sunDir)).mul(storm.bow).mul(shown(u,colour)))}
}

/** Towers until they come again along the edge, and the texels of the volume that keeps them: along the edge, up, and into the cloud. */
const ROW=12,GRID=[192,64,64] as const
/** Metres that the volume covers up and into the cloud, from which height and depth, and the most metres that it counts beside a tower. */
const TALL=3800,DEEP=4600,FOOT=BASE+190-800,FRONT=-200,MOST=1000
/** The towers along the back, made once of round heads. To count the heads at each step of each view would cost ten times as much as all the rest of the storm. */
export function createTowers(){
  const grid=Object.assign(new Storage3DTexture(...GRID),{name:'Storm towers',format:RGBAFormat,type:HalfFloatType,colorSpace:NoColorSpace,generateMipmaps:false,minFilter:LinearFilter,magFilter:LinearFilter,wrapS:RepeatWrapping,wrapT:ClampToEdgeWrapping,wrapR:ClampToEdgeWrapping})
  const build=Fn(()=>{
    const p=vec3(globalId).add(.5).div(vec3(...GRID)).toVar(),c=p.x.mul(ROW*TOWER).toVar(),y=p.y.mul(TALL).sub(800).toVar(),l=p.z.mul(DEEP).add(FRONT).toVar(),mine=floor(c.div(TOWER)).toVar(),most=float(-1e4).toVar()
    // Three towers, one head after the other. They melt into each other, as a sharp crease between two that stand in line would be a line up the sky.
    Loop(3*HEADS,({i}:{i:Node<'int'>})=>{
      const k=i.mod(HEADS).toVar(),n=float(k).toVar(),cell=mine.add(float(i.div(HEADS))).sub(1).toVar(),seed=uint(cell.add(ROW)).mod(uint(ROW)).add(uint(512)).mul(uint(64)).toVar()
      const lot=(of:number,each=false)=>hash(seed.add(each?uint(k.add(of)):uint(of))),there=lot(5).pow(1.5).mul(5).add(1.3).sub(n).toVar()
      If(there.greaterThan(0),()=>{
        const beside=c.sub(cell.add(lot(1).mul(.6)).add(.2).mul(TOWER)).sub(lot(20,true).sub(.5).mul(480)),deep=l.sub(lot(2).mul(1700)).sub(780).sub(lot(30,true).sub(.5).mul(380)).sub(n.mul(190))
        const one=lot(7,true).mul(170).add(n.mul(25)).add(380).mul(min(there,1).sqrt()).sub(length(vec3(beside,y.sub(n.mul(430)),deep))).toVar(),close=max(0,abs(most.sub(one)).div(MELT).oneMinus()).toVar()
        most.assign(max(most,one).add(close.mul(close).mul(MELT/4)))
      })
    })
    textureStore(grid,uvec3(globalId),vec4(max(most,-MOST),0,0,1)).toStack()
  })().compute([GRID[0]/8,GRID[1]/8,GRID[2]/4] as unknown as number,[8,8,4])
  build.setName('Storm towers')
  const volume=texture3D(grid as unknown as Data3DTexture) as unknown as {sample(at:V3):{level(l:F):V4}}
  let built=false
  return {
    /** Metres that a place lies inside one of the heads, below zero outside. */
    look:Fn(([p]:[V3])=>{
      const place=vec2(p.y.sub(FOOT),leftAt(p.xz).sub(FRONT)).toVar(),inside=place.clamp(vec2(0),vec2(TALL,DEEP)).toVar(),along=storm.along.add(p.z.mul(storm.inward.x)).sub(p.x.mul(storm.inward.y))
      // Outside the volume its last texels go on, and the noise would grow columns out of them.
      return volume.sample(vec3(along.div(ROW*TOWER),inside.x.div(TALL),inside.y.div(DEEP))).level(float(0)).r.sub(length(place.sub(inside)))
    }) as unknown as (p:V3)=>F,
    build(display:Display){if(!built){built=true;display.compute(build)}},
    dispose(){grid.dispose();build.dispose()},
  }
}
export type Towers=ReturnType<typeof createTowers>

/** The cloud, the rain below it and the bow before it along a view: light, and in the fourth channel the share of the sky that they hide. */
export function createStormSky(u:SkyUniforms,shape:(p:V3,size:number)=>V4,towers:Towers['look'],steps:number){
  const {way,aside,shift,churn}=storm
  /** Metres that a place lies inside the cloud, below zero outside. */
  const field=(p:V3,fine:boolean)=>{
    const a=behindAt(p.xz).toVar(),y=p.y.sub(BASE).toVar(),at=vec3(p.x.add(shift.x),p.y.add(churn),p.z.add(shift.y)).toVar()
    const broad=shape(at.mul(vec3(1,1.7,1)),4000).toVar(),mid=shape(at,1500).toVar()
    const edge=a.add(broad.b.sub(.5).mul(760)).add(mid.r.sub(.42).mul(80)).toVar(),high=max(y,0).div(SHOULDER).toVar()
    // Rolls of smooth cloud lie on each other along the lip, each a little behind the one below, without a crease between them.
    const s=y.div(PLATE).add(broad.a.mul(2.2)).fract().toVar(),plate=cos(s.mul(2*Math.PI)).oneMinus().mul(85).mul(smoothstep(1.25,.7,high))
    const lip=min(high,1).pow(1.2).mul(LEANS).add(max(y.sub(SHOULDER),0).mul(.33)),front=edge.sub(lip).add(plate).mul(.52)
    // Behind the lip the base is a high rough vault, and shreds hang along its edge.
    const vault=smoothstep(60,1300,a).mul(400),rough=mid.r.sub(.42).mul(mix(45,210,smoothstep(150,900,a))).add(broad.r.sub(.4).mul(mix(90,170,smoothstep(150,900,a)))),floor=y.sub(vault).add(rough).toVar()
    const top=storm.grown.mul(TOP).sub(p.y).add(broad.r.mul(1300)),hem=mid.r.sub(.42).mul(150).mul(smoothstep(380,40,y.abs()))
    // The back is a row of towers, with smaller heads on them, and the body of the cloud behind, which leans back as it rises.
    const left=leftAt(p.xz).toVar(),back=left.sub(1900).sub(max(y.sub(900),0).mul(.95)).sub(broad.r.sub(.4).mul(900)).mul(.6).toVar()
    If(left.lessThan(TOWERS).and(storm.clear.greaterThan(0)),()=>{back.assign(max(back,towers(p).sub(storm.clear.oneMinus().mul(1500))))})
    back.addAssign(mid.r.sub(.42).mul(330))
    const inside=min(min(front,floor).add(hem),min(top,back)).toVar()
    if(fine){
      const rear=smoothstep(160,-60,back.sub(min(front,floor))).toVar()
      const small=shape(at,500).g,tiny=shape(at,166.6667).g,near=exp(length(p.xz).div(-2600)).mul(smoothstep(1.9,.8,high)).toVar()
      // The lip is smooth, shreds hang from its hem, and the vault is torn.
      const shreds=smoothstep(240,20,y.abs()).mul(near).toVar()
      inside.addAssign(small.sub(.42).mul(80).add(tiny.sub(.42).mul(30)).mul(shreds).mul(rear.oneMinus()))
      inside.addAssign(mix(small.sub(.42).mul(mix(12,70,smoothstep(300,1200,a))).mul(near.mul(.6).add(.4)).add(tiny.sub(.42).mul(mix(0,34,smoothstep(300,1200,a))).mul(near)),
        // Heads on the heads.
        small.sub(.42).mul(150).add(tiny.sub(.42).mul(45)),rear))
    }
    return inside
  }
  return (d:V3):V4=>{
    const out=vec4(0).toVar()
    If(storm.on.greaterThan(0).and(d.y.greaterThan(.002)),()=>{
      const up=d.y.toVar(),t=float(180).div(max(up,.012)).toVar(),before=float(0).toVar(),best=float(-1e5).toVar(),at=t.toVar(),done=float(0).toVar(),eye=vec3(0,cameraPosition.y,0)
      const soften=(t:F)=>t.mul(.009).add(60),seen=(t:F)=>eye.add(d.mul(t))
      Loop(steps,()=>{
        If(t.greaterThanEqual(FAR),()=>{Break()})
        const inside=field(seen(t),false).toVar()
        If(inside.greaterThan(best),()=>{best.assign(inside);at.assign(t)})
        If(inside.greaterThan(0),()=>{done.assign(1);Break()})
        before.assign(t)
        t.addAssign(max(t.mul(.006).add(16),inside.mul(-.72).div(select(leftAt(seen(t).xz).lessThan(TOWERS),1,up.add(.42).min(1)))))
      })
      const share=smoothstep(soften(at).negate(),0,best).toVar(),rgb=vec3(0).toVar()
      If(share.greaterThan(.004),()=>{
        If(done.greaterThan(.5),()=>{
          // The surface lies between the last two looks.
          const near=before.toVar(),beyond=t.toVar()
          for(let i=0;i<4;i++){const half=near.add(beyond).mul(.5).toVar();If(field(seen(half),i>1).greaterThan(0),()=>{beyond.assign(half)}).Else(()=>{near.assign(half)})}
          at.assign(beyond)
        })
        const p=seen(at).toVar(),step=at.mul(.009).add(40).toVar(),here=field(p,true).toVar()
        const wide=smoothstep(3600,900,leftAt(p.xz)).mul(storm.clear).mul(40).add(step).toVar(),grad=vec3(field(p.add(vec3(wide,0,0)),true),field(p.add(vec3(0,wide,0)),true),field(p.add(vec3(0,0,wide)),true)).sub(here).toVar()
        const n=normalize(grad.negate().add(vec3(0,-.0001,0))).toVar(),a=behindAt(p.xz).toVar(),y=p.y.sub(BASE).toVar()
        const shaded=exp(max(0,field(p.add(u.sunDir.mul(170)),false)).mul(mix(-.02,-.009,storm.clear)).sub(max(0,field(p.add(u.sunDir.mul(520)),false)).mul(mix(.008,.0035,storm.clear)))).toVar()
        // Once it has passed, its back stands in the full sun: white where that reaches, and blue-grey in the folds.
        // Its foot goes over into the grey of the base, and the base is lit from the open side.
        const churned=vec3(p.x.add(shift.x),p.y.add(churn),p.z.add(shift.y)),lumps=shape(churned,1500).toVar(),rear=smoothstep(4400,1500,leftAt(p.xz)).mul(storm.clear).mul(smoothstep(-80,620,y.add(lumps.b.sub(.5).mul(500)))).toVar(),low=smoothstep(6500,1200,leftAt(p.xz)).mul(storm.clear)
        // The open sky before the storm lights its face, and nothing lights what hangs under it.
        const above=n.y.mul(.5).add(.5).toVar(),face=max(dot(n.xz,way),0).mul(smoothstep(2600,200,a)).toVar(),deep=smoothstep(150,1500,a).mul(smoothstep(900,100,y)).toVar()
        const under=above.mul(above).mul(.17).add(.16).add(face.mul(.15)).mul(deep.mul(.35).oneMinus()).mul(storm.level)
        rgb.assign(mix(slate(u.cloudShade).mul(.92),u.cloudShade.mul(vec3(.80,.95,1.0)),rear).mul(mix(under.add(low.mul(.2)),above.mul(.3).add(.38),rear)))
        // Between two heads it is blue and grey.
        const folds=smoothstep(-.02,.34,lumps.r.sub(.3).mul(1.1).add(shape(churned,500).g.sub(.3).mul(.5))).mul(.72).add(.28)
        rgb.addAssign(slate(u.cloudLight,rear.mul(.45).add(.55) as unknown as F).mul(mix(max(dot(n,u.sunDir).mul(.7).add(.3),0),smoothstep(-.35,1.2,dot(n,u.sunDir)).mul(folds),rear)).mul(shaded).mul(mix(storm.level.mul(.45).mul(smoothstep(900,250,a)),.5,rear)))
        // Light that has gone through kilometres of water and ice comes out pale below the edge.
        const pale=smoothstep(120,700,a).mul(smoothstep(2200,700,a)).mul(smoothstep(700,0,y)).mul(above.oneMinus().mul(.6).add(.4))
        rgb.addAssign(vec3(.32,.39,.46).mul(dot(u.horizon,LUMA)).mul(pale).mul(storm.level).mul(1.1))
        rgb.addAssign(vec3(...STRIKE).mul(struck(p.sub(eye),330,2000).mul(1.6)))
        // Air lies before what is far.
        rgb.assign(mix(u.horizon.mul(storm.level.mul(.5).add(.3)),rgb,exp(at.div(-19000))))
      })
      // Shafts of rain hang from the base down to the ground, one behind another.
      const slope=dot(d.xz,way).negate().toVar(),leaves=dot(d.xz,storm.inward).toVar(),end=min(select(share.greaterThan(.5),at,FAR),float(BASE+180).div(up)).toVar(),start=float(0).toVar()
      const gap=storm.behind.sub(CURTAIN).toVar()
      // Once it has passed, the last rain falls behind the towers, or it would stand before them like a wall.
      const left=storm.left.sub(storm.clear.mul(BEYOND)).toVar()
      If(slope.greaterThan(0),()=>{start.assign(max(0,gap.negate().div(max(slope,.001))))}).Else(()=>{end.assign(min(end,max(0,gap).div(max(slope.negate(),.001))))})
      If(leaves.lessThan(0),()=>{end.assign(min(end,max(0,left).div(max(leaves.negate(),.001))))}).Else(()=>{start.assign(max(start,left.negate().div(max(leaves,.001))))})
      const clear=float(1).toVar()
      for(const [far,size,weight] of [[0,1500,1],[700,4000,1.2],[1900,4000,1.5]] as const){
        const from=start.add(float(far).div(max(abs(slope),.25))).toVar(),long=min(end.sub(from),900).toVar()
        If(long.greaterThan(0),()=>{
          const q=d.mul(from).toVar(),c=storm.across.add(dot(q.xz,aside)),shaft=shape(vec3(c.add(q.y.mul(.22)).add(far*3.1),q.y.mul(.07),churn.mul(.4).add(far)),size).toVar()
          const thin=shape(vec3(c.add(q.y.mul(.26)).mul(3.1).add(far),q.y.mul(.05),far),1500).b
          // The cloud bends back along its edge. A straight sheet of rain would stand out far beyond it, and end in a line across the bright sky.
          const below=smoothstep(-1300,150,behindAt(q.xz).sub(CURTAIN)).mul(smoothstep(FAR,FAR*.4,from))
          clear.mulAssign(exp(long.div(900).mul(below).mul(smoothstep(.36,.66,shaft.b.mul(.72).add(thin.mul(.28))).mul(1.7).add(.62)).mul(-weight).mul(storm.rain)))
        })
      }
      const wet=clear.oneMinus().toVar()
      const colour=rainColour(u,up).add(vec3(...STRIKE).mul(within(d))).toVar()
      // Far under the cloud its base is lost in the rain that hangs from it.
      rgb.assign(mix(rgb,colour,smoothstep(900,4200,at).mul(smoothstep(200,900,behindAt(d.xz.mul(at)))).mul(storm.clear.oneMinus()).mul(.85)))
      rgb.assign(mix(rgb.mul(share),colour,wet))
      out.assign(vec4(rgb,share.mul(clear).add(wet)))
      // The top spreads out far ahead of the storm, as a smooth grey roof of ice above the lip.
      const roof=d.xz.mul(float(ANVIL).div(max(up,.05))).toVar(),ahead=behindAt(roof).add(AHEAD).toVar(),veined=shape(vec3(roof.x.add(shift.x),0,roof.y.add(shift.y)).mul(.31),4000).toVar()
      // Behind the storm it thins out in long threads, white in the sun.
      const beyond=leftAt(roof).toVar(),threads=shape(vec3(beyond.mul(.22),0,storm.along.add(roof.y.mul(storm.inward.x)).sub(roof.x.mul(storm.inward.y))),4000).r
      const ends=mix(smoothstep(-600,1800,beyond.add(veined.r.sub(.4).mul(1500))),smoothstep(-2600,3800,beyond.add(threads.sub(.4).mul(5200))).mul(.83),storm.clear)
      const ice=smoothstep(0,3600,ahead.add(veined.b.sub(.5).mul(2600))).mul(ends).mul(storm.grown).mul(.96).mul(smoothstep(.03,.12,up)).toVar()
      const dark=slate(u.cloudShade).mul(.95).mul(storm.level).mul(mix(1.9,.8,smoothstep(600,6500,ahead))),bright=u.cloudShade.mul(.55).add(u.cloudLight.mul(.45))
      const grey=mix(dark,bright,storm.clear).mul(veined.a.sub(.5).mul(.35).add(1)).add(vec3(...STRIKE).mul(struck(d.mul(2600),1500,4500)).mul(.4))
      out.addAssign(vec4(grey,1).mul(ice).mul(out.a.oneMinus()))
      // Drops that the sun reaches hang in the clear air behind the storm too.
      const ground=out.rgb.add(mix(u.horizon,u.skyTop,smoothstep(0,.6,up)).mul(out.a.oneMinus()))
      out.addAssign(vec4(u.sunlight.mul(rainbow(d,u.sunDir)).mul(storm.bow).mul(max(wet,storm.clear.mul(.85)).mul(.8).add(.2)).mul(step(.004,up)).mul(shown(u,ground)),0))
    })
    return out
  }
}
export type StormSky=(d:V3)=>V4
/** For the pattern of lumps, which repeats after so many metres. */
export const REPEATS=12000

/** Texels of the picture of the storm that the sea, wet ground, panes and, below High, the sky itself read. */
const ACROSS=768
/** The same storm in a small picture of all directions, for everything that needs no more. */
export function createStormMap(display:Display,look:StormSky,towers?:Towers){
  const map=passPicture({minFilter:LinearFilter,wrapS:RepeatWrapping}),draw=new Pass('Storm all around',Fn(()=>look(equirectDirection(place) as unknown as V3))())
  map.setSize(ACROSS,ACROSS/2)
  let turn=0,drawn=false
  return {
    look:(d:V3)=>{const uv=equirectUV(d);return texture(map.texture,vec2(uv.x,uv.y.oneMinus())).level(float(0)) as unknown as V4},
    /** Every other picture, and every one while something shines in it. Once before the first storm too, so that none waits for the shader. */
    update(){
      const lit=places.some(({w})=>w>0)
      if(drawn&&(!storm.on.value||!lit&&turn++%2))return
      drawn=true
      towers?.build(display)
      const target=display.getRenderTarget()
      try{draw.draw(display,map)}
      finally{display.setRenderTarget(target)}
    },
    dispose(){map.dispose();draw.dispose()},
  }
}
export type StormMap=ReturnType<typeof createStormMap>
