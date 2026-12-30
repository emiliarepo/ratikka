import * as T from 'three'
import {ShadowNode,type Node,type NodeBuilder,type NodeFrame} from 'three/webgpu'
import {Fn,If,abs,bool,cameraPosition,cameraProjectionMatrix,cos,dot,float,interleavedGradientNoise,ivec2,length,lightShadowMatrix,lightTargetDirection,max,min,mix,normalView,normalWorldGeometry,reference,screenCoordinate,screenSize,select,shadowPositionWorld,sin,smoothstep,sqrt,texture,uniform,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {createPeopleSun} from './people-sun.js'
import {createCabinSun,type Cabin} from './cabin-sun.js'
import {initialLevel,phoneSun,shadowGrain} from './levels.js'
import {complete,type Work} from '../core/works.js'
import {isNoShadowSubtree} from './gpu/still.js'

/** Shapes on this layer are never in the picture and only throw the sun's shadow. */
export const SHADE=1

/** The corners of a part whose places lie within the same cube of `grain` metres become one, and triangles without a surface go.
 * A rounded edge has many that no map can show. */
function plain(place:readonly number[],order:Uint32Array,grain:number){
  const cells=new Map<number,number>(),to=new Uint32Array(place.length/3),sums:number[]=[],counts:number[]=[]
  // Numbers for a cube, up to 300 m from the middle of a part, and below for a triangle. Texts take several times as long.
  const cube=(v:number)=>Math.round(v/grain)+4096
  for(let i=0;i<to.length;i++){
    const x=place[i*3],y=place[i*3+1],z=place[i*3+2],key=(cube(x)*8192+cube(y))*8192+cube(z)
    let cell=cells.get(key)
    if(cell===undefined){
      cells.set(key,cell=counts.length)
      sums.push(0,0,0)
      counts.push(0)
    }
    to[i]=cell
    counts[cell]++
    sums[cell*3]+=x
    sums[cell*3+1]+=y
    sums[cell*3+2]+=z
  }
  const kept:number[]=[],seen=new Set<number>(),n=counts.length
  for(let i=0;i<order.length;i+=3){
    const a=to[order[i]],b=to[order[i+1]],c=to[order[i+2]]
    if(a===b||b===c||c===a)continue
    // Both sides cast, so the way around does not matter.
    const low=Math.min(a,b,c),high=Math.max(a,b,c),key=(low*n+a+b+c-low-high)*n+high
    if(seen.has(key))continue
    seen.add(key)
    kept.push(a,b,c)
  }
  return {place:Float32Array.from(sums,(v,i)=>v/counts[Math.floor(i/3)]),order:n<65536?new Uint16Array(kept):new Uint32Array(kept)}
}

/** What was left of a part, for the next vehicle with the same one. */
const known=new Map<string,{place:Float32Array<ArrayBuffer>;order:Uint32Array|Uint16Array}>()
/** Says apart parts by the numbers that they draw. Undefined for one whose places are not in plain floats. */
function nameOf({index,drawRange:{start},attributes:{position:p}}:T.BufferGeometry,end:number){
  if(!(p instanceof T.BufferAttribute)||!(p.array instanceof Float32Array)||p.itemSize!==3)return
  const bits=new Uint32Array(p.array.buffer,p.array.byteOffset,p.array.length)
  let hash=0x811c9dc5,other=5381,low=Infinity,high=-1
  for(let i=start;i<end;i++){
    const v=index?index.array[i]:i
    hash=Math.imul(hash^v,0x01000193)
    if(v<low)low=v
    if(v>high)high=v
  }
  for(let i=low*3;i<high*3+3;i++){
    hash=Math.imul(hash^bits[i],0x01000193)
    other=Math.imul(other,33)+bits[i]|0
  }
  return [end-start,high-low,hash,other].join()
}

/** The casters of a vehicle as one. */
interface Joined {mesh:T.BatchedMesh;follow(rehearse?:boolean):void;dispose():void}

/** One draw for the many small casters of a vehicle. The parts keep their own
 * places, so doors still open. Skips whatever cannot share a depth material.
 * With a `grain` in metres, details smaller than that are left out. */
export const joinCasters=(group:T.Object3D,grain=0)=>complete(joinSteps(group,grain))
/** The same, part by part. Nothing of the vehicle changes before the end. */
export function* joinSteps(group:T.Object3D,grain=0):Work<Joined|undefined>{
  const parts:T.Mesh[]=[],wholes:T.Mesh[]=[]
  group.traverse(o=>{
    if(!(o instanceof T.Mesh)||!o.castShadow||o instanceof T.InstancedMesh||o instanceof T.SkinnedMesh||!(o.material instanceof T.Material))return
    const {side,transparent,alphaTest}=o.material
    if(side!==T.DoubleSide||transparent||alphaTest)return
    // The batch follows transforms, but copies vertex positions only once.
    const position=o.geometry.attributes.position
    if((position instanceof T.InterleavedBufferAttribute?position.data:position).usage!==T.StaticDrawUsage)return
    // Its parts cast for it, and can move.
    if(o.userData.joined)wholes.push(o)
    else parts.push(o)
  })
  if(parts.length<2)return
  // Parts of a body can share their buffers. Take only what each draws.
  const shapes:T.BufferGeometry[]=[]
  for(const {geometry} of parts){
    const {index,drawRange,attributes:{position:p}}=geometry
    const {start}=drawRange,end=Math.min(start+drawRange.count,index?.count??p.count)
    const name=grain?nameOf(geometry,end):undefined
    let shape=name===undefined?undefined:known.get(grain+' '+name)
    if(!shape){
      const order=new Uint32Array(end-start),own=new Map<number,number>(),place:number[]=[]
      for(let i=start;i<end;i++){
        const from=index?index.getX(i):i
        let to=own.get(from)
        if(to===undefined){
          own.set(from,to=own.size)
          place.push(p.getX(from),p.getY(from),p.getZ(from))
        }
        order[i-start]=to
      }
      shape={place:new Float32Array(place),order}
      const less=grain?plain(place,order,grain):undefined
      if(less?.order.length)shape=less
      if(name!==undefined)known.set(grain+' '+name,shape)
      yield
    }
    shapes.push(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(shape.place,3)).setIndex(new T.BufferAttribute(shape.order,1)))
  }
  const sum=(size:(g:T.BufferGeometry)=>number)=>shapes.reduce((n,g)=>n+size(g),0)
  const mesh=new T.BatchedMesh(parts.length,sum(g=>g.attributes.position.count),sum(g=>g.index!.count),new T.MeshBasicMaterial({side:T.DoubleSide}))
  mesh.name='Joined shadow casters'
  mesh.castShadow=true
  mesh.frustumCulled=mesh.perObjectFrustumCulled=mesh.sortObjects=false
  const ids=shapes.map(g=>mesh.addInstance(mesh.addGeometry(g)))
  shapes.length=0
  for(const part of [...parts,...wholes])part.castShadow=false
  const home=new T.Matrix4(),at=new T.Matrix4()
  const lastRoot=new Float64Array(16).fill(NaN),lastParts=new Float64Array(parts.length*16).fill(NaN),lastVisible=new Uint8Array(parts.length).fill(2)
  let version=0
  const within=(o:T.Object3D|null):boolean=>!o||o===group||o.visible&&within(o.parent)
  return {
    mesh,
    /** Near one part, so that single precision holds far out on the map. */
    follow(rehearse=false){
      let changed=false
      const root=parts[0].matrixWorld.elements
      for(let j=0;j<16;j++)if(root[j]!==lastRoot[j]){
        lastRoot.set(root)
        mesh.matrixWorld.copy(parts[0].matrixWorld)
        changed=true
        break
      }
      home.copy(mesh.matrixWorld).invert()
      // All parts share a pipeline and buffers. One visible part warms them.
      let drawn=false
      for(let i=0;i<parts.length;i++){
        at.multiplyMatrices(home,parts[i].matrixWorld)
        const e=at.elements,base=i*16
        let moved=false
        for(let j=0;j<16;j++)if(e[j]!==lastParts[base+j]){moved=true;break}
        if(moved){
          lastParts.set(e,base)
          mesh.setMatrixAt(ids[i],at)
          changed=true
        }
        const visible:boolean=(!rehearse||!drawn)&&within(parts[i])
        const vis=visible?1:0
        if(vis!==lastVisible[i]){
          lastVisible[i]=vis
          mesh.setVisibleAt(ids[i],visible)
          changed=true
        }
        drawn||=visible
      }
      if(changed)mesh.userData.casterVersion=++version
    },
    dispose(){
      mesh.dispose()
      mesh.material.dispose()
    },
  }
}

