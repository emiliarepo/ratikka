import * as T from 'three'
import {glance} from './cold.js'
import {MIRRORS} from './depth.js'
import {drawnSize,paintAhead} from './drawn.js'
import type {Steps} from '../core/works.js'
import type {Display,Order} from './gpu/display.js'

export type Drawn=T.Mesh|T.Points|T.Line|T.Sprite

export function drawable(o:T.Object3D):o is Drawn{
  return o instanceof T.Mesh||o instanceof T.Points||o instanceof T.Line||o instanceof T.Sprite
}

const kinds=new WeakMap<object,string>()
function kind(list:T.BufferAttribute|T.InterleavedBuffer){
  let name=kinds.get(list)
  if(!name)kinds.set(list,name=glance(()=>list.array.constructor.name)())
  return name
}

/** What a shape was made of when its key was put together, and the keys for each way an object can use it. */
interface Known{type:string;parts:(T.BufferAttribute|T.InterleavedBufferAttribute)[];lists:(T.BufferAttribute|T.InterleavedBuffer)[];morphs:number;text:string;morphed:string;keys:(string|undefined)[]}
const shapes=new WeakMap<T.BufferGeometry,Known>()
const listOf=(a:T.BufferAttribute|T.InterleavedBufferAttribute)=>a instanceof T.InterleavedBufferAttribute?a.data:a
function same({type,parts,lists,morphs}:Known,o:Drawn){
  const attributes:Record<string,T.BufferAttribute|T.InterleavedBufferAttribute>=o.geometry.attributes,morphAttributes:Readonly<Record<string,readonly unknown[]>>=o.geometry.morphAttributes
  let n=0,targets=0
  for(const name in attributes){
    const a=attributes[name]
    if(parts[n]!==a||lists[n]!==listOf(a))return false
    n++
  }
  for(const name in morphAttributes)targets+=1+morphAttributes[name].length
  return type===o.type&&n===parts.length&&targets===morphs
}
function describe(o:Drawn):Known{
  const named=Object.entries(o.geometry.attributes),parts=named.map(([,a])=>a),targets=Object.entries(o.geometry.morphAttributes)
  const formats=named.map(([name,a])=>{
    const list=listOf(a)
    return [name,a.itemSize,a.normalized?1:0,kind(list),list instanceof T.BufferAttribute?0:list.stride].join(':')
  })
  return {type:o.type,parts,lists:parts.map(listOf),morphs:targets.reduce((sum,[,list])=>sum+1+list.length,0),
    text:formats.join(),morphed:targets.map(([name,list])=>name+list.length).join(),keys:[]}
}

/** The same material needs another shader for another kind of shape. A shape that is
 * mirrored, that packs its numbers in another way or that can change its form, needs one of its own too.
 * Every shape in view is asked for in every walk through the scene, so the text is put together once and only checked afterwards. */
export function shapeKey(o:Drawn){
  const instanced=o instanceof T.InstancedMesh?o.instanceColor?2:1:0,mirrored=o instanceof T.Mesh&&o.matrixWorld.determinant()<0
  let known=shapes.get(o.geometry)
  if(!known||!same(known,o))shapes.set(o.geometry,known=describe(o))
  const use=instanced+(o.receiveShadow?3:0)+(mirrored?6:0)
  return known.keys[use]??=[o.type,instanced,o.receiveShadow,mirrored,known.text,'morphs',...known.morphed?[known.morphed]:[]].join()
}

const nodeIds=new WeakMap<object,number>()
let nextNodeId=1
const nodeId=(n:unknown)=>n&&typeof n==='object'?nodeIds.get(n)??(nodeIds.set(n,nextNodeId),nextNodeId++):0
/** Distinguishes materials that compile to different shaders while grouping per-tile instances
 * that share one shader (such as shopfront sign sheets and building facades). */
export function shaderKey(m:T.Material,shape:string){
  const n=m as T.Material&Partial<Record<'colorNode'|'emissiveNode'|'normalNode'|'roughnessNode'|'positionNode'|'opacityNode'|'maskNode',unknown>>
  const maps=Object.entries(m).flatMap(([name,value])=>value instanceof T.Texture?name:[])
  return [shape,m.type,m.constructor.name,m.transparent?1:0,m.alphaTest>0?1:0,m.vertexColors?1:0,m.side,
    m.customProgramCacheKey(),nodeId(n.colorNode),nodeId(n.emissiveNode),nodeId(n.normalNode),
    nodeId(n.roughnessNode),nodeId(n.positionNode),nodeId(n.opacityNode),nodeId(n.maskNode),...maps].join('|')
}

