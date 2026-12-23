import {InstancedMesh,Line,LineSegments,Mesh,Object3D,Points,Texture,Group,
  type Material,
  Sphere,type BufferGeometry,type Camera,type Plane,type Scene,type WebGLRenderer,type WebGLRenderTarget} from 'three'
import {canvasOf,paintAhead} from './drawn.js'
import type {Steps} from '../core/works.js'

type Drawn=Mesh|Line|Points
interface Sight {eye:{x:number;y:number;z:number};height:number;reach:number;streets:boolean}
interface Pass {view:Camera;target:WebGLRenderTarget|null;planes:Plane[];seen:number}
type Program=NonNullable<WebGLRenderer['info']['programs']>[number]

export function waiting(program:Program){
  return 'isReady' in program&&typeof program.isReady==='function'&&program.isReady()===false
}

/** Shapes that differ in this need shaders of their own. */
const kind=(o:Drawn)=>[o.type,o instanceof InstancedMesh?o.instanceColor?2:1:0,o.receiveShadow,...Object.keys(o.geometry.attributes)].join()

const drawn=(o:Object3D):o is Drawn=>o instanceof Mesh||o instanceof Line||o instanceof Points

/** A shape of no size. Drawing it makes the browser do everything the real one needs, and shows nothing. */
function speck(o:Drawn){
  const {geometry,material}=o
  let copy:Drawn
  if(o instanceof InstancedMesh){
    const many=new InstancedMesh(geometry,material,0)
    many.instanceMatrix=o.instanceMatrix
    many.instanceColor=o.instanceColor
    many.count=Math.min(1,o.count)
    copy=many
  }else copy=o instanceof Mesh?new Mesh(geometry,material):o instanceof Points?new Points(geometry,material):
    o instanceof LineSegments?new LineSegments(geometry,material):new Line(geometry,material)
  copy.receiveShadow=o.receiveShadow
  copy.renderOrder=o.renderOrder
  copy.frustumCulled=copy.matrixAutoUpdate=copy.matrixWorldAutoUpdate=false
  copy.matrixWorld.makeScale(0,0,0)
  return copy
}

function bytes({attributes,index}:BufferGeometry){
  let sum=index?.array.byteLength??0
  for(const a of Object.values(attributes))if('array' in a)sum+=a.array.byteLength
  return sum
}

/**
 * Compiles, paints and uploads what a scene is about to draw, before it is on screen. It learns from each
 * frame how the scene is drawn, because the same material needs another shader for another target.
 */
