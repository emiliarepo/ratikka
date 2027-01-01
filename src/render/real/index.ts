import {DepthTexture,FloatType,HalfFloatType,Matrix4,NearestFilter,RenderTarget,Vector2,Vector3,type PerspectiveCamera,type Scene,type Texture} from 'three'
import {sliced} from '../../core/works.js'
import type {Display} from '../gpu/display.js'
import {COLOUR,GLOW,SHAPE} from '../gpu/marks.js'
import {scenePicture} from '../gpu/passes.js'
import type {Grown,Lump} from '../optics/lumps.js'
import {eyeInRoom,farBelow,roomRows} from '../optics/rooms.js'
import {exposure as opens} from '../optics/photographer.js'
import type {Sky} from '../weather.js'
import {bodiesOf,joinTrees,lumpsAround,type Patch} from './near.js'
import {opened} from './meter.js'
import {SETTLE,TRACE} from './wgsl.js'

/** The most points of a picture. A larger screen gets them spread out. */
const POINTS=3.8e6
/** Samples of a finished picture, and how often a ray may meet something before its light is given up. White rooms need many: after five, a tunnel of
 * white tiles had lost a quarter of its light. In a street chance ends most rays far sooner. */
export const ENOUGH=768
const BOUNCES=12
/** Milliseconds of work for the card between two frames, and workers that sort the shapes. */
const BUSY=40,HANDS=3
/** Rows of points in one parcel for the card. Between two parcels it can turn to others. A system takes a card that is busy with one thing for two seconds
 * for a broken one and starts it anew, and the game is gone then. A row of glass costs a hundred times one of sky, so no measured time tells how many are safe. */
const PARCEL=32
/** Milliseconds after which the first light may start with the shapes that are there, and how many it needs at least. */
const EARLY=900,SOME=24
/** Numbers in `Now`. */
const NUMBERS=80
/** How far the shade is lifted: 0 leaves it as dark as it is, and at 1 there would be none. In a room there is no sun to make up for. Lit signs get next to no
 * light themselves and pulled the mean down there, so all that lamps lit came out a third too dark. */
const LIFT=.2
/** Bytes of what the light meter reads. */
const METER=32*32*16
/** Rounds in which grain is evened out, each twice as wide as the one before. */
const ROUNDS=5

/** What the card may do with a buffer or a picture. The numbers are those of the WebGPU standard. */
const BUFFER={MAP_READ:1,COPY_SRC:4,COPY_DST:8,UNIFORM:64,STORAGE:128},SHEET={COPY_SRC:1,COPY_DST:2,TEXTURE_BINDING:4,STORAGE_BINDING:8,RENDER_ATTACHMENT:16}

interface Backend {device:GPUDevice;get(of:object):{texture:GPUTexture;msaaTexture?:GPUTexture}}
interface Place {display:Display;scene:Scene;camera:PerspectiveCamera;sky:Sky;tiles():Iterable<Patch>;develop(picture:Texture):void;
  /** The colours of the ground, for the shapes that have none. Four bytes for each square, and those of walls beside them. */
  ground?():{paint:Uint8Array;across:number;step:number;x:number;z:number}|undefined;
  /** How high the street lies over an eye below it. */
  street?():number;
  /** Draws with only what this eye sees. */
  seen(draw:()=>void):void}
/** The parcels of the next `rows` rows from `row` on, in a picture so high. */
export function* parcels(row:number,rows:number,high:number):Generator<readonly [from:number,many:number]>{
  for(const end=Math.min(high,row+rows);row<end;row+=PARCEL)yield [row,Math.min(PARCEL,end-row)]
}
type Step='begin'|'even'|'finish'|'meter'
type Phase='waits'|'gathers'|'traces'|'gone'

/** Follows the light of the street on the graphics card, sample by sample, while everything stands still. What the eye sees first is what the game
 * draws, looked at again and again through a slightly shifted lens. Every ray after that goes through the triangles of the city. */
export class RealLight {
  phase:Phase='waits'
  /** How many samples each point has. */
  samples=0
  /** What was gathered, for checks. */
  known={triangles:0,lumps:0,people:0,ready:0,gain:1,falls:0}
  /** What the light meter last read, four numbers for each point. */
  read=new Float32Array(0)
  private readonly device:GPUDevice
  private readonly held:{destroy():void}[]=[]
  private readonly targets:RenderTarget[]=[]
  private readonly workers:Worker[]=[]
  private readonly numbers=new Float32Array(NUMBERS)
  private readonly turned=new Matrix4()
  private readonly size=new Vector2()
  private row=0
  private rows=64
  private pending=0
  private fresh=false
  private work?:{points:GPUBuffer;told:GPUBuffer;now:GPUBuffer;trace:GPUComputePipeline;settle:Record<Step,GPUComputePipeline>;buffers:GPUBuffer[];own?:GPUBindGroup;surfaces?:GPUBindGroup;rounds:{begin:GPUBindGroup;even:GPUBindGroup[];finish:GPUBindGroup;meter:GPUBindGroup};out:GPUTexture;shown:RenderTarget;sharp:GPUSampler}
  private surfaces:RenderTarget[]=[]