/** The same for the shader that draws only the shadow. It reads far less of a material, so most shapes share one. */
export function shadowKey(o:Drawn,material:T.Material){
  const m=material as T.Material&Partial<Record<'map'|'positionNode'|'castShadowPositionNode'|'colorNode'|'maskNode'|'maskShadowNode'|'depthNode',unknown>>
  const moved=m.castShadowPositionNode??m.positionNode,holes=m.transparent||m.alphaTest>0||m.alphaHash,mask=m.maskShadowNode??m.maskNode
  const {position}=o.geometry.attributes,list=position instanceof T.InterleavedBufferAttribute?position.data:position
  return ['shadow',m.shadowSide??m.side,m.transparent,nodeId(moved),nodeId(m.depthNode),nodeId(mask),holes&&!!m.map,holes?nodeId(m.colorNode):0,
    moved||mask||holes?shapeKey(o):[o.type,o instanceof T.InstancedMesh,position.itemSize,position.normalized,kind(list),list instanceof T.BufferAttribute?0:list.stride]].join()
}

/** The pictures of a material that are not on the graphics chip yet. */
export function missing(display:Pick<Display,'holds'>,material:T.Material){
  const maps:T.Texture[]=[]
  for(const value of Object.values(material) as unknown[]){
    if(!(value instanceof T.Texture)||value.isRenderTargetTexture||!value.version)continue
    if(!display.holds(value))maps.push(value)
  }
  return maps
}

/** An eye that moves this many metres, or turns by more than this angle, from one picture to the next has jumped. */
const JUMP=15,TURN=Math.PI/6
/** Seconds. After a longer picture a tram at 4x is far ahead and a finger has turned the view, and nobody has jumped. */
const SHORT=.05

/** Metres within which a computer also gets pictures ready ahead. */
const NEARBY=150

interface Wanted {
  o:Drawn;material:T.Material;key:string;target:T.RenderTarget|null
  near:number;seen:boolean;first:boolean;order?:Order;patience:number;follow?:boolean
  /** It belongs to what the player soon reaches. */
  soon?:boolean
  /** Its place among those that wait until the page may paint their pictures. */
  waited?:number
  /** The ride began without it. */
  spare?:boolean
  /** Names its shader. */
  shader?:string
  /** The last picture before which somebody asked whether it is ready. */
  asked?:number
}

/** What the player soon reaches goes first, then what is seen now, the ground, what waited to be painted, and what is near. */
const before=(a:Wanted,b:Wanted)=>Number(!!b.soon)-Number(!!a.soon)||Number(b.seen)-Number(a.seen)||Number(b.first)-Number(a.first)||(a.waited??Infinity)-(b.waited??Infinity)||a.near-b.near

/** Points of a phone's screen. What fills fewer in the first picture does not hold up the ride. */
const SPECK=40
/** Metres the eye may move until what was hidden from it may show. */
const STAYS=5
/** Points for what may stand anywhere, and as many as count. */
const SOME=400,PLENTY=1e6
/** Milliseconds after a touch in which an opening ride builds nothing new, as Safari shows no picture meanwhile. Somebody who
 * goes on turning would then see gaps for too long. */
const CALM=500,PATIENT=1500
/** Milliseconds between two shaders for what is far away, once the tram drives faster than this many metres a second. */
const SELDOM=2000,DRIVES=1
/** Milliseconds between two shaders for what is hidden or tiny, while the tram stands. None are built while it drives. */
const IDLY=1000
/** Metres around the eye within which what is hidden shows as soon as the tram sets off. */
const AROUND=30
/** Metres beyond which a driving tram's first picture may lack something for longer. Whether houses still hide it is not known. */
const AFAR=80

/** Pixels of a painted picture that never waits. */
const SIGN=2**13

/** Leaves a shape out of the picture while its shader compiles and its pictures
 * are uploaded, so that the first sight of a new material does not stop a phone.
 * The rest of the frame goes on, and the shape appears a moment later. In quiet
 * frames it also compiles for what is around the eye but not in view. `never`
 * names what must not be missing for even one frame. Those wait for their
 * shader as usual. What `waits` names does too, but is compiled ahead when it can be. It hears whether this is
 * `easy`, as nothing new has to be built for it or the picture has just cut to another place.
 * On a `phone` no frame builds a shader at all, because one can take a second there. What must not be a
 * hole, such as the ground, is drawn in the `standIn` until its own shader is ready. A `unit`, such as a tram, appears
 * once all of it can be drawn. A computer builds in the frame what is `urgent` to the display, and all of a picture that cuts
 * to another place. */