/** What Three's node leaves out of its types. */
interface Drawing extends NodeFrame {renderer:Display;scene:T.Scene;camera:T.Camera}
declare module 'three/webgpu' {
  interface ShadowNode {
    shadow:T.DirectionalLightShadow
    shadowMap:T.RenderTarget|null
    updateShadow(frame:NodeFrame):void
    renderShadow(frame:NodeFrame):void
    setupRenderTarget(shadow:T.DirectionalLightShadow,builder:NodeBuilder):{shadowMap:T.RenderTarget;depthTexture:T.DepthTexture}
    setupShadowCoord(builder:NodeBuilder,place:Node):Node
    getShadowFilterFn(type:number):unknown
  }
}

/** Rehearse one layer at a time with the sun shadow invisible. The first
 * visible map is drawn afresh, since the vehicles and eye have moved. */
class FirstSun {
  pictures=0
  ready=false
  layer:'still'|'moving'|'whole'='still'
  private offset=0
  private pass=''
  constructor(readonly note:(step:string)=>void){}
  batch(renderer:Display,paint:()=>void){
    const render=renderer.getRenderObjectFunction()!
    let seen=0
    const end=this.offset+phoneSun.batch
    renderer.setRenderObjectFunction((...args)=>{
      const i=seen++
      if(i>=this.offset&&i<end)render(...args)
    })
    try{paint()}finally{renderer.setRenderObjectFunction(render)}
    this.pass=`sun ${this.layer} ${Math.min(end,seen)}/${seen}`
    this.offset=end
    if(end>=seen){
      this.layer=this.layer==='still'?'moving':'whole'
      this.offset=0
    }
  }
  submitted(display:Display,complete:()=>void){
    const picture=++this.pictures
    if(picture<phoneSun.clear)return
    this.ready=false
    const pass=this.pass||(picture===phoneSun.clear?'before sun':'')
    this.pass=''
    if(pass)this.note(pass+' submitted')
    void display.drawn().then(()=>{
      if(pass)this.note(pass+' done')
      if(this.pictures!==picture)return
      if(this.layer==='whole')complete()
      else this.ready=true
    },()=>this.note('sun queue failed'))
  }
}