  constructor(private readonly place:Place){this.device=this.backend.device}
  private get backend(){return (this.place.display as unknown as {backend:Backend}).backend}
  private keep<T extends {destroy():void}>(one:T){this.held.push(one);return one}
  private store(size:number,label:string,data?:Float32Array){
    const buffer=this.keep(this.device.createBuffer({label,size:Math.max(16,size),usage:BUFFER.STORAGE|BUFFER.COPY_DST}))
    if(data)this.device.queue.writeBuffer(buffer,0,data.buffer as ArrayBuffer,data.byteOffset,data.byteLength)
    return buffer
  }

  /** Gathers what stands around the eye. The first samples follow by themselves. */
  async start(){
    if(this.phase!=='waits')return
    this.phase='gathers'
    const began=performance.now(),{display,scene,camera,tiles}=this.place,gone=()=>this.phase==='gone'
    const pause=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
    const street=farBelow()&&this.place.street?.()||Infinity,lid=this.lid=street>camera.position.y?street-1:Infinity
    const bodies=bodiesOf(scene,camera.position,lid),lumps=await sliced(lumpsAround(scene,tiles(),camera.position.clone(),lid),pause,12)
    lumps.unshift(...bodies)
    if(gone())return
    let near:readonly Grown[]|undefined
    const whole=this.grow(lumps,began+EARLY,some=>{near=some}),[trace,settle]=await Promise.all([this.pipeline(TRACE,['main']),this.pipeline(SETTLE,['begin','even','finish','meter'])])
    if(gone())return
    const all=await Promise.race([whole,(async()=>{while(!near&&!gone())await pause()})()])
    if(gone())return
    const tree=joinTrees(all??near!)
    this.known={triangles:tree.count,lumps:tree.lumps,people:bodies.length,ready:performance.now()-began,gain:1,falls:0}
    display.getDrawingBufferSize(this.size)
    const by=Math.min(1,Math.sqrt(POINTS/(this.size.x*this.size.y)))
    this.size.multiplyScalar(by).round()
    this.build(trace.main,settle)
    this.plant(tree)
    this.phase='traces'
    if(all)return
    const rest=await whole
    if(gone())return
    const full=joinTrees(rest)
    Object.assign(this.known,{triangles:full.count,lumps:full.lumps})
    this.plant(full)
  }
  private async pipeline<K extends string>(code:string,names:readonly K[]){
    const module=this.device.createShaderModule({code,label:'Real light'})
    const made=await Promise.all(names.map(async name=>[name,await this.device.createComputePipelineAsync({label:'Real light, '+name,layout:'auto',compute:{module,entryPoint:name}})] as const))
    return Object.fromEntries(made) as Record<K,GPUComputePipeline>
  }
  /** Sorts all shapes, the nearest first. What is there at the time `by` goes to `early`, if that is not all. */
  private grow(lumps:readonly Lump[],by:number,early:(some:readonly Grown[])=>void):Promise<Grown[]>{
    const out=new Map<string,Grown>(),order=lumps.map(({name})=>name),sorted=()=>order.flatMap(name=>out.get(name)??[])
    let next=0,done=0,told=false
    return new Promise((resolve,reject)=>{
      const finish=()=>{for(const w of this.workers.splice(0))w.terminate();resolve(sorted())}
      if(!lumps.length)return finish()
      for(let i=0;i<Math.min(HANDS,lumps.length);i++){
        const own=new Worker(new URL('../optics/shapes-worker.js',import.meta.url),{type:'module',name:'RC real light'})
        this.workers.push(own)
        const give=()=>{if(next<lumps.length)own.postMessage(lumps[next++])}
        own.onmessage=({data}:MessageEvent<Grown>)=>{
          out.set(data.name,data)
          if(++done===lumps.length)finish()
          else{
            give()
            if(!told&&performance.now()>by&&done>=Math.min(SOME,lumps.length)){
              told=true
              early(sorted())
            }
          }
        }
        own.onerror=event=>{event.preventDefault();reject(Error('No worker for the light'))}
        give()
      }
    })
  }

