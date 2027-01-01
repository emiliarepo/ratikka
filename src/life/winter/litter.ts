import * as T from 'three'
import {NodeMaterial,StorageInstancedBufferAttribute,type Node} from 'three/webgpu'
import {Fn,If,Loop,abs,attribute,cameraProjectionMatrix,cameraViewMatrix,cameraWorldMatrix,cos,cross,dot,exp,faceDirection,float,floor,fract,fwidth,length,max,min,mix,normalize,positionGeometry,screenSize,select,sin,smoothstep,step,uniformArray,varyingProperty,vec2,vec3,vec4,renderGroup} from 'three/tsl'
import {random} from '../../core/random.js'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {lampPool} from '../../render/gpu/lamplight.js'
import {sunAt,shadeOf} from '../../render/sun-at.js'
import {number,steady,triple} from '../../render/gpu/nodes.js'
import type {Display} from '../../render/gpu/display.js'
import type {Over} from '../../render/showers.js'
import type {Air} from '../../render/stir/air.js'
import {initialLevel} from '../../render/levels.js'
import type {Sky} from '../../render/weather.js'
import type {Year} from '../../render/year.js'
import {createLoose} from '../answers/loose.js'
import type {Rails} from '../answers/rails.js'
import {SCRAPS,paperOf,scrapsNear} from '../answers/scraps.js'
import {blow,wind} from '../../render/wind.js'
import {leafEdge,leafVein} from '../../town/flora/bark.js'
import {blossoms,foliage,growth} from '../../town/flora/seasons.js'
import {kindOf} from '../../town/flora/habits.js'
import {lostBy,shedBy} from '../../town/flora/leaves.js'
import {species,widthOf} from '../../town/flora/trees.js'
import {patch} from '../../town/flora/sward.js'
import {cellKey,localSurface,surfaceId,type Tile} from '../../town/ground/spatial.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Leaves under a tree, on Ultra and below it, those of them that are on their way down, and trees that have any. */
const MANY=1500,SOME=760,FALLING=9,TREES=84
/** Metres from the eye to the last tree with leaves, and to where a single leaf ends. */
const REACH=46,LAST=40
/** Vehicles near the eye that stir them up. */
const MOVERS=8
/** Metres a second from which a leaf counts as flying. Ultra draws those after the picture is put together, or they would fade in it. */
const FLIES=[.25,.55] as const
/** Pixels of the picture that one in the air is long at least. */
const FINEST=2.4
/** Metres that a leaf lies above the ground. */
const LIES=.016
/** The carriageway, tracks and cycle ways, by their numbers in a tile. Wheels and brooms leave few leaves there. */
const SWEPT=new Set([7,8,13,20,22,24,25]),PATHS=new Set([6,9,10,11,16,18,19,23])
const SIDES=[[1,0],[-1,0],[0,1],[0,-1]] as const

/** The share of the leaves that stays on a track beside a kerb or a verge. No tyre comes there, so they lie between the rails until a tram takes them along. */
const RAILED=.6
/** The share of a tree's leaves that the wind takes to the tracks beside it, and how many metres it takes them. Between the rails they are out of the wind and gather. */
const DRAWN=.35,DRIFTS=9
/** The middles of the square metres of track around a place, the nearest first. */
export function tracksNear(x:number,z:number,railed:(x:number,z:number)=>boolean){
  const all:(readonly [x:number,z:number,far:number])[]=[],x0=Math.floor(x)+.5,z0=Math.floor(z)+.5
  for(let a=-DRIFTS;a<=DRIFTS;a++)for(let b=-DRIFTS;b<=DRIFTS;b++){
    const px=x0+a,pz=z0+b,far=Math.hypot(px-x,pz-z)
    if(far<DRIFTS&&railed(px,pz))all.push([px,pz,far])
  }
  return all.sort((a,b)=>a[2]-b[2])
}

/** Where a leaf comes to rest that falls at a place. From the carriageway the wind takes it to the nearest kerb, where the leaves lie in a drift. Undefined if a
 * wheel or a broom has taken it away. */