/** Half the width of the sun, as metres of soft edge for each metre to what throws the shadow, and the most metres. */
const DISC=.00465,WIDEST=.42
/** How far the edge of a shadow spreads around a place, in metres. A shadow is sharp at the foot of a post and soft where the
 * shadow of a roof ends, so look what stands nearest to the sun: at the place itself and at four around it. `off` is a turned
 * direction for each look, up to 1 long, `metre` a metre in the map, and `deep` a metre in its depths. They read the map that is
 * compared below, as a map of their own would take the last picture that some materials have room for. */
function spreadOf(map:T.DepthTexture,at:Node<'vec3'>,off:(i:number)=>Node<'vec2'>,metre:Node<'vec2'>,deep:Node<'float'>,size:Node<'vec2'>,reversed:boolean){
  const depth=(q:Node<'vec2'>)=>(texture(map).load(ivec2(q.mul(size).clamp(vec2(0),size.sub(1)))) as unknown as Node<'vec4'>).r
  let nearest=depth(at.xy)
  for(let i=0;i<4;i++){
    const d=depth(at.xy.add(off(i).mul(metre).mul(WIDEST)))
    nearest=reversed?max(nearest,d):min(nearest,d)
  }
  return (reversed?nearest.sub(at.z):at.z.sub(nearest)).div(deep).clamp(0,WIDEST/DISC).mul(DISC)
}

