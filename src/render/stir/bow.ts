import * as T from 'three'
import {NodeMaterial,StorageTexture,type Node,type Texture as GpuTexture} from 'three/webgpu'
import {Discard,Fn,If,Loop,abs,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,clamp,cos,cross,dFdx,dFdy,dot,exp,float,floor,fract,instanceIndex,instancedArray,int,ivec2,length,max,min,mix,normalize,
  positionGeometry,select,sign,sin,smoothstep,sqrt,step,texture,textureStore,uint,uvec2,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {crushed} from '../cleared-snow.js'
import {glint} from '../glint.js'
import type {Display} from '../gpu/display.js'
import {SheenMaterial} from '../gpu/lit.js'
import {number,steady} from '../gpu/nodes.js'
import {grit} from '../grit.js'
import {addLamplight} from '../lamplight.js'
import {SNOW} from '../materials.js'
import type {Over} from '../showers.js'
import {streetFill} from '../street-sky.js'
import {snowFill} from '../street-snow.js'
import {cornerSun,shadeOf} from '../sun-at.js'
import type {SkyUniforms} from '../weather.js'

/** The bow wave of a tram in deep snow, on Ultra. A strip of small cells follows the rails. The front passes each row of it once, and at that moment
 * the row gives up its snow: what stood in the way flies to both sides and lies there afterwards, pressed closer. How high it lies, what flies and
 * where that comes down follow from the time since then, so nothing is counted twice and a picture costs only the new rows. */

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Metres to a cell, rows along the rails and cells across them. */
const CELL=.05,ROWS=1536,ACROSS=192,HALF=ACROSS*CELL/2
/** Rows before the front that lie ready, the nearest of them that are left alone because the tram already presses the wide field there, and those that one step can cut. */
const AHEAD=80,CLOSE=24,CUT=32
/** Metres from the middle to the side of a tram, to a rail, and of snow that its belly leaves. */
const SIDE=1.28,RAIL=.5,BELLY=.07
/** How much room thrown snow takes of what it had, and the share of it that stays in the air as powder. */
const PRESSED=.62,POWDER=.07
/** Metres a second below which a front only pushes. Ploughs on roads begin to throw at about 12 km/h. */
const THROWS=3.2
const GRAVITY=9.81
/** Metres to a square of the map that says where this strip lies, and squares to a side. */
const SQUARE=.5,SQUARES=256
/** Lumps to a row, and all of them. */
const LUMPS=40,MANY=7200
/** Steps along each sheet and up it. */
const LONG=110,TALL=16
/** Layers of the dust along each side, and seconds for which it hangs there. */
const VEILS=3,HANGS=3.2
/** The front of a tram: its place, its way and metres a second. */
export interface Front {x:number;z:number;tx:number;tz:number;speed:number}
/** Where the snow of the storm lies: its depth, and the ground below it with what kind that is, by their place in the world. */
export interface Lies {deep(p:V2):F;ground(p:V2):V4}

let map:T.DataTexture|undefined
/** Where the strip takes the place of the wide field: 1 inside it. */
const held=()=>map??=Object.assign(new T.DataTexture(new Uint8Array(SQUARES*SQUARES),SQUARES,SQUARES,T.RedFormat),{name:'Strip of the bow wave',wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,minFilter:T.LinearFilter,magFilter:T.LinearFilter,needsUpdate:true})
export const inStrip=(p:V2)=>(texture(held()).sample(p.div(SQUARE*SQUARES)).level(float(0)) as unknown as V4).r.greaterThan(.5)

export function createBow(display:Display,u:SkyUniforms,lies:Lies,over:Over|undefined){
  const picture=Object.assign(new StorageTexture(ROWS,ACROSS),{name:'Cut of the bow wave',type:T.HalfFloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false})
  const poses=Object.assign(new T.DataTexture(new Float32Array(ROWS*2*4),ROWS,2,T.RGBAFormat,T.FloatType),{name:'Way of the bow wave'}),way=poses.image.data as unknown as Float32Array
  const prior=instancedArray(ROWS*ACROSS,'float'),clock=number(),front=number(),from=number(),count=number(),start=number(),pace=number(),one=float(1)
  const wrap=(row:F)=>row.sub(floor(row.div(ROWS)).mul(ROWS))
  const load=(row:F,cell:F)=>texture(picture as unknown as GpuTexture).load(ivec2(vec2(wrap(row),cell.clamp(0,ACROSS-1)).add(.5))) as unknown as V4
  const poseOf=(row:F)=>texture(poses).load(ivec2(vec2(wrap(row),0).add(vec2(.5,0)))) as unknown as V4,timeOf=(row:F)=>texture(poses).load(ivec2(vec2(wrap(row).add(.5),1))) as unknown as V4
  const grain=(p:V2,metres:number)=>texture(grit).sample(p.div(metres*256)).level(float(0)) as unknown as V4
  const placeOf=(pose:V4,side:F)=>pose.xy.add(vec2(pose.w.negate(),pose.z).mul(side)) as unknown as V2
  const sideOf=(cell:F)=>cell.add(.5).mul(CELL).sub(HALF)
  const rowOf=()=>from.add(float(instanceIndex.div(uint(ACROSS)))).toVar(),cellOf=()=>float(instanceIndex.mod(uint(ACROSS))).toVar()
  const slot=(row:F,cell:F)=>int(wrap(row).mul(ACROSS).add(cell).add(.5)),spot=(row:F,cell:F)=>uvec2(uint(wrap(row).add(.5)),uint(cell.add(.5)))

  const lay=Fn(()=>{
    const row=rowOf(),cell=cellOf(),p=placeOf(poseOf(row).toVar(),sideOf(cell)).toVar(),deep=select(lies.ground(p).w.lessThan(-.5),-1,lies.deep(p)).toVar()
    prior.element(slot(row,cell)).assign(deep)
    textureStore(picture,spot(row,cell),vec4(deep.max(0),deep.max(0),0,0)).toStack()
  })().compute(AHEAD*ACROSS)
  lay.setName('Snow before a tram')
  const cut=Fn(()=>{
    const row=rowOf(),cell=cellOf()
    If(row.lessThan(from.add(count)),()=>{
      const side=sideOf(cell).toVar(),out=abs(side).toVar(),p=placeOf(poseOf(row).toVar(),side).toVar(),had=prior.element(slot(row,cell)).toVar(),deep=had.max(0).toVar(),speed=timeOf(row).y.toVar()
      // All that stands before the front, in square metres of its cross-section.
      const taken=float(0).toVar(),first=Math.round((HALF-SIDE)/CELL),wide=Math.round(2*SIDE/CELL/2)
      Loop(wide,({i}:{i:Node<'int'>})=>{taken.addAssign(prior.element(slot(row,float(i).mul(2).add(first))).sub(BELLY).max(0).mul(2*CELL))})
      const own=taken.mul(.5*PRESSED).toVar(),thrown=smoothstep(THROWS,9,speed).mul(.62).toVar()
      // What is only pushed stands as a wall beside the tram. What flies comes down farther out, the faster the farther.
      const rough=grain(p,.42).x.mul(.55).add(grain(p,1.7).y.mul(.6)).add(.42).toVar()
      const berm=own.mul(thrown.oneMinus()).toVar(),reach=sqrt(berm).mul(1.1).add(.35).toVar(),x=out.sub(SIDE).div(reach).toVar()
      const near=smoothstep(-.04,.22,x).mul(smoothstep(1,.22,x)).mul(berm.div(reach.mul(.5)))
      const middle=speed.mul(.15).add(SIDE+.4).toVar(),spread=speed.mul(.055).add(.8).toVar(),off=out.sub(middle).div(spread).toVar(),far=off.mul(off).oneMinus().max(0).pow2().mul(own.mul(thrown).mul(1-POWDER).div(spread.mul(16/15)))
      const fell=near.add(far).toVar(),clods=smoothstep(.56,.8,grain(p,.19).x).mul(.05).add(smoothstep(.6,.85,grain(p,.47).z).mul(.07))
      const added=fell.mul(rough).add(clods.mul(smoothstep(.008,.05,fell))).mul(step(SIDE-.03,out)).mul(step(0,had)).toVar()
      const lane=smoothstep(SIDE+.02,SIDE-.05,out).toVar(),groove=smoothstep(.13,.07,abs(out.sub(RAIL))),left=min(deep,grain(p,.6).x.mul(.05).add(BELLY-.025)).mul(groove.oneMinus())
      const stays=mix(deep.add(added),left,lane)
      textureStore(picture,spot(row,cell),vec4(deep,stays,taken,smoothstep(.01,.07,added).max(lane.mul(.5)))).toStack()
    })
  })().compute(CUT*ACROSS)
  cut.setName('Cut of a tram')

  /** Metres of snow at a row and a cell now. */
  const highAt=(row:F,cell:F)=>{
    const s=load(row,cell).toVar(),side=sideOf(cell).toVar(),out=abs(side).toVar(),time=timeOf(row).toVar(),age=clock.sub(time.x).toVar(),passed=step(row,front)
    // It lands after its flight, the outer part later.
    const wait=out.sub(SIDE).max(0).mul(.3),fallen=smoothstep(wait,wait.add(.3),age)
    const before=row.sub(front).mul(CELL).toVar(),long=pace.mul(.05).add(.45),heap=before.div(long).oneMinus().clamp(0,1).toVar()
    // Before the front it is pushed up into a heap that runs out to both sides.
    const pushed=heap.mul(heap).mul(smoothstep(SIDE+.45,.5,out)).mul(min(s.x.mul(1.5),.5)).mul(smoothstep(.4,2.5,pace)).mul(smoothstep(.06,.16,s.x))
    return mix(s.x.add(pushed),mix(s.x,s.y,select(out.lessThan(SIDE),one,fallen)),passed)
  }
  const place=varyingProperty('vec3','bowAt'),lean=varyingProperty('vec2','bowLean'),deep=varyingProperty('float','bowDeep'),broken=varyingProperty('float','bowBroken'),sunk=varyingProperty('float','bowSunk'),there=varyingProperty('float','bowThere')
  const material=new SheenMaterial(light=>{
    light.indirectDiffuse.mulAssign(streetFill(u,place).mul(sunk.oneMinus()))
    snowFill(light,sunk.mul(.6).oneMinus(),u)
    addLamplight(light,place,vec3(0,1,0))
  })
  material.positionNode=Fn(()=>{
    const row=floor(front.add(AHEAD-20).div(2)).mul(2).sub(positionGeometry.x).toVar(),cell=positionGeometry.z.add(HALF).div(CELL).sub(.5).toVar(),pose=poseOf(row).toVar(),p=placeOf(pose,sideOf(cell)).toVar()
    const here=highAt(row,cell).toVar(),c=load(row,cell).toVar(),land=lies.ground(p).toVar(),ground=land.y.add(land.z)
    const rx=highAt(row,cell.add(1)).sub(highAt(row,cell.sub(1))).div(2*CELL).toVar(),rz=highAt(row.add(1),cell).sub(highAt(row.sub(1),cell)).div(2*CELL).toVar()
    lean.assign(pose.zw.mul(rz).add(vec2(pose.w.negate(),pose.z).mul(rx)))
    deep.assign(here)
    broken.assign(c.w.mul(step(row,front)))
    // Between the walls less of the sky is seen.
    const wall=max(load(row,float((HALF-SIDE)/CELL-5)).y,load(row,float((HALF+SIDE)/CELL+5)).y)
    sunk.assign(wall.sub(here).max(0).mul(1.1).mul(smoothstep(SIDE+.1,SIDE-.5,abs(sideOf(cell))).mul(.45).add(.55)).mul(step(abs(sideOf(cell)),SIDE+.1)).min(.55))
    there.assign(step(start,row).mul(step(land.w,-.5).oneMinus()))
    place.assign(vec3(p.x,ground.add(here).sub(.012),p.y))
    return place
  })()
  const shape=Fn(()=>{
    const p=place.xz,px=dFdx(p),py=dFdy(p),pixel=max(px.length(),py.length()),lumps=crushed(p,px,py,pixel),fine=grain(p,.05).xy.sub(.5).mul(.2)
    const rise=lean.clamp(-2.6,2.6).add(lumps.lean.negate().mul(broken.mul(1.5).add(.06))).add(fine)
    return vec4(rise,lumps.open.mul(broken),lumps.high.mul(broken))
  })().toVar()
  material.normalNode=normalize(cameraViewMatrix.mul(vec4(shape.x.negate(),1,shape.y.negate(),0)).xyz)
  material.colorNode=Fn(()=>{
    const p=place.xz,own=shape.toVar()
    Discard(there.lessThan(.99).or(inStrip(p).not()))
    Discard(deep.add(own.w).lessThan(grain(p,.045).x.mul(.012).add(grain(p,.2).y.mul(.014)).add(.004)))
    return vec3(...SNOW).mul(grain(p,.03).x.mul(.05).add(.93)).mul(own.z.mul(.6).add(1).clamp(.5,1.1)).mul(mix(vec3(1),vec3(.6,.68,.8),sunk))
  })()
  Object.assign(material,{name:'Cut of a tram',roughness:.93,metalness:0})
  const corners:number[]=[],index:number[]=[],sides:number[]=[]
  for(let s=0;s<HALF-CELL;s+=s<.3||s>.75&&s<1.05?.1:s<2.6?CELL:.15)sides.push(s)
  const columns=[...sides.slice(1).reverse().map(s=>-s),...sides],lines=(ROWS-8)/2
  for(let r=0;r<=lines;r++)for(const s of columns)corners.push(r*2,0,s)
  for(let r=0;r<lines;r++)for(let c=0;c+1<columns.length;c++){const a=r*columns.length+c,b=a+columns.length;index.push(a,a+1,b,b,a+1,b+1)}
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(corners,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(corners.map((_,i)=>i%3===1?1:0),3))
  geometry.setIndex(index)
  Object.assign(material,{side:T.DoubleSide})
  const mesh=new T.Mesh(geometry,steady(material))
  Object.assign(mesh,{name:'Aukaisu',frustumCulled:false,matrixAutoUpdate:false,receiveShadow:true,visible:false})

  /** Where something is that left the front at a row, so many seconds ago: `up` is how steeply it went from 0 to 1, and `lot` how it differs from the rest. */
  const flight=(row:F,side:F,up:F,age:F,much:F,speed:F,lot:V3)=>{
    const pose=poseOf(row).toVar(),ahead=vec3(pose.z,0,pose.w),aside=vec3(pose.w.negate(),0,pose.z).mul(side)
    const strong=min(speed,13).mul(smoothstep(.12,.75,much).mul(.45).add(.55)).toVar()
    // It slides up the round front and off it, the top farthest out, so that the crest hangs over. The tram takes some of it along.
    const rise=strong.mul(up.mul(up.mul(-.16).add(.45)).add(.07)).mul(lot.x.mul(.3).add(.85)).toVar(),wide=strong.mul(up.mul(up).mul(.16).add(.31)).mul(lot.y.mul(.3).add(.85)),along=strong.mul(up.mul(.24).add(.38)).mul(lot.z.mul(.5).add(.75))
    const drag=.55,gone=one.sub(exp(age.mul(-drag))).div(drag).toVar(),off=wide.mul(gone).add(SIDE-.12).toVar(),land=lies.ground(pose.xy.add(aside.xz.mul(SIDE))).toVar(),floor_=land.y.add(land.z).add(load(row,floor(side.mul(off.max(SIDE+.1)).add(HALF).div(CELL))).x).toVar()
    const at=vec3(pose.x,0,pose.y).add(ahead.mul(along.mul(gone).sub(.3))).add(aside.mul(off)).toVar()
    at.y.assign(floor_.add(up.mul(.22).sub(.04)).add(rise.mul(gone)).sub(age.mul(age).mul(GRAVITY/2)))
    return {at,floor:floor_,way:ahead.mul(along).add(aside.mul(wide)).add(vec3(0,rise.sub(age.mul(GRAVITY)),0))}
  }
  /** The light that snow in the air has there: from the sky and from lamps, what the sun adds, and in the fourth channel how much of that comes through it to the eye. */
  const lightAt=(p:V3,view:V4,floor_:F)=>{
    const sight=normalize(p.sub(cameraPosition)).toVar(),through=max(0,dot(sight,u.sunDir)).pow(4).mul(1.7).add(.5),sky=mix(u.skyMid,u.horizon,.5),open=cornerSun(view,floor_).toVar()
    const light=mix(shadeOf(u),sky,open.mul(u.sunBright.mul(-.45).add(1))).toVar()
    const lamps=display.lamps
    if(lamps)If(u.night.greaterThan(.02),()=>{
      const lit=vec3(0).toVar()
      lamps.around(p,(source,glow)=>{
        const delta=source.xyz.sub(p).toVar(),d=dot(delta,delta).toVar(),reach=floor(source.w).div(16),share=max(0,one.sub(d.div(reach.mul(reach))))
        const onwards=smoothstep(-.2,.98,dot(delta,sight).div(d.sqrt().max(.01))).pow2().mul(1.5).add(.55)
        lit.addAssign(glow.rgb.mul(share.mul(share)).div(d.add(6)).mul(onwards).mul(select(glow.w.greaterThan(0),.06,1)))
      })
      light.addAssign(glint(lit.mul(1.5),.7).mul(u.night))
    })
    return {soft:light,sun:vec4(u.sunlight.mul(u.sunBright).mul(open),through)}
  }
  const blend={transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,forceSinglePass:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}
  const flying=new T.Group()
  flying.name='Keulakuohu'
  flying.visible=false
  const lit=varyingProperty('vec3','bowLit'),sunny=varyingProperty('vec4','bowSunny'),far=varyingProperty('float','bowAhead'),some=varyingProperty('float','bowSome')
  if(over){
    // The sheet itself: all that left the front within the last second, joined up. It tears while it falls.
    const skin=new NodeMaterial(),cloth=varyingProperty('vec3','bowCloth'),spent=varyingProperty('float','bowSpent'),world=varyingProperty('vec3','bowWorld')
    Object.assign(skin,{...blend,name:'Sheet of the bow wave'})
    skin.vertexNode=Fn(()=>{
      const back=positionGeometry.x.mul(positionGeometry.x).mul(pace.mul(1.3).add(.6)).div(CELL).toVar(),row=front.sub(back).max(start.add(1)).toVar(),low=floor(row).toVar(),up=positionGeometry.y,side=positionGeometry.z,where=vec4(2,2,2,1).toVar()
      const time=timeOf(low).toVar(),much=load(low,float(0)).z.toVar(),age=clock.sub(time.x).add(low.sub(row).mul(CELL).div(time.y.max(1))).max(0).toVar()
      // Its corners all keep their places, or the skin would stretch from those that fly to those that do not.
      {
        const wave=grain(vec2(low.mul(CELL),side.mul(9)),1.9),wild=grain(vec2(low.mul(CELL),up.mul(1.3).add(side.mul(5))),.7)
        const {at,floor:base}=flight(low,side,up.mul(wave.x.mul(.5).add(.72)),age,much,time.y,vec3(wave.y,wave.z,wild.x))
        // A step between two rows would show as a pleat.
        at.xz.addAssign(poseOf(low).zw.mul(row.sub(low).mul(CELL)))
        at.addAssign(wild.xyz.sub(.5).mul(age.min(.5)).mul(.42))
        const mv=cameraViewMatrix.mul(vec4(at,1)).toVar()
        cloth.assign(vec3(row.mul(CELL),up,side))
        spent.assign(age)
        some.assign(smoothstep(.05,.4,much).mul(smoothstep(THROWS,7.5,time.y)).mul(step(start.add(1.5),row)).mul(smoothstep(base.sub(.05),base.add(.1),at.y)))
        far.assign(mv.z.negate())
        world.assign(at)
        const light=lightAt(at,mv,base)
        lit.assign(light.soft)
        sunny.assign(light.sun)
        where.assign(cameraProjectionMatrix.mul(mv))
      }
      return where
    })()
    skin.fragmentNode=Fn(()=>{
      const p=vec2(cloth.x.mul(1.9).add(cloth.z.mul(3.7)).add(cloth.y.mul(.5)),cloth.y.mul(.8).sub(spent.mul(.3))).toVar(),clots=(texture(grit).sample(p.mul(5/256)) as unknown as V4),crumbs=(texture(grit).sample(p.mul(23/256)) as unknown as V4),dust=(texture(grit).sample(p.mul(71/256)) as unknown as V4)
      const torn=clots.x.mul(.36).add(crumbs.y.mul(.38)).add(dust.z.mul(.26)).toVar(),top=cloth.y
      // In films it is a mound that nobody sees through, and only its crest and its end are in rags.
      const hole=smoothstep(.3,1.05,spent).mul(.66).add(top.pow(5).mul(.4)).sub(smoothstep(.3,.05,spent).mul(.12)).add(.01).toVar(),body=smoothstep(hole,hole.add(.11),torn).mul(smoothstep(1,.9,top)).mul(smoothstep(1.05,.72,spent)).toVar()
      const soft=clamp(over.rest(far).div(.12).add(.35),0,1),cover=body.mul(some).mul(soft).mul(.97).toVar()
      const bent=normalize(cross(dFdx(world),dFdy(world))).toVar(),flat=bent.mul(sign(dot(bent,cameraPosition.sub(world)))).toVar(),relief=torn.sub(.5).mul(1.7).add(.97).clamp(.6,1.2)
      // Its body is grey against the sun, and the light comes through where it is thin.
      const thin=smoothstep(.75,.1,body).add(top.pow(6).mul(.5)).min(1),direct=max(0,dot(flat,u.sunDir)).mul(smoothstep(1,.4,spent).mul(.6).add(.1)).add(thin.mul(sunny.w).mul(.5))
      return vec4(lit.mul(flat.y.mul(.16).add(.8)).add(sunny.rgb.mul(direct)).mul(relief).mul(cover),cover)
    })()
    const net:number[]=[],net_:number[]=[]
    for(const side of [-1,1]){
      const base=net.length/3
      for(let a=0;a<=LONG;a++)for(let e=0;e<=TALL;e++)net.push(a/LONG,e/TALL,side)
      for(let a=0;a<LONG;a++)for(let e=0;e<TALL;e++){const i=base+a*(TALL+1)+e,j=i+TALL+1;net_.push(i,i+1,j,j,i+1,j+1)}
    }
    const wide=new T.BufferGeometry()
    wide.setAttribute('position',new T.Float32BufferAttribute(net,3))
    wide.setIndex(net_)
    const sheet=new T.Mesh(wide,skin)
    // Lumps from crumbs to a fist. They keep their place in the row that they came from.
    const clod=new NodeMaterial(),disc=varyingProperty('vec2','bowDisc'),turned=varyingProperty('float','bowTurned')
    Object.assign(clod,{...blend,name:'Lumps of the bow wave'})
    clod.vertexNode=Fn(()=>{
      const n=float(instanceIndex),row=floor(front).sub(floor(n.div(LUMPS))).toVar(),lot=grain(vec2(row.mul(1.37),n.mod(LUMPS).mul(5.31)).mul(256),1).toVar(),more=grain(vec2(n.mod(LUMPS).mul(3.7).add(.5),row.mul(2.11)).mul(256),1).toVar(),where=vec4(2,2,2,1).toVar()
      const time=timeOf(row).toVar(),much=load(row,float(0)).z.toVar(),age=clock.sub(time.x).toVar(),side=sign(n.mod(2).sub(.5))
      // The more there is and the faster it goes, the more lumps fly.
      If(row.greaterThan(start).and(much.greaterThan(.04)).and(age.greaterThan(0)).and(age.lessThan(1.5)).and(more.w.lessThan(much.mul(.9).add(.35))).and(time.y.greaterThan(THROWS*.8)),()=>{
        const {at,floor:base,way:course}=flight(row,side,lot.x.mul(1.25).sub(.12).clamp(0,1),age,much,time.y,vec3(lot.yz,more.x).mul(1.7).sub(.35)),down=at.y.sub(base)
        const size=more.y.pow(7).mul(.06).add(.008).mul(smoothstep(-.02,.05,down)).toVar(),mv=cameraViewMatrix.mul(vec4(at,1)).toVar(),turn=lot.w.mul(6.28).add(age.mul(more.x.sub(.5)).mul(14)),c=cos(turn),s=sin(turn)
        const smear=cameraViewMatrix.mul(vec4(course,0)).xy.mul(.007).toVar(),off=vec2(positionGeometry.x.mul(c).sub(positionGeometry.y.mul(s)),positionGeometry.x.mul(s).add(positionGeometry.y.mul(c))).toVar(),least=mv.z.negate().mul(.0014).toVar(),drawn=max(size,least)
        mv.xy.addAssign(off.mul(drawn).add(smear.mul(sign(dot(off,smear))).mul(.5)))
        disc.assign(positionGeometry.xy.mul(2))
        turned.assign(lot.w.add(more.x))
        some.assign(size.div(drawn).pow2().mul(smoothstep(0,.05,age)))
        far.assign(mv.z.negate())
        const light=lightAt(at,mv,base)
        lit.assign(light.soft.add(light.sun.rgb.mul(light.sun.w.mul(.42))).mul(off.y.mul(.35).add(.9)))
        where.assign(cameraProjectionMatrix.mul(mv))
      }).Else(()=>{some.assign(0)})
      return where
    })()
    clod.fragmentNode=Fn(()=>{
      const rough=(texture(grit).sample(disc.mul(.8).add(turned.mul(37)).div(256)) as unknown as V4),r=disc.length().add(rough.x.sub(.5).mul(.7)),cover=smoothstep(.95,.7,r).mul(some).mul(over.clear(far)).toVar()
      return vec4(lit.mul(rough.y.mul(.35).add(.8)).mul(cover),cover)
    })()
    const quad=new T.InstancedBufferGeometry()
    quad.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,-.5,.5,0,.5,.5,0],3))
    quad.setIndex([0,1,2,2,1,3])
    quad.instanceCount=MANY
    const lumps=new T.Mesh(quad,clod)
    // Behind the sheet only the finest stays up, a hand to a knee above the ground, and the wind of the tram draws it out into streaks.
    const veil=new NodeMaterial(),thread=varyingProperty('vec4','bowThread')
    Object.assign(veil,{...blend,name:'Dust of the bow wave'})
    veil.vertexNode=Fn(()=>{
      const back=positionGeometry.x.mul(positionGeometry.x).mul(pace.mul(HANGS).add(1)).div(CELL).toVar(),row=front.sub(back).max(start.add(1)).toVar(),low=floor(row).toVar(),up=positionGeometry.y,side=sign(positionGeometry.z).toVar(),layer=abs(positionGeometry.z).sub(1).toVar()
      const time=timeOf(low).toVar(),pose=poseOf(low).toVar(),much=load(low,float(0)).z.toVar(),age=clock.sub(time.x).add(low.sub(row).mul(CELL).div(time.y.max(1))).max(0).toVar()
      const along=row.mul(CELL).toVar(),lot=grain(vec2(along,layer.mul(7).add(side.mul(3))),2.3).toVar(),tall=age.min(1.6).mul(.16).add(.2).mul(lot.x.mul(.9).add(.55)),out=layer.mul(.55).add(SIDE+.08).add(age.min(2).mul(.32)).add(lot.y.sub(.5).mul(.4)).add(up.mul(.12))
      const p=pose.xy.add(pose.zw.mul(row.sub(low).mul(CELL))).add(vec2(pose.w.negate(),pose.z).mul(side.mul(out))).toVar(),land=lies.ground(p).toVar(),base=land.y.add(land.z).add(load(low,floor(side.mul(out).add(HALF).div(CELL))).y).toVar()
      const at=vec3(p.x,base.sub(.03).add(up.mul(tall)),p.y).toVar(),mv=cameraViewMatrix.mul(vec4(at,1)).toVar(),light=lightAt(at,mv,base)
      // The air beside the tram takes it along for a while.
      thread.assign(vec4(along.sub(one.sub(exp(age.mul(-1.1))).mul(time.y).mul(.45)),up,layer.mul(5).add(side),age))
      some.assign(smoothstep(.05,.35,much).mul(smoothstep(THROWS+1,9,time.y)).mul(smoothstep(.12,.5,age)).mul(smoothstep(HANGS,.9,age)).mul(step(-.5,land.w)))
      far.assign(mv.z.negate())
      lit.assign(light.soft.add(light.sun.rgb.mul(light.sun.w.mul(.4))))
      return cameraProjectionMatrix.mul(mv)
    })()
    veil.fragmentNode=Fn(()=>{
      const p=vec2(thread.x.mul(.55).add(thread.z.mul(3.1)),thread.y.mul(.8).add(thread.z)).toVar(),long=(texture(grit).sample(p.mul(vec2(2.1,7).div(256))) as unknown as V4),fine=(texture(grit).sample(p.mul(vec2(9,31).div(256))) as unknown as V4)
      const streaks=smoothstep(.3,.85,long.x.mul(.7).add(fine.y.mul(.3))),cover=streaks.mul(thread.y.oneMinus().clamp(0,1).pow(1.7)).mul(smoothstep(0,.12,thread.y)).mul(some).mul(.34).mul(clamp(over.rest(far).div(.3),0,1)).toVar()
      return vec4(lit.mul(cover),cover)
    })()
    const low:number[]=[],low_:number[]=[]
    for(const side of [-1,1])for(let layer=1;layer<=VEILS;layer++){
      const base=low.length/3
      for(let a=0;a<=LONG;a++)for(let e=0;e<=3;e++)low.push(a/LONG,e/3,side*layer)
      for(let a=0;a<LONG;a++)for(let e=0;e<3;e++){const i=base+a*4+e,j=i+4;low_.push(i,i+1,j,j,i+1,j+1)}
    }
    const ribbons=new T.BufferGeometry()
    ribbons.setAttribute('position',new T.Float32BufferAttribute(low,3))
    ribbons.setIndex(low_)
    const dust=new T.Mesh(ribbons,veil)
    for(const [i,part] of [dust,sheet,lumps].entries())Object.assign(part,{frustumCulled:false,matrixAutoUpdate:false,renderOrder:30+i})
    sheet.name='Lumiverho';lumps.name='Lumikokkareet';dust.name='Lumipöly'
    flying.add(dust,sheet,lumps)
    over.scene.add(flying)
  }

  let now=0,head=NaN,last:Front|undefined,painted=-1e9
  const write=(row:number,f:Front,time:number)=>{
    const i=((row%ROWS)+ROWS)%ROWS
    way.set([f.x,f.z,f.tx,f.tz],i*4)
    way.set([time,f.speed,0,0],(ROWS+i)*4)
  }
  /** Marks the squares of the strip. */
  function paint(){
    const texels=held().image.data as unknown as Uint8Array,end=Math.floor(head)+AHEAD-30
    texels.fill(0)
    for(let row=Math.max(start.value+2,end-ROWS+AHEAD+20);row<end;row+=4){
      const i=((row%ROWS)+ROWS)%ROWS*4,[x,z,tx,tz]=way.subarray(i,i+4)
      for(let s=-4.2;s<=4.2;s+=.2){
        const a=Math.floor((x-tz*s)/SQUARE),b=Math.floor((z+tx*s)/SQUARE)
        texels[((b%SQUARES)+SQUARES)%SQUARES*SQUARES+((a%SQUARES)+SQUARES)%SQUARES]=255
      }
    }
    held().needsUpdate=true
    painted=head
  }
  function clear(){
    head=NaN;last=undefined;painted=-1e9
    mesh.visible=flying.visible=false
    if(map){(map.image.data as unknown as Uint8Array).fill(0);map.needsUpdate=true}
  }
  return {
    mesh,flying,
    /** The front that it follows, where that was last. */
    get front(){return last},
    /** Once a picture, after the wide field has moved. Without a front the cut stays as it is. */
    update(seconds:number,f:Front|undefined){
      if(!(seconds>=0&&seconds<.5))return clear()
      now+=seconds
      clock.value=now
      if(!f){pace.value=0;return}
      const gone=last?(f.x-last.x)*f.tx+(f.z-last.z)*f.tz:NaN
      if(!last||!(gone>-.5&&gone<AHEAD*CELL*.7)){
        // Its first rows lie before it. What it drove through until now stays with the wide field.
        clear();now=clock.value=0;head=0;last={...f};start.value=0
      }
      const past=Math.floor(head),next=head+Math.max(0,gone||0)/CELL,was=last??f
      pace.value=f.speed
      for(let row=past+1;row<=Math.floor(next);row++){
        const share=(row-head)/(next-head),mixed=(a:number,b:number)=>a+(b-a)*share
        write(row,{x:mixed(was.x,f.x),z:mixed(was.z,f.z),tx:f.tx,tz:f.tz,speed:mixed(was.speed,f.speed)},now-seconds*(1-share))
      }
      head=next
      front.value=head
      const first=Math.floor(head)+1
      for(let k=0;k<AHEAD+CLOSE;k++){const far=(first+k-head)*CELL;write(first+k,{...f,x:f.x+f.tx*far,z:f.z+f.tz*far},1e6)}
      poses.needsUpdate=true
      for(let row=past+1;row<first;row+=CUT){from.value=row;count.value=Math.min(CUT,first-row);display.compute(cut)}
      if(!past&&!next){from.value=first;display.compute(lay)}
      from.value=first+CLOSE
      display.compute(lay)
      last={...f}
      mesh.visible=true
      flying.visible=true
      if(Math.abs(head-painted)*CELL>.25)paint()
    },
    clear,
    dispose(){clear();lay.dispose();cut.dispose();picture.dispose();poses.dispose();geometry.dispose();material.dispose();flying.removeFromParent();mesh.removeFromParent();flying.traverse(o=>{if(o instanceof T.Mesh){(o.geometry as T.BufferGeometry).dispose();(o.material as T.Material).dispose()}})},
  }
}
export type Bow=ReturnType<typeof createBow>
