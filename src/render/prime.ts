import {InstancedMesh,Line,Mesh,Points,Sphere,Texture,
  type BufferGeometry,type Camera,type Material,type Object3D,type RenderTarget,type Scene} from 'three'
import type {Display,Order} from './gpu/display.js'
import {sizeOf} from './cold.js'
import {canvasOf,paintAhead} from './drawn.js'
import {watchLeaving,type Leaving} from './gpu/leaving.js'
import type {Steps} from '../core/works.js'

type Drawn=Mesh|Line|Points
interface Sight {eye:{x:number;y:number;z:number};height:number;reach:number;streets:boolean}
interface Pass {view:Camera;target:RenderTarget|null;seen:number}

/** Shapes that differ in this need shaders of their own. */
const kind=(o:Drawn)=>[o.type,o instanceof InstancedMesh?o.instanceColor?2:1:0,o.receiveShadow,...Object.keys(o.geometry.attributes)].join()

const drawn=(o:Object3D):o is Drawn=>o instanceof Mesh||o instanceof Line||o instanceof Points

function bytes({attributes,index}:BufferGeometry){
  let sum=index?sizeOf(index):0
  for(const a of Object.values(attributes))if('array' in a)sum+=sizeOf(a)
  return sum
}

/**
 * Compiles, paints and uploads what a scene is about to draw, before it is on screen. It learns from each
 * frame how the scene is drawn, because the same material needs another shader for another target.
 */