/** The most metres of ground along the view that one pixel looks at. */
const REACH=1.5
/** The piece of level ground behind a pixel, from its middle to its far end, in metres of the world. At 30 m a pixel is a few
 * centimetres wide, but half a metre long. One place of it is either sun or shade, so the sun between leaves came out torn. */
function underPixel(){
  const from=(shadowPositionWorld as Node<'vec3'>).sub(cameraPosition),far=length(from),up=normalWorldGeometry
  const along=from.sub(up.mul(dot(from,up))),high=abs(dot(from,up)).div(far).max(.02)
  const wide=far.mul(2).div((cameraProjectionMatrix as unknown as {element(i:number):Node<'vec4'>}).element(1).y.mul(screenSize.y))
  return along.div(length(along).max(.001)).mul(min(wide.div(high),REACH)).mul(smoothstep(.75,.95,up.y)).mul(.5)
}

interface Asked {depthTexture:T.DepthTexture;shadowCoord:Node<'vec3'>}

/** Pixels along each side of the map when there is no sun. The shaders go on reading it. */
const SPECK=4

/** The sun map in two layers. What stands still is drawn now and then into a
 * map of its own. Every frame that map is copied and everything that moves is
 * drawn on top, so a moving body never looks up the shadow of an earlier pose.
 * Both layers keep the sun camera of the last still drawing. `showAll` brings back
 * what only the picture leaves out. */