export function settle(tile:Pick<Tile,'ground'|'dim'|'factor'|'x'|'z'>,x:number,z:number,r:()=>number,/** Whether a track lies there. */railed?:(x:number,z:number)=>boolean):readonly [x:number,z:number,drift:boolean]|undefined {
  const own=surfaceId(tile,x,z),swept=SWEPT.has(own)
  if(!swept&&!PATHS.has(own))return [x,z,false]
  if(r()<(swept?.07:.3))return [x,z,false]
  // The nearest edge between what is swept and what is not.
  let best:readonly [x:number,z:number,far:number]|undefined
  for(const [u,v] of SIDES)for(let d=.33;d<5.5&&d<(best?.[2]??9);d+=.33){
    if(SWEPT.has(surfaceId(tile,x+u*d,z+v*d))===swept)continue
    // They lie on the lower side of the kerb, close to it, and fewer further out.
    const off=(swept?d-.33:d)-(swept?1:-1)*.75*r()**2.6
    best=[x+u*off,z+v*off,d]
    break
  }
  if(best&&railed?.(x,z)&&r()<RAILED)return [x,z,false]
  return best?[best[0],best[1],true]:r()<.25?[x,z,false]:undefined
}

/** One thing that drives past. */
export interface Mover {x:number;z:number;speed:number;half:number}

/** The kind of a petal. The leaves are below it, and paper above. */
const PETAL=6

/** What lies loose on the ground around the eye. In autumn that is leaves, in spring the petals of the trees that blossom, and a piece of paper here and there in any season but winter. Leaves lie under the tree that they come from, in its colours, and along the kerbs. Now and
 * then one more comes down. What drives past lifts those beside it. With the `air` of the street they fly in it and stay where they come down. */