export function createPrimer(display:WebGLRenderer,scene:Scene,root:Object3D,stations:ReadonlySet<Object3D>=new Set()){
  const specks=new Group(),known=new WeakMap<BufferGeometry,Drawn['material']>()
  specks.name='Station preparation'
  specks.matrixAutoUpdate=false
  root.add(specks)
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
    if(!room)return !!unseen?.streets&&(!compiled(o)||drawnHere(o)&&known.get(o.geometry)!==o.material&&![...pictures(o)].every(uploaded))
    // People share a shape, and only its shader knows where they stand. Its bounds lie elsewhere.
    if(!unseen||o instanceof InstancedMesh||!o.frustumCulled||known.get(o.geometry)===o.material)return false
    if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere()
    if(!o.geometry.boundingSphere)return false
    const {center:{x,y,z},radius}=ball.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld),{eye,height,reach}=unseen
    if(Math.abs(y-eye.y)-radius>height||Math.hypot(x-eye.x,z-eye.z)-radius>reach)return true
    known.set(o.geometry,o.material)
    return false
  }
  function hold(o:Object3D,room:boolean){
    if(!o.visible||o===specks)return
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
  scene.onBeforeRender=(_display,_scene,view)=>{
    show()
    if(unseen)for(const o of scene.children)hold(o,o===root||stations.has(o))
    if(scene.overrideMaterial)return
    const target=display.getRenderTarget(),planes=display.clippingPlanes
    const pass=passes.find(p=>p.target===target&&p.planes===planes)
    if(pass){pass.view=view;pass.seen=turn}
    else passes.push({view,target,planes,seen:turn})
  }
  const uploaded=(map:Texture)=>{
    const {__version}:{__version?:number}=display.properties.get(map) as object
    return __version===map.version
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
  /** The pictures of a compiled shape, with those its shader adds. */
  function* pictures({material}:Drawn):Generator<Texture>{
    for(const m of [material].flat()){
      const own:{uniforms?:Record<string,{value:unknown}>}=display.properties.get(m) as object
      for(const value of [...Object.values(m) as unknown[],...Object.values(own.uniforms??{}).map(u=>u.value)])
        if(value instanceof Texture&&!value.isRenderTargetTexture)yield value
    }
  }
  const programs=()=>display.info.programs??[]
  function compile(shapes:readonly Drawn[],{view,target,planes}:Pass){
    const one=new Group(),was=display.getRenderTarget(),cuts=display.clippingPlanes
    // Offer these shapes and not what hangs below them, without taking them out of the scene.
    one.traverse=visit=>shapes.forEach(visit)
    one.traverseVisible=()=>{}
    try{
      if(target!==was)display.setRenderTarget(target)
      display.clippingPlanes=planes
      display.compile(one,view,scene)
    }finally{
      display.clippingPlanes=cuts
      if(target!==was)display.setRenderTarget(was)
    }
  }
  /** Compile what these shapes need in every pass of late, and wait for it. */
  function* shade(shapes:readonly Drawn[]):Steps{
    const kinds=new Map<string,Drawn>()
    for(const o of shapes)if(!compiled(o))
      kinds.set([kind(o),...[o.material].flat().map(m=>m.uuid)].join(),o)
    if(!kinds.size)return
    yield
    // Water reflections are not drawn every frame.
    passes=passes.filter(p=>turn-p.seen<30)
    const old=new Set(programs()),rows=[...kinds.values()],versions=new Map(rows.map(o=>[o,version(o)]))
    for(const pass of [...passes])for(let i=0;i<rows.length;i+=2){
      compile(rows.slice(i,i+2),pass)
      yield
      while(programs().filter(waiting).length>5)yield 'wait'
    }
    while(programs().some(waiting))yield 'wait'
    // The first use reads a shader's inputs back.
    for(const p of [...programs()])if(!old.has(p)){p.getUniforms();yield}
    for(const o of rows){
      let kinds=ready.get(o.material)
      if(!kinds)ready.set(o.material,kinds=new Map())
      kinds.set(kind(o),versions.get(o)!)
    }
  }
  function* prepare(shapes:readonly Drawn[]):Steps{
    const fresh=shapes.filter(o=>known.get(o.geometry)!==o.material)
    if(!fresh.length)return
    yield* shade(fresh)
    // Paint and upload each shape in turn, so few finished pictures are held at a time. One large upload a frame.
    const seen=new Set<Texture>()
    let load=0
    try{
      for(const o of fresh){
        for(const map of pictures(o))if(!seen.has(map)&&!uploaded(map)){
          seen.add(map)
          // The browser draws a canvas later than it is told to, and an upload would have to wait for it.
          let painting=false
          for(const step of paintAhead(map)){painting=true;yield step}
          if(painting)yield 'wait'
          // Reading a drawn picture would paint it again.
          const image:unknown=canvasOf(map.source)??map.image
          if(image&&typeof image==='object'&&'width' in image&&'height' in image)load+=4*Number(image.width)*Number(image.height)
        }
        known.set(o.geometry,o.material)
        specks.add(speck(o))
        load+=bytes(o.geometry)
        if(load<700_000)continue
        load=0
        yield 'wait'
        specks.clear()
      }
      yield 'wait'
    }finally{specks.clear()}
  }
  function* all(group:Object3D):Steps{
    const shapes:Drawn[]=[]
    group.traverse(o=>{if(drawn(o))shapes.push(o)})
    yield* prepare(shapes)
  }
  /** The parts of these roots that lie inside a box, whether or not they are shown at the moment. */
  function* inside(roots:readonly Object3D[],holds:(x:number,y:number,z:number,radius:number)=>boolean):Steps{
    const shapes:Drawn[]=[],open=[...roots]
    for(let n=1;open.length;n++){
      const o=open.pop()!
      for(const child of o.children)open.push(child)
      if(n%200===0)yield
      if(o===specks||!drawn(o)||known.get(o.geometry)===o.material||o instanceof InstancedMesh)continue
      if(!o.geometry.boundingSphere){o.geometry.computeBoundingSphere();yield}
      const ball=o.geometry.boundingSphere?.clone().applyMatrix4(o.matrixWorld)
      if(ball&&holds(ball.center.x,ball.center.y,ball.center.z,ball.radius))shapes.push(o)
    }
    yield* prepare(shapes)
  }
  return {prepare:all,inside,
    turn(){turn++},
    /** What can be seen from below the ground, and whether the streets are out of sight. */
    hide(sight?:Sight){unseen=sight},
    /** Whether shapes that were left out wait for their turn. */
    get waiting(){return streets.size+rooms.size>0},
    *catchUp():Steps{
      while(streets.size+rooms.size){
        const queue=rooms.size?rooms:streets,next=[...queue].slice(0,8)
        for(const o of next)queue.delete(o)
        const shapes=next.filter(attached)
        if(queue===streets)yield* shade(shapes)
        yield* prepare(queue===rooms?shapes:shapes.filter(drawnHere))
        yield
      }
    },
    dispose(){
      show()
      scene.onBeforeRender=before
      scene.onAfterRender=after
      specks.removeFromParent()
    }}
}