class LayeredShadow extends ShadowNode {
  first?:FirstSun
  dark=false
  report?:FirstSun
  private submitted(layer:string){
    const trace=this.report
    if(!trace)return
    trace.note('sun '+layer+' submitted')
    void this.display.drawn().then(()=>trace.note('sun '+layer+' done'),()=>trace.note('sun queue failed'))
  }
  due=true
  /** The map of what stands still lacks a shape whose shader is still being built. It is drawn again as those arrive. */
  holes=false
  private progress=0
  private readonly casters=new T.Scene()
  private still:T.RenderTarget|undefined
  private drawnIn:unknown
  readonly people:ReturnType<typeof createPeopleSun>|undefined
  private readonly inside:ReturnType<typeof createCabinSun>|undefined
  /** The car that the eye sits in, and all that casts in it as one. */
  cabin?:Cabin
  body?:T.Object3D
  constructor(private readonly display:Display,private readonly sun:T.DirectionalLight,
    /** Roots of all that moves, and the joined casters to draw for them. */
    private readonly actors:(rehearse:boolean)=>{roots:T.Object3D[];joined:T.Object3D[]},private readonly moving:ReadonlySet<T.Object3D>,private readonly showAll:()=>void){
    super(sun,sun.shadow)
    if(initialLevel.passes===3)this.inside=createCabinSun(display)
    if(initialLevel.deep)this.people=createPeopleSun(display)
    this.casters.matrixWorldAutoUpdate=false
  }
  private moves(object:T.Object3D){
    for(let o:T.Object3D|null=object;o;o=o.parent)if(this.moving.has(o))return true
    return false
  }
  /** Three moves the lookup along the normal of the pixel, which bends with a
   * pattern and turns around on the back of a sheet. Shadows then flicker on moving
   * walls. This is the normal of the surface itself. */
  override setupShadowCoord(builder:NodeBuilder){
    const off=normalWorldGeometry.mul(reference('normalBias','float',this.shadow))
    // Three writes this once for all materials. So it reads the place that each of them hands over, as a curtain asks outside its window.
    const at=shadowPositionWorld as Node<'vec3'>
    return super.setupShadowCoord(builder,lightShadowMatrix(this.sun).mul(vec4(at.add(off),1)))
  }
  /** Five looks around the place, turned from pixel to pixel, as Three does. Three compares them all at one depth. On a wall
   * that the sun only grazes, the depth changes a lot from one side of the ring to the other, so the wall shaded itself in a
   * woven pattern. Here each look is compared at the depth that the wall itself has there. */
  override getShadowFilterFn(){
    // One for all that stands still, as only that may have the narrow edge below. A finer map has no use for it.
    const stands=uniform(0,'float').onObjectUpdate(({object})=>this.shadow.mapSize.x<1536&&object&&!this.moves(object)?1:0)
    const map=lightShadowMatrix(this.sun) as unknown as Node<'mat4'>,column=(i:number)=>(map as unknown as {element(i:number):Node<'vec4'>}).element(i).xyz
    // Hand the last thirteen metres of the 152 m map to the distant sun.
    const fade=(within:Node<'float'>)=>smoothstep(0,.085,within)
    const look=(depthTexture:T.DepthTexture,at:Node<'vec3'>)=>{
      const n=map.mul(vec4(normalWorldGeometry,0)).xyz.toVar(),size=column(0).mul(column(0)).add(column(1).mul(column(1))).add(column(2).mul(column(2))).toVar()
      const deep=sqrt(size.z).toVar(),facing=n.z.div(deep).toVar(),steep=select(facing.lessThan(0),-1,1).mul(max(abs(facing),.12)).mul(deep)
      const slope=n.xy.div(size.xy).mul(size.z).div(steep).negate().toVar()
      // The map is read from the top, and the slope counts from below. A wide edge shows that on every wall.
      if(this.inside)slope.y.assign(slope.y.negate())
      const texel=vec2(1).div(reference('mapSize','vec2',this.shadow) as unknown as Node<'vec2'>).toVar()
      // The wide edge that calms the walls of a moving tram on the coarse map of a phone is as wide as a person. Level
      // ground has no such trouble, so there the edge is narrow enough for somebody to cast a shadow with a shape. The floor,
      // seats and roof of a tram are level too, but they move.
      const narrow=smoothstep(.75,.95,normalWorldGeometry.y).mul(stands).mul(.6).oneMinus()
      // A second comparison, several metres nearer the sun, distinguishes
      // the foot of a post from the shadow of a distant roof. Read the
      // same depth texture with the same comparison sampler.
      const probe=at.z.add(deep.mul(this.display.reversedDepthBuffer?5:-5))
      const close=texture(depthTexture,at.xy).compare(probe) as unknown as Node<'float'>
      const softness=mix(1.85,.78,close)
      const turn=(interleavedGradientNoise as unknown as (at:Node)=>Node<'float'>)(screenCoordinate.xy).mul(Math.PI*2).toVar()
      const metre=vec2(sqrt(size.x),sqrt(size.y)),fine=!!this.inside
      const around=(i:number,n:number)=>{
        const angle=turn.add(i*2.399963)
        return vec2(cos(angle),sin(angle)).mul(Math.sqrt((i+.5)/n))
      }
      const pixels=reference('mapSize','vec2',this.shadow) as unknown as Node<'vec2'>
      // Not below the width of a texel, or the steps of the map show.
      const spread=fine?spreadOf(depthTexture,at,i=>around(i,4),metre,deep,pixels,!!this.display.reversedDepthBuffer).toVar():undefined
      const ring=(spread?max(spread.mul(metre),texel.mul(.7)):
        texel.mul(reference('radius','float',this.shadow) as unknown as Node<'float'>).mul(narrow).mul(softness)).toVar()
      // The map is read from the top here too.
      const under=fine?underPixel().toVar():undefined,strip=under?map.mul(vec4(under,0)).xy.mul(vec2(1,-1)).toVar():undefined
      // Each look also weighs its four nearest texels.
      const z=at.z.add(dot(abs(slope),texel).mul(this.display.reversedDepthBuffer?.75:-.75)).toVar()
      const lit=(from:number,to:number,of:number)=>{
        let sum:Node<'float'>=float(0)
        for(let i=from;i<to;i++){
          const off=around(i,of).mul(ring).toVar()
          // Spread over the whole piece in another order than the ring, and by another start in each pixel.
          if(strip)off.addAssign(strip.mul(turn.div(Math.PI*2).add(i*.618034).fract().mul(2).sub(1)))
          sum=sum.add(texture(depthTexture,at.xy.add(off)).compare(z.add(dot(slope,off))) as unknown as Node<'float'>)
        }
        return sum
      }
      const share=spread?Fn(()=>{
        const some=lit(0,5,9).div(5).toVar()
        // Only a wide edge or a long piece of ground needs more looks.
        If(spread.greaterThan(.05).or(length(under!).greaterThan(.05)),()=>{some.assign(mix(lit(5,9,9).div(4),some,5/9))})
        return some
      })():lit(0,5,5).div(5)
      const edge=min(at,at.oneMinus()).toVar()
      return mix(1,share,fade(min(min(edge.x,edge.y),edge.z)))
    }
    if(initialLevel.compact)return ({depthTexture,shadowCoord}:Asked)=>look(depthTexture,shadowCoord)
    const on=reference('intensity','float',this.shadow) as unknown as Node<'float'>
    return ({depthTexture,shadowCoord}:Asked)=>Fn((builder:NodeBuilder)=>{
      const {lightingModel}=builder.context as {lightingModel?:{seesThrough?:boolean;glows?:boolean}},at=shadowCoord.toVar(),share=float(1).toVar(),rim=min(at,at.oneMinus()).toVar(),within=min(min(rim.x,rim.y),rim.z).toVar()
      // The normal that takes the light. A back, a blade, a wire and a crown have another one than their shape.
      const facing=dot(normalView,lightTargetDirection(this.sun)).toVar()
      // Nobody needs to ask without a sun, beyond the map, or where the sun adds nothing. Leaves and thin skin glow from behind.
      If(on.greaterThan(0).and(within.greaterThan(0)).and(bool(!!(lightingModel?.seesThrough||lightingModel?.glows)).or(facing.greaterThan(0))),()=>{share.assign(look(depthTexture,at))})
      return share
    })()
  }
  /** Three asks once for every lit material of a pass. */
  override updateBefore(frame:Drawing){
    const {shadowMap}=this.display
    // The map belongs to the light, so the first pass of a frame draws it for all.
    if(this.display.preparing||!shadowMap.autoUpdate&&!shadowMap.needsUpdate||frame.frameId===this.drawnIn||!this.shadowMap)return undefined
    if(this.dark||this.first&&!this.first.ready)return undefined
    this.drawnIn=frame.frameId
    this.updateShadow(frame)
    return undefined
  }
  /** Called with the depth material, the map and a clean renderer state set. */
  override renderShadow({renderer,scene}:Drawing){
    const {shadow,shadowMap:live}=this,{width,height}=shadow.mapSize
    const liveDepth=live?.depthTexture
    if(!live||!liveDepth)return
    this.showAll()
    const {roots,joined}=this.actors(!!this.first),{camera}=shadow
    let {still}=this,allocated=false
    if(!still||still.width!==width||live.width!==width){
      live.setSize(width,height)
      this.display.rebind()
      still?.dispose()
      this.still=still=live.clone()
      // Its numbers are read as they are.
      still.depthTexture!.compareFunction=null
      this.due=true
      allocated=true
    }
    const vsm=renderer.shadowMap.type===T.VSMShadowMap
    renderer.withKeep(o=>o.castShadow||vsm&&o.receiveShadow,()=>{
      const first=this.first
      if(first){
        const moving=first.layer==='moving'
        shadow.updateMatrices(this.sun)
        if(moving){
          this.casters.children=[...roots,...joined]
          this.casters.overrideMaterial=scene.overrideMaterial
        }else for(const root of roots)root.visible=false
        renderer.setRenderTarget(moving?live:still)
        this.display.casting=true
        try{first.batch(renderer,()=>renderer.render(moving?this.casters:scene,camera))}
        finally{
          this.casters.children=[]
          this.display.casting=false
          for(const root of roots)root.visible=true
        }
        this.due=true
        return
      }
      if(this.due||this.holes&&this.progress!==this.display.progress){
        const {missed}=this.display
        this.due=false
        shadow.updateMatrices(this.sun)
        for(const root of roots)root.visible=false
        try{
          renderer.setRenderTarget(still)
          this.display.casting=true
          renderer.render(scene,camera)
          this.submitted('full still')
        }finally{
          this.display.casting=false
          for(const root of roots)root.visible=true
        }
        this.holes=this.display.missed>missed
        this.progress=this.display.progress
        // The first pass over a new map also allocates it.
        if(allocated){
          renderer.setRenderTarget(live)
          renderer.render(this.casters,camera)
        }
      }else if(this.holes)this.display.missed++
      this.casters.children=[...roots,...joined]
      renderer.copyTextureToTexture(still.depthTexture!,liveDepth)
      renderer.autoClear=false
      this.casters.overrideMaterial=scene.overrideMaterial
      renderer.setRenderTarget(live)
      this.display.casting=true
      try{
        if(this.casters.children.length){
          renderer.render(this.casters,camera)
          this.submitted('full moving')
        }
        this.report=undefined
        this.inside?.draw(this.cabin,this.body,this.sun,this.casters,live)
        this.people?.draw(this.sun,scene,this.casters,live)
      }finally{this.casters.children=[];this.display.casting=false}
    },vsm?undefined:isNoShadowSubtree)
  }
  override setupRenderTarget(...args:Parameters<ShadowNode['setupRenderTarget']>){
    const made=super.setupRenderTarget(...args)
    if(this.dark)made.shadowMap.setSize(SPECK,SPECK)
    return made
  }
  /** Between two frames, as shapes that are drawn already in this one would go on reading the old map. */
  sleep(dark:boolean){
    this.dark=dark
    const {width,height}=this.shadow.mapSize
    this.shadowMap?.setSize(dark?SPECK:width,dark?SPECK:height)
    this.still?.dispose()
    this.still=undefined
    this.holes=false
    this.inside?.reset()
    this.people?.reset()
    this.display.rebind()
  }
  /** Give the memory of both maps back. The next frame with shadows makes them again, and only such
   * a frame may read them. */
  release(){
    this.inside?.reset()
    this.people?.reset()
    if(!this.still)return
    this.still.dispose()
    this.still=undefined
    this.shadowMap?.dispose()
    this.display.shadowMap.needsUpdate=true
  }
  /** Three drops the shadow whenever it builds a shader without one, as at night.
   * Shaders from before would then read a destroyed map in the morning, so the
   * map stays for as long as the page does. */
  override dispose(){}
}