export function createPrimer(display:Pick<Display,'ahead'|'holds'|'getRenderTarget'>&Partial<Pick<Display,'idlePictures'|'behind'|'sheets'|'sending'>>,scene:Scene,root:Object3D,stations:ReadonlySet<Object3D>=new Set()){
  const known=new WeakMap<BufferGeometry,Drawn['material']>()
  /** Whether this is on the graphics card. Its pictures leave when it is far behind. */
  const away=({material}:Drawn)=>!!display.idlePictures&&[material].flat().some(m=>display.idlePictures!.gone(m))
  const uploaded=(o:Drawn)=>known.get(o.geometry)===o.material&&!away(o)
  let passes:Pass[]=[],turn=0
  // Underground, the streets above are drawn for their uploads only. Leave out what is not ready:
  // streets without their shaders, and station rooms on other levels or far away.
  // A tram or train in a tunnel is itself a part of the streets, with its rails and lining. There only rooms wait.
  let unseen:Sight|undefined
  // A changed material counts its version up, and needs another look.
  const ready=new WeakMap<Drawn['material'],Map<string,number>>(),held:[Object3D,number][]=[]
  const streets=new Set<Drawn>(),rooms=new Set<Drawn>(),ball=new Sphere()
  const version=(o:Drawn)=>[o.material].flat().reduce((sum,m)=>sum+m.version,0)
  const compiled=(o:Drawn)=>ready.get(o.material)?.get(kind(o))===version(o)
  function late(o:Drawn,room:boolean){
    if(!room)return !!unseen?.streets&&(!compiled(o)||drawnHere(o)&&!uploaded(o)&&![...pictures(o)].every(display.holds,display))
    // People share a shape, and only its shader knows where they stand. Its bounds lie elsewhere.
    if(!unseen||o instanceof InstancedMesh||!o.frustumCulled||uploaded(o))return false
    if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere()
    if(!o.geometry.boundingSphere)return false
    const {center:{x,y,z},radius}=ball.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld),{eye,height,reach}=unseen
    if(Math.abs(y-eye.y)-radius>height||Math.hypot(x-eye.x,z-eye.z)-radius>reach)return true
    known.set(o.geometry,o.material)
    return false
  }
  function hold(o:Object3D,room:boolean){
    if(!o.visible)return
    if(drawn(o)&&late(o,room)){
      (room?rooms:streets).add(o)
      held.push([o,o.layers.mask])
      o.layers.mask=0
    }
    for(const child of o.children)hold(child,room||child===root||stations.has(child))
  }
  function show(){
    for(const [o,mask] of held)o.layers.mask=mask
    held.length=0
  }
  function attached(o:Object3D){
    for(let up:Object3D|null=o;up;up=up.parent)if(up===scene)return true
    return false
  }
  const before=scene.onBeforeRender,after=scene.onAfterRender
  scene.onAfterRender=(...args)=>{
    show()
    after.apply(scene,args)
  }
  scene.onBeforeRender=(...args)=>{
    const view=args[2]
    show()
    if(unseen)for(const o of scene.children)hold(o,o===root||stations.has(o))
    before.apply(scene,args)
    if(scene.overrideMaterial)return
    const target=display.getRenderTarget()
    // The city itself is drawn last, after its reflections.
    passes=[...passes.filter(p=>p.target!==target),{view,target,seen:turn}]
  }
  const paints=new WeakMap<Material,boolean>()
  /** Whether the page paints a picture for this shape. Tiles mostly bring theirs. */
  function drawnHere({material}:Drawn){
    return [material].flat().some(m=>{
      let is=paints.get(m)
      if(is===undefined)paints.set(m,is=Object.values(m).some(v=>v instanceof Texture&&!!canvasOf(v.source)))
      return is
    })
  }
  /** The pictures of a material. Those that only its nodes hold are uploaded with the shape. */
  function* pictures({material}:Drawn):Generator<Texture>{
    for(const m of [material].flat())for(const value of Object.values(m) as unknown[])
      if(value instanceof Texture&&!value.isRenderTargetTexture)yield value
  }
  /** Have these built and uploaded the way one pass draws them. */
  function* send(shapes:readonly Drawn[],{view,target}:Pass):Generator<'wait'|undefined,Order>{
    const order=display.ahead(scene,view,shapes,target)
    while(!order.done)yield 'wait'
    return order
  }
  /** Compile what these shapes need in every pass of late, and wait for it. Their pictures go up with them. */
  function* shade(shapes:readonly Drawn[]):Steps{
    const kinds=new Map<string,Drawn>()
    for(const o of shapes)if(!compiled(o))
      kinds.set([kind(o),...[o.material].flat().map(m=>m.uuid)].join(),o)
    if(!kinds.size)return
    const left=watchLeaving([...kinds.values()])
    try{yield* build(kinds,left)}finally{left.stop()}
  }
  function* build(kinds:ReadonlyMap<string,Drawn>,left:Leaving):Steps{
    yield
    // Water reflections are not drawn every frame.
    passes=passes.filter(p=>turn-p.seen<30)
    const rows=[...kinds.values()],versions=new Map(rows.map(o=>[o,version(o)]))
    const orders:Order[]=[]
    for(const pass of [...passes])orders.push(yield* send(rows.filter(o=>!left.dropped(o)),pass))
    for(const o of rows){
      if(left.dropped(o)||orders.some(order=>order.dropped(o)))continue
      let kinds=ready.get(o.material)
      if(!kinds)ready.set(o.material,kinds=new Map())
      kinds.set(kind(o),versions.get(o)!)
    }
  }
  function* prepare(shapes:readonly Drawn[]):Steps{
    const fresh=shapes.filter(o=>!uploaded(o))
    if(!fresh.length)return
    // Painting takes many frames, and a street can be left meanwhile.
    const left=watchLeaving(fresh)
    try{yield* paint(fresh,left)}finally{left.stop()}
  }
  function* paint(fresh:readonly Drawn[],left:Leaving):Steps{
    // Paint and upload a few shapes at a time, so few finished pictures are held.
    const seen=new Set<Texture>(),next:Drawn[]=[]
    let load=0
    for(const o of fresh){
      const view=passes.at(-1)?.view
      if(view)display.sheets?.meet(o,view)
      if(!left.dropped(o))for(const map of pictures(o))if(!seen.has(map)&&!display.holds(map)){
        seen.add(map)
        while(display.sending?.paint(map)&&!left.dropped(o))yield 'wait'
        if(left.dropped(o))break
        // The browser draws a canvas later than it is told to, and an upload would have to wait for it.
        let painting=false
        for(const step of paintAhead(map)){painting=true;yield step}
        if(painting)yield 'wait'
        // Reading a drawn picture would paint it again.
        const image:unknown=canvasOf(map.source)??map.image
        if(image&&typeof image==='object'&&'width' in image&&'height' in image)load+=4*Number(image.width)*Number(image.height)
      }
      next.push(o)
      load+=bytes(o.geometry)
      if(load<700_000&&o!==fresh.at(-1))continue
      load=0
      const here=()=>next.filter(o=>!left.dropped(o))
      yield* shade(here())
      const pass=passes.at(-1),last=here()
      if(pass&&last.length)yield* send(last,pass)
      next.length=0
      for(const o of last)if(!left.dropped(o))known.set(o.geometry,o.material)
    }
  }
  // Groups with something deep below the street. A phone has no memory for what its player rides over.
  const under=new Set<Object3D>()
  function* all(group:Object3D):Steps{
    const shapes:Drawn[]=[]
    group.traverse(o=>{
      if(!drawn(o))return
      if(display.behind?.under(o))under.add(group)
      else shapes.push(o)
    })
    yield* prepare(shapes)
  }
  /** The parts of these roots that lie inside a box, whether or not they are shown at the moment. With `back`, only
   * those whose pictures have left the graphics card. */
  function* inside(roots:readonly Object3D[],holds:(x:number,y:number,z:number,radius:number)=>boolean,back=false):Steps{
    const shapes:Drawn[]=[],open=[...roots]
    for(let n=1;open.length;n++){
      const o=open.pop()!
      for(const child of o.children)open.push(child)
      if(n%200===0)yield
      if(!drawn(o)||(back?!away(o):uploaded(o))||o instanceof InstancedMesh)continue
      if(!o.geometry.boundingSphere){o.geometry.computeBoundingSphere();yield}
      const ball=o.geometry.boundingSphere?.clone().applyMatrix4(o.matrixWorld)
      if(ball&&holds(ball.center.x,ball.center.y,ball.center.z,ball.radius))shapes.push(o)
    }
    yield* prepare(shapes.filter(attached))
  }
  return {prepare:all,inside,
    /** The groups of which `prepare` left out what is deep below the street. Those that were dropped since are empty. */
    get under():readonly Object3D[]{
      for(const group of under)if(!group.children.length||!attached(group))under.delete(group)
      return [...under]
    },
    turn(){turn++},
    /** What can be seen from below the ground, and whether the streets are out of sight. */
    hide(sight?:Sight){unseen=sight},
    /** Whether shapes that were left out wait for their turn. */
    get waiting(){return streets.size+rooms.size>0},
    *catchUp():Steps{
      // More streets arrive as the train moves. End this job after one batch
      // so the next platform can take its turn before the next batch.
      if(streets.size+rooms.size){
        const queue=rooms.size?rooms:streets,next=[...queue].slice(0,8)
        for(const o of next)queue.delete(o)
        const shapes=next.filter(attached)
        if(queue===streets)yield* shade(shapes.filter(o=>!drawnHere(o)))
        yield* prepare(queue===rooms?shapes:shapes.filter(drawnHere))
      }
    },
    dispose(){
      show()
      scene.onBeforeRender=before
      scene.onAfterRender=after
    }}
}