export function createLitter(tiles:ReadonlyMap<string,Tile>,sky:Sky,stirred?:{display:Display;air:Air;rails:Rails;over?:Over}){
  const deep=initialLevel.deep,EACH=deep?MANY:SOME,count=SCRAPS+TREES*EACH,g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-.11,0,-1,-.11,0,1,1.02,0,-1,1.02,0,1,-.11,0,0,1.02,0,0],3))
  g.setAttribute('normal',new T.Float32BufferAttribute(Array.from({length:18},(_,i)=>Number(i%3===1)),3))
  g.setIndex([0,4,5,0,5,2,4,1,3,4,3,5])
  const rows={
    /** Where it lies, and how it is turned. */
    spot:stirred?new StorageInstancedBufferAttribute(new Float32Array(count*4),4):new T.InstancedBufferAttribute(new Float32Array(count*4),4),
    /** Its colour, and its kind with its lot from 0 to 1 behind the point. */
    dye:new T.InstancedBufferAttribute(new Float32Array(count*4),4),
    /** Its length in metres, how much it curls, how it is tilted, and from how high it falls. That is 0 for one that has been here for long. */
    form:new T.InstancedBufferAttribute(new Float32Array(count*4),4)
  }
  for(const [name,row] of Object.entries(rows))g.setAttribute(name,row.setUsage(T.DynamicDrawUsage))
  g.instanceCount=SCRAPS
  g.boundingSphere=new T.Sphere(new T.Vector3(),1e6)
  const u={time:number(),eye:triple(),/** 1 while flying leaves are drawn apart. */apart:number(),/** The share of them that is down while a year goes by, how many of those are gone again, and whether one does. */down:number(1),under:number(),passing:number()},movers=Array.from({length:MOVERS},()=>new T.Vector4()),passing=uniformArray(movers,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'vec4'>}
  const loose=stirred&&createLoose(stirred.display,stirred.air,rows.spot as StorageInstancedBufferAttribute,LIES,tiles),over=initialLevel.passes===3?stirred?.over:undefined
  const material=new SheenMaterial(),at=varyingProperty('vec2','litterAt'),dye=varyingProperty('vec4','litterDye'),facing=varyingProperty('vec3','litterNormal')
  const ahead=varyingProperty('float','litterAhead'),share=varyingProperty('float','litterShare'),raised=varyingProperty('float','litterRaised')
  /** The corners of a leaf in the world. Two drawings share the leaves: those that lie, and those that fly. A third has the shadows of the papers that fly. */
  const leaf=(part:'all'|'lying'|'flying'|'shadow')=>Fn(()=>{
    const first=attribute<'vec4'>('spot','vec4'),now=loose?.place.toVar(),spot=(now?vec4(now.xyz,first.w.add(now.w)):first).toVar(),way=loose?.way.toVar(),own=attribute<'vec4'>('dye','vec4'),form=attribute<'vec4'>('form','vec4'),lot=fract(own.w).toVar(),corner=positionGeometry
    at.assign(corner.xz)
    dye.assign(own)
    const long=form.x.mul(smoothstep(LAST,LAST-9,length(spot.xz.sub(u.eye.xz)).add(lot.mul(5)))).toVar()
    // One that comes down swings from side to side, takes some seconds and then lies for a while.
    const cycle=fract(u.time.div(lot.mul(17).add(21)).add(lot.mul(37))).toVar(),falls=step(.01,form.w).toVar(),down=min(cycle.div(.36),1).toVar(),up=down.oneMinus().mul(falls).toVar()
    // While a year goes by each comes down once, on its own day, and after a while it is gone.
    const due=fract(lot.mul(61.7)).mul(.93).toVar(),fell=u.down.sub(due).div(.07).clamp(0,1).toVar(),from=mix(form.w,lot.mul(4.5).add(3.5),u.passing).toVar()
    up.assign(mix(up,fell.oneMinus(),u.passing))
    const swing=sin(u.time.mul(lot.mul(1.4).add(2.2)).add(lot.mul(80))).toVar(),blows=blow(spot.xz).toVar()
    long.mulAssign(mix(mix(1,smoothstep(0,.02,cycle).mul(smoothstep(1,.93,cycle)),falls),step(.0001,fell).mul(smoothstep(due.mul(.8),due.mul(.8).add(.2),u.under).oneMinus()),u.passing))
    const speed=way?length(way.xyz).toVar():float(0),flies=smoothstep(...FLIES,speed).toVar()
    if(part==='lying')long.mulAssign(max(step(flies,.5),u.apart.oneMinus()))
    if(part==='flying'||part==='shadow')long.mulAssign(step(.5,flies))
    if(part==='shadow')long.mulAssign(step(PETAL+1,own.w))
    const p=vec3(spot.x,spot.y.add(up.mul(from)),spot.z).toVar()
    p.xz.subAssign(wind.way.mul(up.mul(from).mul(blows.mul(.35).add(.12))))
    p.x.addAssign(swing.mul(.34).mul(min(1,up.mul(12))))
    // A gust skids it along the ground, and a tram throws it up from beside the rails.
    const hop=max(0,blows.sub(.62)).mul(max(0,sin(u.time.mul(3.1).add(lot.mul(50)).add(dot(spot.xz,vec2(.7,.4)))))).mul(step(.6,lot)).toVar(),stir=float(0).toVar(),aside=vec2(0).toVar()
    if(!loose)Loop(MOVERS,({i})=>{
      const one=passing.element(i),d=spot.xz.sub(one.xy).toVar(),far=length(d).toVar(),near=exp(far.div(one.w.add(.01)).pow2().mul(-1.1)).mul(one.z)
      stir.addAssign(near)
      aside.addAssign(d.div(max(far,.3)).mul(near))
    })
    stir.assign(min(1.3,stir))
    const wild=sin(u.time.mul(lot.mul(5).add(5)).add(lot.mul(90))).toVar(),lifted=max(hop.mul(.13),stir.mul(wild.mul(.5).add(.55)).mul(lot.mul(.75).add(.12))).toVar()
    p.y.addAssign(lifted)
    p.xz.addAssign(aside.mul(.5).add(wind.way.mul(hop.mul(.5))))
    const free=min(1,up.mul(9).add(lifted.mul(7)).add(flies)).toVar(),yaw=spot.w.add(free.mul(wild).mul(1.6)).add(up.mul(from).mul(1.9)).toVar(),tilt=form.z.add(free.mul(swing).mul(1.25)).add(flies.mul(lot.mul(9).add(u.time.mul(lot.mul(5).add(4))))).toVar()
    const c=cos(yaw),s=sin(yaw),along=vec3(c,0,s).toVar(),side=vec3(s.negate().mul(cos(tilt)),sin(tilt),c.mul(cos(tilt))).toVar(),top=cross(side,along).toVar()
    // Dry leaves curl up along both edges and at the tip.
    const curl=form.y.mul(corner.z.mul(corner.z).mul(.3).add(corner.x.max(0).mul(corner.x).mul(.22)))
    const wide=select(own.w.lessThan(1),.4,select(own.w.lessThan(2),.47,select(own.w.lessThan(3),.52,select(own.w.lessThan(PETAL),.3,select(own.w.lessThan(7),.34,select(own.w.lessThan(8),.2,.36))))))
    // None hangs before the eye like a stone.
    long.mulAssign(smoothstep(.6,1.7,length(p.sub(u.eye))))
    // Nothing smooths what flies. One that is finer than the picture is drawn as wide as a pixel and as much fainter, or it would be a hard white dot.
    if(part==='flying'){
      const pixel=length(p.sub(u.eye)).mul(2).div(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y.mul(screenSize.y)),drawn=max(long,pixel.mul(FINEST)).toVar()
      share.assign(long.div(drawn).pow2())
      long.assign(drawn.mul(step(.001,long)))
    }
    if(part==='shadow'&&loose){
      // It lies where the sun throws it. Where no ground is known, or a wall stands, there is none.
      const {sunDir}=sky.u,height=p.y.sub(loose.floorAt(p.xz)).toVar(),foot=p.xz.sub(sunDir.xz.mul(height.div(max(sunDir.y,.12)))).toVar(),ground=loose.floorAt(foot).toVar()
      long.mulAssign(step(abs(height),6).mul(step(abs(ground.sub(p.y)),6)))
      const from=along.mul(corner.x.sub(.45)).add(side.mul(corner.z.mul(wide))).mul(long).toVar(),lower=from.y.div(max(sunDir.y,.12))
      raised.assign(max(height,0))
      return vec3(foot.x.add(from.x).sub(sunDir.x.mul(lower)),ground.add(.012),foot.y.add(from.z).sub(sunDir.z.mul(lower)))
    }
    p.addAssign(along.mul(corner.x.sub(.45)).add(side.mul(corner.z.mul(wide))).add(top.mul(curl)).mul(long))
    facing.assign(cameraViewMatrix.mul(vec4(normalize(top.add(side.mul(corner.z.mul(form.y).mul(-.55)))),0)).xyz)
    return p
  })()
  material.positionNode=leaf(over?'lying':'all')
  const kind=dye.w.floor()
  const colours=()=>{
    // A petal is round with a notch at its tip, and paper has straight edges.
    const petal=sin(at.x.clamp(0,1).pow(1.3).mul(Math.PI)).max(0).pow(.6).sub(abs(at.y)).sub(smoothstep(.3,0,abs(at.y)).mul(smoothstep(.8,1,at.x)).mul(.8)),sheet=min(min(at.x,at.x.oneMinus()),abs(at.y).oneMinus().mul(.5))
    select(kind.lessThan(PETAL-.5),leafEdge(kind,at.x,at.y),select(kind.lessThan(PETAL+.5),petal,sheet)).lessThan(0).discard()
    const lot=fract(dye.w),vein=leafVein(kind,at.x,at.y),spots=smoothstep(.6,.95,sin(at.x.mul(19).add(lot.mul(60))).mul(sin(at.y.mul(11).add(lot.mul(90)))))
    // The side that lay below is pale. Wet leaves are dark.
    const colour=dye.rgb.mul(vein.mul(.22).mul(step(kind,PETAL-.5)).add(.94)).toVar()
    colour.assign(mix(colour,vec3(.085,.042,.02),spots.mul(.55).mul(step(kind,PETAL-.5))))
    // Paper has creases, dirt, and print: uneven lines, in columns on a page of a newspaper, with a headline there and a picture on a flyer. From further off
    // than lines can be told apart they are a grey.
    const slip=step(kind,7.5),page=step(8.5,kind),flyer=slip.add(page).oneMinus(),rows=select(kind.lessThan(8.5),13,38),line=at.x.mul(rows),across=at.y.mul(.5).add(.5),column=mix(across,fract(across.mul(3)),page)
    const long=fract(sin(floor(line).mul(12.99).add(floor(across.mul(3)).mul(page).mul(37.7)).add(floor(lot.mul(64)).mul(7.3))).mul(4375.5)),text=mix(step(.45,fract(line)),.5,smoothstep(.2,.6,fwidth(line))).mul(step(.1,column)).mul(step(column,long.mul(select(kind.lessThan(8.5),.55,.12)).add(select(kind.lessThan(8.5),.36,.8))))
    const inside=step(.08,at.x).mul(step(at.x,.93)).mul(step(.08,across)).mul(step(across,.92)),head=step(at.x,.17).mul(step(.1,at.x)).mul(step(across,.8)),shown=step(at.x,.52)
    const print=mix(text.mul(.4),head.mul(.62),page.mul(step(at.x,.2))).mul(inside).mul(flyer.mul(shown).oneMinus()),ink=mix(vec3(.3,.12,.08),mix(vec3(.08,.16,.25),vec3(.12,.2,.09),step(.66,lot)),step(.33,lot))
    const paper=step(PETAL+.5,kind).toVar(),crease=sin(at.x.mul(9).add(at.y.mul(5)).add(lot.mul(40))).mul(sin(at.x.mul(4).sub(at.y.mul(7)).add(lot.mul(90))))
    colour.assign(mix(colour,colour.mul(print.oneMinus()).mul(crease.mul(.11).add(.9)),paper))
    colour.assign(mix(colour,ink.mul(crease.mul(.2).add(1)),paper.mul(flyer).mul(shown).mul(inside)))
    colour.assign(mix(colour,colour.mul(.75).add(.05),step(faceDirection as unknown as F,0).mul(paper.oneMinus())))
    return vec4(colour.mul(sky.u.rain.mul(-.38).add(1)),1)
  }
  material.colorNode=Fn(colours)()
  material.normalNode=normalize(facing).mul(faceDirection as unknown as F) as V3
  material.roughnessNode=mix(mix(.5,.3,sky.u.rain),.85,u.passing)
  material.side=T.DoubleSide
  steady(material)
  const mesh=new T.Mesh(g,material)
  mesh.name='Fallen leaves'
  mesh.frustumCulled=false
  mesh.matrixAutoUpdate=false
  mesh.receiveShadow=true
  mesh.visible=false
  const high=over&&flying(over),shadows=over&&loose&&shadowed(over)
  function flying(over:Over){
    const material=new NodeMaterial(),sunny=varyingProperty('float','leafSunny'),{u:day}=sky,lamps=stirred?.display.lamps
    const front=varyingProperty('vec3','leafLampsBefore'),back=varyingProperty('vec3','leafLampsBehind')
    Object.assign(material,{name:'Flying leaves',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,forceSinglePass:true})
    material.vertexNode=Fn(()=>{
      const p=leaf('flying').toVar(),view=cameraViewMatrix.mul(vec4(p,1)).toVar()
      ahead.assign(view.z.negate())
      sunny.assign(sunAt(p.add(vec3(0,.1,0))))
      front.assign(vec3(0))
      back.assign(vec3(0))
      // Without the lamps a tram left a wake of black leaves in every lit street.
      if(lamps)If(day.night.greaterThan(.02).and(share.greaterThan(0)),()=>{
        const from=lamps.onBothSides(p,normalize(cameraWorldMatrix.mul(vec4(facing,0)).xyz).toVar())
        front.assign(from.front)
        back.assign(from.back)
      })
      return cameraProjectionMatrix.mul(view)
    })()
    material.fragmentNode=Fn(()=>{
      const colour=colours().rgb.toVar(),seen=over.clear(ahead.sub(.03)).toVar()
      seen.lessThan(.02).discard()
      const n=normalize(facing).mul(faceDirection as unknown as F).toVar(),up=cameraViewMatrix.mul(vec4(0,1,0,0)).xyz,sun=cameraViewMatrix.mul(vec4(day.sunDir,0)).xyz,beam=dot(n,sun)
      // A leaf in the air lets the sun through, and a petal or a page is lit all through from any side.
      const pale=step(PETAL-.5,kind)
      const light=mix(shadeOf(day),mix(day.horizon,day.skyMid,.5),sunny).mul(dot(n,up).mul(.35).add(1)).add(day.sunlight.mul(day.sunBright).mul(sunny).mul(max(beam,0).add(max(beam.negate(),0).mul(.6)).max(pale.mul(.45))).mul(1.5))
      // A pale petal or a page as bright as a dark leaf has to be would glow like a spark. It gets what it had on the ground.
      const usual=light.mul(select(kind.lessThan(PETAL-.5),1.25,.7))
      // Paper is seen against the street below it, so it gets the very light that the street has. By eye it came out darker than the asphalt in the sun.
      const beamed=max(day.open.sub(day.shaded),0).div(max(day.sunDir.y,.08)).mul(sunny),through=max(beam,0).add(max(beam.negate(),0).mul(.6)).max(.55)
      const sheet=day.shaded.mul(dot(n,up).mul(.2).add(.8)).add(mix(day.shaded,day.open,sunny).mul(.15)).add(beamed.mul(through))
      // What lands on the far side shines through, as the sun does.
      const own=(faceDirection as unknown as F).greaterThan(0),lit=select(own,front,back).add(select(own,back,front).mul(.6)).div(Math.PI)
      return vec4(colour.mul(select(kind.lessThan(PETAL+.5),usual,sheet)).add(lampPool(colour.mul(lit),true)),seen.mul(share))
    })()
    const mesh=new T.Mesh(g,material)
    Object.assign(mesh,{name:'Flying leaves',frustumCulled:false,matrixAutoUpdate:false,visible:false})
    over.scene.add(mesh)
    return mesh
  }
  /** What a flying paper takes from the light on the ground. Without it one cannot tell how high it flies. */
  function shadowed(over:Over){
    const material=new NodeMaterial(),sunny=varyingProperty('float','paperSunny'),{u:day}=sky,own=new T.InstancedBufferGeometry()
    // The papers are the first of all that lies here.
    own.setIndex(g.index)
    for(const [name,row] of Object.entries(g.attributes))own.setAttribute(name,row)
    own.instanceCount=SCRAPS
    Object.assign(material,{name:'Shadows of papers',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,forceSinglePass:true})
    material.vertexNode=Fn(()=>{
      const p=leaf('shadow').toVar(),view=cameraViewMatrix.mul(vec4(p,1)).toVar()
      ahead.assign(view.z.negate())
      sunny.assign(sunAt(p.add(vec3(0,.1,0))))
      return cameraProjectionMatrix.mul(view)
    })()
    material.fragmentNode=Fn(()=>{
      const edge=min(min(at.x,at.x.oneMinus()),abs(at.y).oneMinus().mul(.5)),soft=smoothstep(0,raised.mul(.06).add(.05),edge)
      const grey=vec3(.3,.55,.15),takes=dot(day.shaded,grey).div(max(dot(day.open,grey),.001)).oneMinus().clamp(0,1)
      return vec4(vec3(0),takes.mul(sunny).mul(soft).mul(smoothstep(2.6,.6,raised).mul(.75).add(.25)).mul(smoothstep(.1,.2,day.sunDir.y)).mul(over.clear(ahead.sub(.08))))
    })()
    const mesh=new T.Mesh(own,material)
    Object.assign(mesh,{name:'Shadows of papers',frustumCulled:false,matrixAutoUpdate:false,visible:false,renderOrder:-1})
    over.scene.add(mesh)
    return mesh
  }

  interface Shed {x:number;y:number;z:number;height:number;id:number;seed:number;tile:Tile}
  const slots=new Map<Shed,number>(),free=Array.from({length:TREES},(_,i)=>TREES-1-i),tint=new T.Color(),papers=new Map<string,number>(),bare=Array.from({length:SCRAPS},(_,i)=>i)
  let groves=new WeakMap<Tile,Shed[]>(),spring=false,known=''
  const grove=(tile:Tile)=>{
    let all=groves.get(tile)
    if(!all)groves.set(tile,all=tile.plants.flatMap(([x,y,z,height,name,seed])=>{
      const id=species.indexOf(name as typeof species[number])
      return height>3&&id>=0&&id!==2&&id!==3&&!(id>3&&id<7)&&(!spring||blossoms(id,seed))?[{x,y,z,height,id,seed,tile}]:[]
    }))
    return all
  }
  let round=0
  /** Lay the leaves of a tree around it. */
  function shed({x,y,z,height,id,seed,tile}:Shed,slot:number){
    const r=random(Math.imul(seed^0x51ab3c7d,2654435761)),wide=height*widthOf(id)*growth(id,seed)[0]*.5,own=foliage(id,spring?'spring':'autumn',seed),shape=spring?PETAL:kindOf(id)
    // A whole turn more tells `loose` that these are new.
    round=round%60+1
    const tracks=stirred?tracksNear(x,z,stirred.rails.at):[]
    // The more the crown has lost, the more lie there. Below a tree that is still full there are those of its neighbours.
    const remain=deep&&!spring?Math.min(1,.62+.5*lostBy(shape,x,z)):1
    const {spot,dye,form}=rows,size=[.036,.048,.072,.064,.04,.056,.022][shape]??.048
    for(let n=0;n<EACH;n++){
      const i=SCRAPS+slot*EACH+n,falls=n<FALLING,at=()=>{const a=r()*Math.PI*2,out=wide*(falls?.35+.65*r():1.25*r()**.62);return [x+Math.cos(a)*out,z+Math.sin(a)*out] as const}
      let [px,pz]=at()
      if(!falls&&r()>remain){form.setXYZW(i,0,0,0,0);continue}
      // The wind sweeps them together, so that they lie on top of each other in one place and hardly at all in the next.
      if(deep&&!falls&&patch(px,pz,2.3)<.55)[px,pz]=at()
      // Fewer reach the far track than the near one.
      const track=!falls&&tracks.length&&r()<DRAWN?tracks[Math.floor(tracks.length*r()**1.4)]:undefined
      if(track)[px,pz]=[track[0]+r()-.5,track[1]+r()-.5]
      const home=falls?[px,pz,false] as const:settle(tile,px,pz,r,stirred?.rails.at)
      const lies=home&&home[0]>tile.x&&home[1]>tile.z&&home[0]<tile.x+192&&home[1]<tile.z+192?localSurface(tile,home[0],home[1]):undefined
      if(!home||!lies||Math.abs(lies.y-y)>1.6||Math.hypot(home[0]-x,home[1]-z)<.3){form.setXYZW(i,0,0,0,0);continue}
      // On a lawn they lie on the tips of the grass.
      const age=r()*(falls?.3:!home[2]&&stirred?.rails.at(home[0],home[1])?.4:1),lawn=deep&&lies.id<2,pile=home[2]?.022*r():lawn?.012+.045*r():(deep?.02:.008)*r()
      spot.setXYZW(i,home[0],lies.y+.012+pile,home[1],(r()+round)*Math.PI*2)
      // One in the air has just left the tree. Those between the rails have just fallen, or the last tram would have taken them. Yellow when they fall, some still green, and brown after some days on the ground.
      tint.setRGB(...deep&&!spring?shedBy(shape,r()):own).multiplyScalar(.75+.5*r())
      if(spring){
        // Petals fade to a pale brown.
        tint.lerp(new T.Color(.3,.2,.13),Math.max(0,age-.6)*1.2)
      }else if(age>.25)tint.lerp(new T.Color(...(r()<.5?[.15,.068,.026] as const:[.085,.043,.022] as const)),Math.min(.94,(age-.25)*2.2))
      else if(age<.1)tint.lerp(new T.Color(.11,.13,.03),.7)
      dye.setXYZW(i,tint.r,tint.g,tint.b,shape+.02+.96*r())
      form.setXYZW(i,size*(.72+.6*r()),(deep?.3:.12)+(deep?.9:.5)*r()*r()*(age>.55?1.6:1),(r()-.5)*(home[2]?.4:lawn?.9:deep?.45:.22),falls?height*(.45+.4*r()):0)
    }
    send(SCRAPS+slot*EACH,EACH)
  }
  function send(first:number,n:number){
    for(const row of Object.values(rows)){
      row.addUpdateRange(first*4,n*4)
      row.needsUpdate=true
    }
  }
  /** Lay a piece of paper where the wind has left it: between the rails, along the kerb, or where it fell. False while the ground there is not known. */
  function strew(x:number,z:number,seed:number,y:number,i:number){
    const {spot,dye,form}=rows,r=random(seed^0x2f6b1d),tile=tiles.get(cellKey(x,z))
    form.setXYZW(i,0,0,0,0)
    if(!tile)return false
    const own=surfaceId(tile,x,z)
    // Nobody drops any in a wood or on a lawn.
    if(!SWEPT.has(own)&&!PATHS.has(own))return true
    const tracks=stirred?tracksNear(x,z,stirred.rails.at):[],track=tracks.length&&r()<.5?tracks[Math.floor(tracks.length*r())]:undefined
    const home=track??settle(tile,x,z,r,stirred?.rails.at)
    if(!home||cellKey(home[0],home[1])!==cellKey(x,z))return true
    const lies=localSurface(tile,home[0],home[1]),[kind,long,colour]=paperOf(r())
    if(Math.abs(lies.y-y)>6)return true
    round=round%60+1
    spot.setXYZW(i,home[0],lies.y+.02,home[1],(r()+round)*Math.PI*2)
    tint.setRGB(colour[0],colour[1],colour[2]).multiplyScalar(.8+.3*r())
    dye.setXYZW(i,tint.r,tint.g,tint.b,kind+.02+.96*r())
    form.setXYZW(i,long,.1+.25*r(),(r()-.5)*.12,0)
    return true
  }
  function drop(slot:number){
    const first=SCRAPS+slot*EACH
    rows.form.array.fill(0,first*4,(first+EACH)*4)
    rows.form.addUpdateRange(first*4,EACH*4)
    rows.form.needsUpdate=true
    free.push(slot)
  }
  let lastX=Infinity,lastZ=Infinity,waiting:Shed[]=[]
  /** Which trees are near enough to have leaves. */
  function look(x:number,z:number,y:number){
    lastX=x;lastZ=z
    const scraps=new Map(scrapsNear(x,z,REACH).map(one=>[one.id,one]))
    for(const [id,i] of papers)if(!scraps.has(id)){papers.delete(id);bare.push(i);rows.form.setXYZW(i,0,0,0,0);send(i,1)}
    for(const [id,one] of scraps){
      const i=papers.has(id)?undefined:bare.pop()
      if(i===undefined)continue
      if(!strew(one.x,one.z,one.seed,y,i)){bare.push(i);continue}
      papers.set(id,i)
      send(i,1)
      stirred?.air.wake()
    }
    if(known==='summer')return
    const near:[Shed,number][]=[]
    for(const key of new Set([-1,1].flatMap(a=>[-1,1].map(b=>cellKey(x+a*REACH,z+b*REACH))))){
      const tile=tiles.get(key)
      if(tile)for(const one of grove(tile)){
        const d=Math.hypot(one.x-x,one.z-z)
        if(d<REACH)near.push([one,d])
      }
    }
    near.sort((a,b)=>a[1]-b[1])
    const wanted=new Set(near.slice(0,TREES).map(([one])=>one))
    for(const [one,slot] of slots)if(!wanted.has(one)){slots.delete(one);drop(slot)}
    waiting=[...wanted].filter(one=>!slots.has(one)).reverse()
  }
  function clear(){
    for(const [,slot] of slots)drop(slot)
    slots.clear()
    for(const [,i] of papers){bare.push(i);rows.form.setXYZW(i,0,0,0,0);send(i,1)}
    papers.clear()
    waiting=[]
    lastX=Infinity
  }
  return {
    mesh,
    /** One tree sheds its leaves in a picture. After a jump all of them do. */
    update(time:number,/** Undefined where nothing lies: in winter, and below the ground. */season:'spring'|'summer'|'autumn'|undefined,eye:T.Vector3,near:Iterable<Mover>,wet=0,/** Whether the picture is put together from earlier ones, as on Ultra. */whole=false,year?:Year){
      if(season&&season!==known){
        clear()
        known=season
        spring=season==='spring'
        groves=new WeakMap()
      }
      if(!season){
        if(mesh.visible)clear()
        mesh.visible=false
        if(high)high.visible=false
        if(shadows)shadows.visible=false
        return
      }
      u.passing.value=year?1:0
      u.down.value=year?.fallen??1
      u.under.value=year?.gone??0
      const jump=Math.hypot(eye.x-lastX,eye.z-lastZ)
      if(!(jump<3)){stirred?.rails.look(eye);look(eye.x,eye.z,eye.y)}
      // The tiles may still be on their way.
      else if(waiting.length+slots.size===0&&(season==='autumn'||!tiles.has(cellKey(eye.x,eye.z))))lastX=Infinity
      for(let left=jump<30?1:TREES;left>0&&waiting.length;left--){
        const one=waiting.pop(),slot=free.pop()
        if(!one||slot===undefined)break
        shed(one,slot)
        stirred?.air.wake()
        slots.set(one,slot)
      }
      mesh.visible=slots.size+papers.size>0
      g.instanceCount=SCRAPS+EACH*(1+Math.max(-1,...slots.values()))
      loose?.only(g.instanceCount)
      // A pass of their own only while something flies. High draws all leaves in one.
      const apart=!!high&&whole&&mesh.visible&&!!stirred?.air.stirred
      if(high)high.visible=apart
      if(shadows)shadows.visible=apart&&papers.size>0
      u.apart.value=Number(apart)
      if(mesh.visible)loose?.update(eye,wet,jump>=30)
      u.time.value=time%4096
      u.eye.value.copy(eye)
      let n=0
      for(const {x,z,speed,half} of near){
        if(n===MOVERS)break
        if(Math.hypot(x-eye.x,z-eye.z)<REACH+10)movers[n++].set(x,z,Math.min(1.2,Math.max(0,speed-1.5)/7),half)
      }
      for(;n<MOVERS;n++)movers[n].set(0,0,0,1)
    },
    clear,
    dispose(){g.dispose();material.dispose();mesh.removeFromParent();loose?.dispose();high?.material.dispose();high?.removeFromParent();shadows?.geometry.dispose();shadows?.material.dispose();shadows?.removeFromParent()}
  }
}