export function createShadows(display:Display,sun:T.DirectionalLight,showAll=()=>{}){
  /** Roots of everything that can move and cast a shadow. */
  const moving=new Set<T.Object3D>()
  const joined=new Map<T.Object3D,Joined>()
  const shown=(o:T.Object3D|null):boolean=>!o||o.visible&&shown(o.parent)
  const node=new LayeredShadow(display,sun,rehearse=>{
    const meshes:T.Object3D[]=[]
    for(const [group,cast] of joined)if(shown(group)){
      cast.follow(rehearse)
      meshes.push(cast.mesh)
    }
    return {roots:[...moving].filter(shown),joined:meshes}
  },moving,showAll)
  Object.assign(sun.shadow,{shadowNode:node})
  return {
    moving,people:node.people,
    start(note:(step:string)=>void){node.report=undefined;node.first=new FirstSun(note)},
    get starting(){return !!node.first&&!node.dark},
    /** Without a sun nothing casts a shadow. The memory of both maps goes back until there is one again. */
    get dark(){return node.dark},
    set dark(dark){if(dark!==node.dark)node.sleep(dark)},
    submitted(){
      const {first}=node
      if(!first||node.dark)return
      first.submitted(display,()=>{
        if(node.first!==first)return
        node.first=undefined
        node.report=first
      })
    },
    /** Draw the casters of one vehicle together. Returns how to let go of it. */
    * join(group:T.Object3D):Work<()=>void>{
      const cast=yield* joinSteps(group,shadowGrain)
      if(cast)joined.set(group,cast)
      return ()=>{
        joined.delete(group)
        cast?.dispose()
      }
    },
    /** The car that the eye sits in. On Ultra its seats, poles and riders throw sharp shadows. */
    set cabin(cabin:Cabin|undefined){
      node.cabin=cabin
      node.body=cabin&&joined.get(cabin.car)?.mesh
    },
    /** Draw what stands still again in the next frame that has shadows. */
    refresh(){node.due=true},
    /** Whether something that stands still has no shadow yet. A paused game must keep drawing. */
    get holes(){return node.holes||!!node.report},
    /** Let go of the maps until the next frame that has shadows. */
    release(){node.release()},
  }
}