export function createHold(display:Pick<Display,'ahead'|'holds'|'preparing'|'initTexture'|'getRenderTarget'|'render'|'renderObject'|'idle'|'missed'|'patient'|'makeshift'>&Partial<Pick<Display,'casting'|'idlePictures'|'api'|'behind'|'sheets'|'sending'|'sendShape'>>,scene:T.Scene,camera:T.Camera,never:(o:T.Object3D)=>boolean,waits:(o:T.Object3D,easy:boolean)=>boolean=()=>false,now=()=>performance.now(),
  phone:{standIn(o:Drawn,material:T.Material):T.Material|undefined;first?(o:Drawn):boolean;wall?(o:Drawn):boolean;eyes?:{measure(through?:boolean):Promise<ReadonlyMap<T.Object3D,number>>;dispose():void};unit?(o:T.Object3D):T.Object3D|undefined}|undefined=undefined){
  if(display.idle)display.idle.eye=camera
  const known=new WeakMap<T.Material,Set<string>>(),compiled=new WeakMap<T.Material,Set<string>>()
  const last=new WeakMap<T.Object3D,T.Material>()
  const eye=new T.Vector3(),at=new T.Vector3()
  let on=false,cut=false,leapt=false,mirrors=false,after=0,target=display.getRenderTarget(),queue:Wanted[]=[],working:Wanted[]=[],place:{x:number;z:number}|undefined,walk:Iterator<undefined>|undefined
  const standIn=(o:Drawn,material:T.Material)=>phone?.standIn(o,material)
  const inPlace=(o:Drawn,material:T.Material)=>Object.assign(new T.Mesh(o.geometry,material),{receiveShadow:o.receiveShadow})
  /** Milliseconds after which a shape is drawn even though its shader has not reported back. */
  const longest=phone?20000:2500
  /** What the shaders so far were for. The street brings new materials all the time, and few of them need a new shader. */
  const shaders=new Set<string>()
  const add=(to:WeakMap<T.Material,Set<string>>,material:T.Material,key:string)=>{
    const keys=to.get(material)
    if(keys)keys.add(key)
    else to.set(material,new Set([key]))
    if(!phone||!on||opening)shaders.add(shaderKey(material,key))
    const waiting=late.get(material)
    if(waiting?.delete(key)&&!waiting.size)late.delete(material)
  }
  /** The ride has just begun, and what its first picture did without is still being built. */
  let opening=false,touch=-Infinity,touching=-Infinity,built=-Infinity
  /** What the first picture of a ride does without. */
  const late=new Map<T.Material,Set<string>>()
  /** How many points of the screen everything filled when it was last measured, how far away the nearest piece was, and where
   * the eye was. */
  const shown=new Map<T.Material,Map<string,{points:number;near:number}>>(),from={at:new T.Vector3(),way:new T.Vector3()}
  let measuring=false,measured=-Infinity
  /** Does the eye still look the same way as then? */
  let still=false,sifted=false
  const hidden=(material:T.Material,key:string)=>still&&!!late.get(material)?.has(key)&&shown.get(material)?.get(key)?.points===0
  const fills=({material,key}:Wanted)=>Math.min(PLENTY,shown.get(material)?.get(key)?.points??0)
  function noteShown(points:ReadonlyMap<T.Object3D,number>,view:T.Matrix4){
    shown.clear()
    eye.setFromMatrixPosition(view)
    for(const [o,n] of points)if(drawable(o)){
      const key=shapeKey(o),near=distance(o)
      for(const m of [o.material].flat()){
        const keys=shown.get(m)??new Map<string,{points:number;near:number}>(),other=keys.get(key)
        // What may be anywhere is mostly a crowd or the traffic.
        shown.set(m,keys.set(key,{points:(other?.points??0)+(n===Infinity?SOME:n),near:Math.min(near,other?.near??Infinity)}))
      }
    }
    from.at.setFromMatrixPosition(view)
    from.way.setFromMatrixColumn(view,2)
    still=true
  }
  /** The player has turned round or gone on, or something else has moved. Look again at what fills the picture, also behind
   * a tram that hides it for a moment, and build that first. */
  function lookAgain(view:T.Camera,turned:boolean,time:number){
    if(measuring||!phone?.eyes||time-touch<CALM||!turned&&time-measured<SELDOM)return
    measuring=true
    measured=time
    const then=view.matrixWorld.clone()
    void phone.eyes.measure(true).then(points=>{
      if(!opening)return
      noteShown(points,then)
      for(const item of queue){
        const found=shown.get(item.material)?.get(item.key)
        if(found)Object.assign(item,{seen:found.points>0,near:found.near})
      }
    },()=>{}).finally(()=>{measuring=false})
  }
  /** Its pictures have left the graphics card, so it is new again. */
  const gone=(material:T.Material)=>!!display.idlePictures?.gone(material)
  function attached(o:T.Object3D|null){
    while(o&&o!==scene)o=o.parent
    return !!o
  }
  function distance(o:Drawn){
    const {boundingSphere}=o instanceof T.InstancedMesh?o:o.geometry
    if(!boundingSphere)return o.getWorldPosition(at).distanceTo(eye)
    return at.copy(boundingSphere.center).applyMatrix4(o.matrixWorld).distanceTo(eye)-boundingSphere.radius
  }
  /** Does the player reach this within three seconds? */
  const close=(o:Drawn)=>distance(o)<30+3*(display.sending?.speed??0)
  const soon=(item:Wanted)=>!!display.sending&&(!!item.soon||close(item.o))
  const asked=(material:T.Material,key:string)=>[...working,...queue].find(item=>item.material===material&&item.key===key)
  const wanted=(o:Drawn,material:T.Material,key:string,seen:boolean):Wanted=>
    ({o,material,key,seen,target,near:distance(o),first:!!phone?.first?.(o),patience:0})
  function want(o:Drawn,material:T.Material,key:string,seen:boolean,soon=false,spare=false){
    const item=asked(material,key)
    if(item){
      // A shape that moved into view during warmup keeps the cover up.
      if(seen&&item.follow)display.missed++
      item.seen||=seen
      item.soon||=soon
    }
    else queue.push({...wanted(o,material,key,seen),soon,spare:spare||!!late.get(material)?.has(key)})
  }
  /** Would the page have to paint a large picture in this very frame? One of them can stop a computer for a third of a second. */
  const unpainted=(material:T.Material)=>missing(display,material).some(map=>(drawnSize(map)??0)>SIGN)
  /** The material to draw this with now. None if it has to wait. */
  function look(o:T.Object3D,material:T.Material){
    if(!drawable(o))return material
    const away=gone(material)
    if(last.get(o)===material&&!away)return material
    const key=shapeKey(o)
    if(away||!known.get(material)?.has(key)){
      if(late.get(material)?.has(key)||on&&after<=0&&!never(o)&&(mirrors&&!leapt&&unpainted(material)||!waits(o,cut||!away&&!phone&&shaders.has(shaderKey(material,key))&&!unpainted(material)))){
        want(o,material,key,!hidden(material,key))
        return standIn(o,material)
      }
      add(known,material,key)
    }
    last.set(o,material)
    return material
  }
  const whole=new WeakSet<T.Object3D>(),lacking=new Set<T.Object3D>()
  /** Can all of the thing be drawn that this shape belongs to? Asks for what is missing. */
  function complete(o:T.Object3D,material:T.Material){
    if(!phone?.unit||!(on&&after<=0||late.size)||last.get(o)===material||never(o))return true
    const unit=phone.unit(o)
    if(!unit||whole.has(unit))return true
    // One look in each picture.
    if(lacking.has(unit))return false
    unit.traverseVisible(part=>{
      if(!drawable(part)||!part.layers.test(camera.layers)||never(part))return
      const key=shapeKey(part)
      for(const m of [part.material].flat())if(m.visible&&(on?!known.get(m)?.has(key):late.get(m)?.has(key))){
        want(part,m,key,true,!hidden(m,key))
        lacking.add(unit)
      }
    })
    if(lacking.has(unit))return false
    whole.add(unit)
    return true
  }
  // Paint and upload in different frames. Small pictures can share one.
  let painting:{map:T.Texture;steps:Steps}|undefined
  function upload(o:Drawn,material:T.Material,end:number,hurry=true){
    display.sheets?.meet(o,camera)
    for(const map of missing(display,material)){
      if(painting?.map!==map){
        // A tram never waits.
        if(on&&!phone?.first?.(o)&&!phone?.unit?.(o)&&display.sending?.paint(map))return false
        painting={map,steps:paintAhead(map)}
      }
      while(!painting.steps.next().done)if(now()>end)return false
      if(now()>end||on&&!hurry&&display.sending?.picture(map))return false
      painting=undefined
      display.initTexture(map)
    }
    return true
  }
  /** One that is needed more waits for its turn to be painted, so those after it do not take the room that it waits for. */
  let turn=false,waiters=0
  /** Has this to wait until the page may paint its picture? That can take seconds, so the others go on meanwhile. */
  function waitsToBePainted(item:Wanted){
    const {o,material}=item
    if(!on||!display.sending||!phone||phone.first?.(o)||phone.unit?.(o))return false
    for(const map of missing(display,material)){
      const size=drawnSize(map)??0
      if(painting?.map!==map&&(turn&&size>SIGN||display.sending.paint(map))){
        // It keeps its place, or the stop beside the tram waits for every sign that comes nearer.
        item.waited??=++waiters
        return turn=true
      }
    }
    return false
  }
  function finish(item:Wanted,end:number){
    const {material,key}=item
    // Paint a part at a time first, or the order would paint it all at once.
    if(!item.order){
      if(phone||!upload(item.o,material,end))return false
      start([item])
    }
    if(!item.order?.done&&now()<item.patience)return false
    // Its street was left. Whoever needs this shader next asks again.
    if(item.order?.dropped(item.o))return true
    add(compiled,material,key)
    if(item.seen)add(known,material,key)
    return true
  }
  function start(items:readonly Wanted[]){
    if(!items.length)return
    const order=display.ahead(scene,camera,items.map(item=>item.o),items[0].target)
    for(const item of items)Object.assign(item,{order,patience:now()+longest})
  }
  /** What is under way of what is needed soon, or of the rest. */
  const lane=(hurry:boolean)=>working.filter(item=>soon(item)===hurry)
  /** Safari draws a picture onto its card only after the shaders ordered before. So a phone first sends the pictures of a few
   * shapes, then orders all their shaders, and sends nothing more until those are there. */
  function startTogether(end:number){
    // A sign under the street kept the houses behind it away for seven seconds.
    const later=working.filter(item=>!item.order&&waitsToBePainted(item))
    if(later.length){
      working=working.filter(item=>!later.includes(item))
      queue.push(...later)
    }
    // What is needed soon does not wait for the shaders of what is far away.
    const some=lane(working.some(item=>!item.order&&soon(item)))
    if(!some.length||some.some(item=>item.order))return
    const hurry=soon(some[0])
    if(!some.every(({o,material})=>upload(o,material,end,hurry))||!hurry&&some.some(({o})=>display.sending?.shape(o,o.geometry)))return
    for(const target of new Set(some.map(item=>item.target)))start(some.filter(item=>item.target===target))
  }
  /** Walk the shown parts of the scene, a few at a time. */
  function* around():Generator<undefined,void>{
    const stack:T.Object3D[]=[scene]
    for(let o=stack.pop();o;o=stack.pop()){
      if(!o.visible||never(o))continue
      if(drawable(o)&&o.layers.test(camera.layers)&&distance(o)<700&&!display.behind?.under(o)){
        const key=shapeKey(o)
        for(const m of [o.material].flat()){
          // A picture takes memory, so it waits until somebody looks. A computer has room for those that are about to be seen.
          if(m.visible&&!known.get(m)?.has(key)&&!compiled.get(m)?.has(key)&&!(!phone&&shaders.has(shaderKey(m,key))&&!missing(display,m).length)&&(!missing(display,m).length||!phone&&distance(o)<NEARBY))want(o,m,key,false)
        }
      }
      stack.push(...o.children)
      yield
    }
  }
  /** Does nobody have to wait for the shader of this? */
  const free=(item:Wanted)=>shaders.has(item.shader??=shaderKey(item.material,item.key))
  /** While a ride opens, what needs no new shader goes first. The rest goes one at a time, so that pictures come between. */
  const opens=(a:Wanted,b:Wanted)=>opening&&(Number(free(b))-Number(free(a))||(a.seen&&b.seen&&!a.soon===!b.soon&&a.first===b.first&&still?fills(b)-fills(a):0))||before(a,b)
  /** Has this to wait, so that pictures come between the shaders that a ride began without? */
  function rests(item:Wanted){
    if(!opening||!item.spare||free(item))return false
    const time=now(),drives=(display.sending?.speed??0)>DRIVES
    if(working.length>0||measuring||time-touch<CALM&&time-touching<PATIENT)return true
    // In a moving tram `seen` only means that it lies ahead, maybe behind houses. Its points are at most two seconds old. A ride
    // may never pass what is hidden, and each shader is a pause. But the crossing beside the stop shows once the tram sets off.
    if(!phone?.unit?.(item.o)&&fills(item)<SPECK&&item.near>AROUND&&!(drives&&soon(item)))return drives||time-built<IDLY
    return drives&&(!item.seen||distance(item.o)>AFAR)&&time-built<SELDOM
  }
  function looksStill(view:T.Camera){
    if(!shown.size)return false
    at.setFromMatrixPosition(view.matrixWorld)
    way.setFromMatrixColumn(view.matrixWorld,2)
    const turned=from.way.angleTo(way)>=TURN/3,stays=from.at.distanceTo(at)<STAYS&&!turned
    if(opening)lookAgain(view,turned,now())
    return stays
  }
  /** All that the ride began without is there. */
  function settled(){
    opening=still=false
    shown.clear()
    phone?.eyes?.dispose()
  }
  let picture=0
  /** Is it in the city, or does somebody wait for it who will bring it there? */
  const needed=(item:Wanted)=>item.asked===picture||attached(item.o)
  function step(view:T.Camera){
    const began=now(),end=began+5
    still=looksStill(view)
    eye.setFromMatrixPosition(view.matrixWorld)
    // What left while it waited gets no pictures, and would never give them back. An order that is under way goes on.
    working=working.filter(item=>(item.order||needed(item))&&(now()>end||!finish(item,end)))
    turn=false
    const later:Wanted[]=[]
    // Many at once would delay the frames behind them.
    while(now()<end){
      const able=opening?queue.filter(item=>!rests(item)):queue
      if(!able.length)break
      const item=able.reduce((a,b)=>opens(b,a)<0?b:a),hurry=soon(item),some=lane(hurry)
      if(opening&&item.spare&&!free(item))built=began
      if(some.length>=4||phone&&some.some(item=>item.order))break
      queue=queue.filter(other=>other!==item)
      // It may have gone while it waited. Its shader would never be released.
      if(!needed(item))continue
      if(waitsToBePainted(item)){later.push(item);continue}
      if(finish(item,end))continue
      // Those that are ordered together also travel together.
      if(on&&phone&&some.length&&!hurry&&display.sending?.shape(item.o,item.o.geometry,some.reduce((sum,{o})=>sum+display.sending!.bytes(o,o.geometry),0))){
        queue.push(item)
        break
      }
      working.push(item)
    }
    queue.push(...later)
    if(phone)startTogether(end)
    if(working.length||queue.length)return
    if(opening)settled()
    if(!walk&&(!place||Math.hypot(place.x-eye.x,place.z-eye.z)>40)){
      place={x:eye.x,z:eye.z}
      walk=around()
    }
    while(walk&&now()<began+.5&&!queue.length)if(walk.next().done)walk=undefined
  }
  /** Are the numbers of this shape on a phone's card, or can they go there now? A computer sends what it draws. */
  function sent(o:Drawn){
    const {idle,sending}=display,{geometry}=o,away=!!idle?.gone(geometry)
    if(!away&&!sending?.bytes(o,geometry))return true
    if(away&&idle!.full||sending?.shape(o,geometry))return false
    const from=now()
    display.sendShape?.(geometry)
    if(away)idle!.back(geometry,now()-from)
    return true
  }
  const draw=display.renderObject,render=display.render
  // A phone takes shapes off its graphics card that were out of view. When the player turns round, bring them back
  // a few at a time. Three draws the nearest first, so what waits for the next frame is far away.
  const looks=new WeakMap<T.Camera,{at:T.Vector3;way:T.Vector3;when:number}>(),way=new T.Vector3()
  /** Has this eye jumped since its last picture? */
  function strayed(view:T.Camera){
    const before=looks.get(view)
    at.setFromMatrixPosition(view.matrixWorld)
    way.setFromMatrixColumn(view.matrixWorld,2)
    if(!before)return true
    const seconds=(now()-before.when)/1000
    return before.at.distanceTo(at)>JUMP+2*(display.sending?.speed??0)*seconds||
      before.way.angleTo(way)>TURN*(display.sending?Math.max(1,seconds/SHORT):1)
  }
  /** The same, for a picture that is drawn now. Then all of it is new, and a gap would show more than a longer frame. */
  function jumped(view:T.Camera){
    const before=looks.get(view),far=strayed(view)
    if(!before){looks.set(view,{at:at.clone(),way:way.clone(),when:now()});return true}
    if(display.sending&&view===camera&&!far)display.sending.travelled(before.at.distanceTo(at))
    before.at.copy(at)
    before.way.copy(way)
    before.when=now()
    return far
  }
  /** A street that arrives is new all at once. Its shapes go to the graphics card in an even stream. What must not be a hole,
   * and trams, go in any case, and so does what the player soon reaches. */
  const travels=(o:T.Object3D,geometry:T.BufferGeometry)=>on&&after<=0&&!leapt&&!!display.sending?.shape(o,geometry,0,display.casting)
    &&!never(o)&&!waits(o,cut)&&!(drawable(o)&&(phone?.first?.(o)||phone?.unit?.(o)||close(o)))
  function comeBack(o:T.Object3D,geometry:T.BufferGeometry,show:()=>void){
    const idle=display.idle!
    if(idle.full&&on&&after<=0&&!cut&&!never(o)&&!waits(o,cut)){
      display.missed++
      return
    }
    const from=now()
    show()
    idle.back(geometry,now()-from)
  }
  display.renderObject=(object,root,from,geometry,material,group,lightsNode,clippingContext,passId)=>{
    // The sun's map draws the city in a material of its own.
    if(root===scene&&!display.preparing&&travels(object,geometry)){
      display.missed++
      return
    }
    if(root!==scene||root.overrideMaterial){
      draw.call(display,object,root,from,geometry,material,group,lightsNode,clippingContext,passId)
      return
    }
    if(from===camera&&display.behind?.hides(object))return
    if(display.preparing){
      draw.call(display,object,root,from,geometry,material,group,lightsNode,clippingContext,passId)
      return
    }
    if(!complete(object,material))return
    const drawnIn=look(object,material)
    if(!drawnIn)return
    if(drawnIn!==material){
      display.makeshift(!late.get(material)?.has(shapeKey(object as Drawn)))
      material=drawnIn
    }
    if(display.idle?.gone(geometry))comeBack(object,geometry,()=>draw.call(display,object,root,from,geometry,material,group,lightsNode,clippingContext,passId))
    else draw.call(display,object,root,from,geometry,material,group,lightsNode,clippingContext,passId)
  }
  display.render=function(root,view){
    const own=root===scene&&!scene.overrideMaterial
    if(own){
      lacking.clear()
      target=display.getRenderTarget()
      cut=jumped(view)
      mirrors=MIRRORS.has(view)
      // The sun's camera moves in steps, and the mirror of the water comes and goes. They need all at once only where the
      // player jumped.
      leapt=display.casting||MIRRORS.has(view)?strayed(camera):cut
    }
    // Nobody waits for what only a mirror lacks. Its pass has shaders of its own, also for the ground, and building some of
    // them within the picture stopped the game for seconds.
    const asked=display.patient
    if(own)display.patient=on&&after<=0&&(asked==='all'?asked:!!phone||!cut)
    try{render.call(display,root,view)}
    finally{if(own)display.patient=asked}
    if(!own||!on)return
    if(after>0)after--
    else{
      step(view)
      if(view===camera)picture++
    }
  }
  /** Get ready what stands this near to the eye, also behind it, and what `all` names at any distance, most needed
   * first. The loading cover must be up. What takes longer than `patience` comes later.
   * In `shaders` mode, materials with un-uploaded pictures only gather one representative per shader
   * instead of uploading every off-screen tile's textures. So does `follow`. Use `follow` after a full first frame, so the
   * last off-camera batch can finish alongside the first shadows. */
  async function gather(metres:number,all:(o:T.Object3D)=>boolean=()=>false,patience=4000,mode:'all'|'shaders'|'follow'='all'){
    const shadersOnly=mode==='shaders'
    // Around a phone stand station halls whose signs nobody sees from the street. One of each kind has the shader built.
    const oneOfEach=shadersOnly||mode==='follow'
    const end=now()+patience,items:Wanted[]=[],plain=new Map<string,Drawn>(),stack:T.Object3D[]=[scene]
    const sampled=oneOfEach?new Map<string,Wanted>():undefined
    eye.setFromMatrixPosition(camera.matrixWorld)
    for(let o=stack.pop();o;o=stack.pop()){
      if(!o.visible)continue
      stack.push(...o.children)
      // People share one shape that is never culled, because only its shader knows where they are.
      if(!drawable(o)||!o.layers.test(camera.layers)||!all(o)&&o.frustumCulled&&distance(o)>metres||display.behind?.under(o))continue
      const key=shapeKey(o)
      for(const m of [o.material].flat()){
        const other=standIn(o,m)
        if(other&&!known.get(other)?.has(key)&&!plain.has(key))plain.set(key,inPlace(o,other))
        if(!m.visible||known.get(m)?.has(key)&&!gone(m))continue
        if(sampled&&missing(display,m).length){
          if(display.behind?.hides(o))continue
          const sk=shaderKey(m,key),cand=wanted(o,m,key,all(o)),prev=sampled.get(sk)
          if(!prev||before(cand,prev)<0)sampled.set(sk,cand)
          continue
        }
        if(!items.some(item=>item.material===m&&item.key===key))items.push(wanted(o,m,key,all(o)))
      }
    }
    if(sampled)items.push(...sampled.values())
    // `seen` stands for what `all` names here.
    if(sifted&&mode==='follow'){
      // The ride begins without what would need another shader and leaves no hole.
      sifted=false
      for(const item of items.splice(0))if(item.seen||never(item.o)||phone?.wall?.(item.o)||free(item))items.push(item)
        else want(item.o,item.material,item.key,false,false,true)
    }
    items.sort(before)
    const alone=new Set(plain.values())
    items.unshift(...[...plain].map(([key,o])=>wanted(o,o.material as T.Material,key,true)))
    // Three limits compileAsync to 16 pipelines. On line 12 even 64 nearby shapes
    // needed only nine at once. Keep the smaller batches for a camera cut.
    const nearby=phone&&display.api==='WebGPU'&&metres>0&&!shadersOnly
    const batch=nearby?64:4
    while(items.length&&now()<end){
      // A tile can leave while the ones before it are made ready. The stand-ins are in no scene.
      const some=items.splice(0,batch).filter(({o,material})=>(alone.has(o)||attached(o))&&upload(o,material,Infinity))
      if(!some.length)continue
      // The first full frame already drew everything in view. Let its last
      // off-camera order finish while the shadows start. Keep a single order
      // in flight, as during the ride, and remember every completed material.
      if(nearby&&mode==='follow'&&!items.length){
        for(const item of some){item.seen=true;item.follow=true}
        start(some)
        working.push(...some)
        return
      }
      const order=display.ahead(scene,camera,some.map(item=>item.o),target)
      // Start the next batch as soon as this one finishes, even for shapes already on the card.
      let timer:ReturnType<typeof setTimeout>|undefined
      const late=new Promise<void>(resolve=>{timer=setTimeout(resolve,Math.max(0,end-now()))})
      try{await Promise.race([order.ready,late])}finally{clearTimeout(timer)}
      if(!order.done)break
      for(const {o,material,key} of some)if(!order.dropped(o))add(known,material,key)
    }
  }
  return {
    gather,
    /** One stand-in of each kind that these would need. */
    standIns(list:readonly Drawn[]){
      const kinds=new Map<string,T.Mesh>()
      for(const o of list)for(const material of [o.material].flat()){
        const other=standIn(o,material),key=other&&shapeKey(o)
        if(other&&key&&!kinds.has(key))kinds.set(key,inPlace(o,other))
      }
      return [...kinds.values()]
    },
    /** Prepare a stand-in outside the scene, using the target of the street pass. */
    preview:(shape:T.Mesh)=>display.ahead(scene,camera,[shape],target),
    /** Whether something in view is still left out. A paused game must keep drawing. */
    get busy(){return on&&(after>0||[...working,...queue].some(item=>item.seen))},
    /** Start holding once a few whole pictures have been drawn. */
    begin(pictures=3){on=true;after=pictures;opening=!!phone&&queue.length>0;if(!opening)settled()},
    /** Which shapes the first picture of a ride has to wait for, from the `points` each of them fills. What is hidden or tiny
     * comes later, unless it shares its shader with others or would leave a hole. */
    sift(points:ReadonlyMap<T.Object3D,number>){
      late.clear()
      const units=new Map<T.Object3D,number>(),needed=new Set<string>(),rest:Drawn[]=[]
      for(const [o,n] of points){
        const unit=phone?.unit?.(o)
        if(unit)units.set(unit,(units.get(unit)??0)+n)
      }
      for(const [o,own] of points){
        if(!drawable(o))continue
        const unit=phone?.unit?.(o),n=unit?units.get(unit)!:own
        if(!phone||n>=SPECK||never(o)||phone.wall?.(o))for(const m of [o.material].flat())needed.add(shaderKey(m,shapeKey(o)))
        else rest.push(o)
      }
      for(const o of rest){
        const key=shapeKey(o)
        for(const m of [o.material].flat())if(!needed.has(shaderKey(m,key))){
          late.set(m,(late.get(m)??new Set<string>()).add(key))
        }
      }
      sifted=late.size>0
      noteShown(points,camera.matrixWorld)
      return (o:T.Object3D)=>!drawable(o)||[o.material].flat().some(m=>!late.get(m)?.has(shapeKey(o)))
    },
    /** The player taps or turns the view. */
    touched(){
      if(!opening)return
      if(now()-touch>CALM)touching=now()
      touch=now()
    },
    /** Draw everything at once again, as behind a loading cover. */
    end(){on=false;late.clear();settled()},
    /** Whether this has been in the picture as it is now, and so will not be left out. */
    drawn:(o:T.Mesh)=>last.get(o)===o.material,
    /** Whether none of these would be left out of this picture. Gets ready what is missing. For what is drawn together with
     * others of its kind, such as a car. Its body, its glass and its wheels would else each come when they can. */
    able(parts:readonly Drawn[]){
      if(!on||after>0)return true
      let all=true
      for(const o of parts){
        let drawn=true
        for(const material of [o.material].flat()){
          const away=gone(material)
          if(last.get(o)===material&&!away)continue
          const key=shapeKey(o)
          if(!away&&(known.get(material)?.has(key)||!phone&&shaders.has(shaderKey(material,key))))continue
          want(o,material,key,true,true)
          drawn=false
        }
        // An order for the shader takes the shape along.
        if(!drawn||!sent(o))all=false
      }
      return all
    },
    /** Whether all of these can be drawn without a wait. Asks for the others. They need not be in the scene yet, as long as
     * somebody asks before every picture. */
    ready(objects:readonly T.Object3D[]){
      if(!on||after>0)return true
      const items:Wanted[]=[],earlier:Wanted[]=[]
      // A street changes its form as a whole, so one near part takes the others with it.
      let ready=true,near=false
      for(const root of objects)root.traverse(o=>{
        if(!drawable(o))return
        const key=shapeKey(o)
        near||=!!display.sending&&close(o)
        for(const material of [o.material].flat()){
          if(known.get(material)?.has(key)||items.some(item=>item.material===material&&item.key===key))continue
          const item=asked(material,key)
          if(item){item.seen=true;item.asked=picture;earlier.push(item);ready=false}
          else items.push({...wanted(o,material,key,true),asked:picture})
        }
      })
      if(near)for(const item of [...items,...earlier])item.soon=true
      if(!items.length)return ready
      // Small pictures come along. Painted ones take their turn. On a phone so does all that would not travel together.
      let bytes=0
      const some=items.filter(({o,material})=>{
        if(missing(display,material).length||!near&&display.sending?.shape(o,o.geometry,bytes))return false
        bytes+=display.sending?.bytes(o,o.geometry)??0
        return true
      })
      start(some)
      if(display.sending&&!near){
        working.push(...some)
        queue.push(...items.filter(item=>!some.includes(item)))
      }else working.push(...items)
      return false
    },
  }
}
export type Hold=ReturnType<typeof createHold>