  private ground:GPUBuffer[]=[]
  /** Puts the shapes of the city in place, and begins again with them. The last picture stays until the new one is as good. */
  private plant({rows,shapes}:ReturnType<typeof joinTrees>){
    const {work,device}=this
    if(!work)return
    for(const old of this.ground){
      this.held.splice(this.held.indexOf(old),1)
      old.destroy()
    }
    this.ground=[this.store(rows.byteLength,'Real light, branches',rows),this.store(shapes.byteLength,'Real light, shapes',shapes)]
    const [now,...others]=work.buffers
    work.own=device.createBindGroup({layout:work.trace.getBindGroupLayout(0),entries:[now,...this.ground,...others].map((buffer,binding)=>({binding,resource:{buffer}}))})
    this.better=this.fresh?Math.min(8,this.samples):0
    this.samples=this.row=0
  }
  /** Samples that a new picture needs before it takes the place of the last one. */
  private better=0

  private build(trace:GPUComputePipeline,settle:Record<Step,GPUComputePipeline>){
    const {device,size:{x:w,y:h}}=this,{display}=this.place,points=w*h
    const now=this.keep(device.createBuffer({label:'Real light, now',size:NUMBERS*4,usage:BUFFER.UNIFORM|BUFFER.COPY_DST}))
    const street=display.lamps?.list.data??new Float32Array(4),{rows,rooms,used}=roomRows(this.place.camera.position),lit=new Float32Array(street.length+used*4),films=['dull','shiny','paint','glow','faces'].map(name=>this.store(points*16,'Real light, '+name))
    lit.set(street)
    lit.set(rows.subarray(0,used*4),street.length)
    this.indoors=[street.length/4,rooms]
    const buffers=[now,this.store(lit.byteLength,'Real light, lamps',lit),...films]
    const sheet=(label:string,more=0)=>this.keep(device.createTexture({label,size:[w,h],format:'rgba16float',usage:SHEET.TEXTURE_BINDING|SHEET.STORAGE_BINDING|more}))
    const [a,b]=[0,1].map(i=>({light:sheet('Real light, even '+i,SHEET.COPY_SRC),shine:sheet('Real light, sheen '+i)}))
    const steps=Array.from({length:ROUNDS},(_,i)=>{
      const own=this.keep(device.createBuffer({size:16,usage:BUFFER.UNIFORM|BUFFER.COPY_DST}))
      device.queue.writeBuffer(own,0,new Float32Array([2**i,2*Math.tan(this.place.camera.fov*Math.PI/360)/h,0,0]))
      return own
    })
    const all=films.map(buffer=>({buffer}))
    // A layout has only what its step reads, so each step gets its own part of the list.
    const read=(name:Step,list:readonly number[])=>device.createBindGroup({layout:settle[name].getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:now}},...list.map(i=>({binding:i+1,resource:all[i]}))]})
    this.reads={begin:read('begin',[0,1,2,3]),even:read('even',[2,4]),finish:read('finish',[2,3,4]),meter:read('meter',[0,1,2,3])}
    const views=(name:Step,from:typeof a|undefined,to:typeof a,step?:GPUBuffer)=>device.createBindGroup({layout:settle[name].getBindGroupLayout(1),entries:[
      ...from?[{binding:0,resource:from.light.createView()},{binding:1,resource:from.shine.createView()}]:[],{binding:2,resource:to.light.createView()},
      ...name==='finish'?[]:[{binding:3,resource:to.shine.createView()}],...step?[{binding:4,resource:{buffer:step}}]:[]]})
    const even=steps.map((step,i)=>i%2?views('even',b,a,step):views('even',a,b,step)),last=ROUNDS%2?b:a,out=last===a?b:a
    const readings=this.keep(device.createBuffer({label:'Real light, meter',size:METER,usage:BUFFER.STORAGE|BUFFER.COPY_SRC})),told=this.keep(device.createBuffer({label:'Real light, reading',size:METER,usage:BUFFER.MAP_READ|BUFFER.COPY_DST}))
    const shown=new RenderTarget(w,h,{type:HalfFloatType,depthBuffer:false})
    shown.texture.name='Real light'
    this.targets.push(shown)
    display.initRenderTarget(shown)
    this.work={now,trace,settle,buffers,points:readings,told,rounds:{begin:views('begin',undefined,a),even,finish:views('finish',last,out),meter:device.createBindGroup({layout:settle.meter.getBindGroupLayout(1),entries:[{binding:0,resource:out.light.createView()},{binding:5,resource:{buffer:readings}}]})},out:out.light,shown,
      sharp:device.createSampler({magFilter:'linear',minFilter:'linear',addressModeU:'repeat'})}
    this.surfaces=[COLOUR,SHAPE,GLOW].map(surface=>{
      const target=scenePicture(w,h,{storeMultisampledColorBuffer:true,resolveColorBuffer:false,minFilter:NearestFilter,magFilter:NearestFilter,depthTexture:new DepthTexture(w,h,display.reversedDepthBuffer?FloatType:undefined)})
      target.texture.userData.surface=surface
      target.texture.name='Real light, surface '+surface
      this.targets.push(target)
      return target
    })
  }
  private reads!:Record<Step,GPUBindGroup>

  /** Draws colour, shape and glow of all that the eye sees, through a lens shifted by a part of a point. */
  private look(){
    const {display,scene,camera,sky}=this.place,{size:{x:w,y:h},work,device}=this,{elements:e}=camera.projectionMatrix,middle=[e[8],e[9]],turn=Math.floor(this.samples/4)
    const beside=[((turn*.7548777+.5)%1-.5)*.98,((turn*.5698403+.5)%1-.5)*.98],{shadowMap,autoClear}=display,{autoUpdate,needsUpdate}=shadowMap,target=display.getRenderTarget(),alpha=display.getClearAlpha(),{background}=scene
    e[8]+=2*beside[0]/w
    e[9]-=2*beside[1]/h
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    this.turned.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
    try{
      shadowMap.autoUpdate=shadowMap.needsUpdate=false
      display.autoClear=true
      display.setClearAlpha(0)
      scene.background=null
      this.place.seen(()=>{
        for(const surface of this.surfaces){
          display.setRenderTarget(surface)
          display.render(scene,camera)
        }
      })
    }finally{
      e[8]=middle[0]
      e[9]=middle[1]
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      display.setRenderTarget(target)
      display.setClearAlpha(alpha)
      Object.assign(display,{autoClear})
      Object.assign(shadowMap,{autoUpdate,needsUpdate})
      scene.background=background
    }
    if(!work||work.surfaces)return
    const {backend}=this,many=(t:RenderTarget)=>{const own=backend.get(t.texture);return (own.msaaTexture??own.texture).createView()},depth=sky.sun.shadow.map?.depthTexture
    const [colour,shape,glow]=this.surfaces,none=()=>this.keep(device.createTexture({size:[1,1],format:'depth32float',usage:SHEET.TEXTURE_BINDING|SHEET.RENDER_ATTACHMENT})).createView()
    const around=sky.around&&backend.get(sky.around).texture
    if(!around)throw Error('No sky to light the street')
    work.surfaces=device.createBindGroup({layout:work.trace.getBindGroupLayout(1),entries:[many(colour),many(shape),many(glow),backend.get(colour.depthTexture!).texture.createView(),around.createView(),work.sharp,
      depth?backend.get(depth).texture.createView():none(),this.groundPicture()].map((resource,binding)=>({binding,resource}))})
  }
  /** Where the picture of the ground begins, metres along one of its squares, and 1 if there is one. */
  private street=[0,0,1,0]
  private groundPicture(){
    const from=this.place.ground?.(),across=from?.across??1
    if(from)this.street=[from.x,from.z,from.step,1]
    const picture=this.keep(this.device.createTexture({label:'Real light, ground',size:[across*2,across],format:'rgba8unorm',usage:SHEET.TEXTURE_BINDING|SHEET.COPY_DST}))
    if(from)this.device.queue.writeTexture({texture:picture},from.paint as Uint8Array<ArrayBuffer>,{bytesPerRow:across*8},[across*2,across])
    return picture.createView()
  }
  /** Where the lamps of rooms begin in the list, and how many rooms there are. */
  private indoors=[0,0]
  /** No ray goes higher than this. */
  private lid=Infinity
  private tell(row=0,rows=0){
    const {numbers:n,size,work}=this,{camera,sky,display}=this.place,{u,sun}=sky,lamps=display.lamps?.list,way=new Vector3().copy(sun.position).sub(sun.target.position).normalize()
    const shines=sun.intensity>.004&&!!sun.shadow.map
    n.set(this.turned.elements,0)
    n.set([...camera.position.toArray(),0,...way.toArray(),1,sun.color.r*sun.intensity,sun.color.g*sun.intensity,sun.color.b*sun.intensity,shines?1:0],16)
    n.set([size.x,size.y,row,rows,this.samples,this.samples%4,BOUNCES,lamps?.lit?1:0,lamps?.corner.x??0,lamps?.corner.y??0,lamps?.lamps??0,lamps?.panes??0],28)
    n.set(sun.shadow.matrix.elements,40)
    const {r,g,b}=u.hazeTint.value
    n.set([r,g,b,u.haze.value,u.snow.value,u.rain.value,Math.max(1,this.samples),display.reversedDepthBuffer?1:0,this.known.gain,this.known.falls,LIFT*(1-eyeInRoom.value),opens.value||1],56)
    n.set(this.street,68)
    n.set([...this.indoors,u.lid.value,u.pale.value,farBelow()?1:0,Math.min(this.lid,1e9)],72)
    if(work)this.device.queue.writeBuffer(work.now,0,n)
  }
  /** One frame: some rows of the next sample, and the picture as it is now. Tells whether there was one. */
  frame():boolean{
    const {work,device}=this
    if(this.phase!=='traces'||!work)return false
    if(this.samples<ENOUGH&&this.pending<2){
      if(!this.row&&this.samples%4===0)this.look()
      for(const [from,many] of parcels(this.row,this.rows,this.size.y)){
        this.tell(from,many)
        const encoder=device.createCommandEncoder({label:'Real light'}),pass=encoder.beginComputePass()
        pass.setPipeline(work.trace)
        pass.setBindGroup(0,work.own!)
        pass.setBindGroup(1,work.surfaces!)
        pass.dispatchWorkgroups(Math.ceil(this.size.x/8),Math.ceil(many/8))
        pass.end()
        device.queue.submit([encoder.finish()])
      }
      this.row+=this.rows
      if(this.row>=this.size.y){
        this.row=0
        this.samples++
        if(this.samples<16||this.samples%4===0)this.even()
      }
      const began=performance.now()
      this.pending++
      void device.queue.onSubmittedWorkDone().then(()=>{
        this.pending--
        const took=performance.now()-began,by=Math.min(1.2,Math.max(.4,BUSY/Math.max(1,took)))
        this.rows=Math.min(this.size.y,Math.max(16,Math.round(this.rows*by/8)*8))
      })
    }
    if(this.fresh)this.place.develop(work.shown.texture)
    return this.fresh
  }
  /** Evens out the grain and lays the haze over the picture. */
  private even(){
    const {work,device,size,samples}=this
    if(!work||samples<this.better)return
    this.better=0
    this.tell()
    const encoder=device.createCommandEncoder({label:'Real light, evened out'}),pass=encoder.beginComputePass(),x=Math.ceil(size.x/8),y=Math.ceil(size.y/8)
    const step=(name:Step,views:GPUBindGroup)=>{
      pass.setPipeline(work.settle[name])
      pass.setBindGroup(0,this.reads[name])
      pass.setBindGroup(1,views)
      pass.dispatchWorkgroups(x,y)
    }
    step('begin',work.rounds.begin)
    for(const views of work.rounds.even)step('even',views)
    step('finish',work.rounds.finish)
    pass.end()
    encoder.copyTextureToTexture({texture:work.out},{texture:this.backend.get(work.shown.texture).texture},[size.x,size.y])
    device.queue.submit([encoder.finish()])
    this.fresh=samples>0
    if(this.samples<4||this.samples%16===0)void this.expose()
  }
  private reading=false
  /** Reads the light meter and opens the camera as far as the place asks for. */
  private async expose(){
    const {work,device}=this
    if(!work||this.reading)return
    this.reading=true
    try{
      const encoder=device.createCommandEncoder({label:'Real light, meter'}),pass=encoder.beginComputePass()
      pass.setPipeline(work.settle.meter)
      pass.setBindGroup(0,this.reads.meter)
      pass.setBindGroup(1,work.rounds.meter)
      pass.dispatchWorkgroups(4,4)
      pass.end()
      encoder.copyBufferToBuffer(work.points,0,work.told,0,METER)
      device.queue.submit([encoder.finish()])
      await work.told.mapAsync(1)
      this.read=new Float32Array(work.told.getMappedRange().slice(0))
      work.told.unmap()
      Object.assign(this.known,opened(this.read,eyeInRoom.value))
    }catch(error){
      // Whoever leaves while it reads takes the buffer away.
      if(this.work)throw error
    }finally{this.reading=false}
  }
  /** Gives back everything on the card. */
  dispose(){
    this.phase='gone'
    for(const w of this.workers.splice(0))w.terminate()
    for(const one of this.held.splice(0))one.destroy()
    for(const target of this.targets.splice(0)){target.depthTexture?.dispose();target.dispose()}
    this.surfaces=[]
    this.work=undefined
  }
}
