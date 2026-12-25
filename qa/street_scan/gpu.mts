// Draws small pictures of the triangles around many eyes and counts in them what looks broken. Nothing but the counts is read back.
// The library brings these. The types of the browser leave them out.
declare const GPUBufferUsage:Record<'MAP_READ'|'COPY_SRC'|'COPY_DST'|'INDEX'|'VERTEX'|'STORAGE'|'QUERY_RESOLVE',number>
declare const GPUTextureUsage:Record<'TEXTURE_BINDING'|'RENDER_ATTACHMENT'|'COPY_SRC',number>
declare const GPUShaderStage:{VERTEX:number},GPUMapMode:{READ:number}

const FACE=128
export const FACES=4,VIEWS=32,REACH=40
/** What a triangle belongs to. The shader below uses the numbers. */
export const Kind={ground:1,house:2,wall:3,barrier:4,deck:5,tree:6,thing:7} as const
/** What the shader looks for, in the order of its rows. */
export const FAULTS=['inside of a house','gap under a house','spike of ground','ground across','house across','wall across','thing across','nothing below'] as const
/** Per view and fault: number of pixels, the nearest one as centimetres and pixel, and the largest size in centimetres. */
const ROW=3,VIEW_WORDS=FAULTS.length*ROW,COLS=16
export const LATTICE=193*193

const common=`
struct View {eye:vec3f,ahead:f32,way:vec2f,rise:f32,foot:f32}
const NEAR=.1;const FAR=${REACH+20}.;
const RIGHT=array(vec2f(1,0),vec2f(0,1),vec2f(-1,0),vec2f(0,-1));
const FRONT=array(vec2f(0,-1),vec2f(1,0),vec2f(0,1),vec2f(-1,0));
`
const draw=common+`
@group(0) @binding(0) var<storage,read> views:array<View>;
@group(0) @binding(1) var<storage,read> points:array<u32>;
@group(0) @binding(2) var<storage,read> corners:array<vec2f>;
struct Out {@builtin(position) at:vec4f,@location(0) away:vec3f,@location(1) @interpolate(flat) kind:u32}
fn project(world:vec3f,kind:u32,n:u32)->Out{
  let p=world-views[n/4].eye;let f=n%4;
  let z=dot(p.xz,FRONT[f]);
  return Out(vec4f(dot(p.xz,RIGHT[f]),p.y,(z-NEAR)*FAR/(FAR-NEAR),z),p,kind);
}
fn small(v:u32)->f32{return f32(i32(v<<24)>>24)*.01;}
@vertex fn ground(@builtin(vertex_index) v:u32,@builtin(instance_index) n:u32)->Out{
  let slot=n/${VIEWS*FACES}u;let q=points[slot*${LATTICE}u+v];let c=corners[slot];
  let y=f32(i32(q<<16)>>16)*.01;
  return project(vec3f(c.x+f32(v%193)+small(q>>16),y,c.y+f32(v/193)+small(q>>24)),${Kind.ground},n%${VIEWS*FACES}u);
}
@vertex fn rest(@location(0) p:vec3f,@location(1) kind:u32,@builtin(instance_index) n:u32)->Out{return project(p,kind,n);}
@fragment fn land(o:Out,@builtin(front_facing) front:bool)->@location(0) u32{return mark(o,front);}
struct Mark {@location(0) mark:u32,@builtin(frag_depth) depth:f32}
// Where two houses share a wall, the back of one lies in the front of the other. The front wins.
@fragment fn solid(o:Out,@builtin(front_facing) front:bool)->Mark{
  let z=1/o.at.w+select(.04,0.,front);
  return Mark(mark(o,front),clamp((z-NEAR)*FAR/((FAR-NEAR)*z),0,1));
}
fn mark(o:Out,front:bool)->u32{
  let n=normalize(cross(dpdx(o.away),dpdy(o.away)));
  // The upper bits are only for pictures: how the light falls.
  let light=u32(clamp(abs(dot(n,vec3f(.36,.8,.48))),0,1)*255);
  return o.kind|select(0u,16u,front)|select(0u,32u,abs(n.y)<.5)|(light<<8);
}`

const count=common+`
@group(0) @binding(0) var<storage,read> views:array<View>;
@group(0) @binding(1) var<storage,read> points:array<u32>;
@group(0) @binding(2) var<storage,read> slots:array<i32>;
@group(0) @binding(3) var marks:texture_2d<u32>;
@group(0) @binding(4) var depths:texture_depth_2d;
@group(0) @binding(5) var<storage,read_write> found:array<atomic<u32>>;

fn far(at:vec2u)->f32{return NEAR*FAR/(FAR-textureLoad(depths,at,0)*(FAR-NEAR));}
// Bare ground at a place, or a very low number where no tile is loaded. slots: west, north, columns, then a slot for each tile.
fn bare(p:vec2f)->f32{
  let c=vec2i(floor(p/192.));let w=slots[2];let t=c-vec2i(slots[0],slots[1]);
  if(t.x<0||t.y<0||t.x>=w||t.y>=w){return -999.;}
  let s=slots[3+t.x+t.y*w];
  if(s<0){return -999.;}
  let q=p-vec2f(c)*192.;let i=vec2u(floor(q));let u=fract(q);let k=u32(s)*${LATTICE}u+i.x+193*i.y;
  let h=vec4f(height(k),height(k+1),height(k+193),height(k+194));
  if(u.x+u.y<=1){return h.x+(h.y-h.x)*u.x+(h.z-h.x)*u.y;}
  return h.w+(h.z-h.w)*(1-u.x)+(h.y-h.w)*(1-u.y);
}
// Points beside a wall are moved by up to a metre, so look at both sides of it.
fn lowest(p:vec2f)->f32{
  return min(min(bare(p-vec2f(1.2)),bare(p+vec2f(1.2))),min(bare(p+vec2f(-1.2,1.2)),bare(p+vec2f(1.2,-1.2))));
}
fn height(k:u32)->f32{return f32(i32(points[k]<<16)>>16)*.01;}
// How far the highest corner of a cell stands above the ground around it, or 0 where it belongs to a bank or a terrace.
fn stands(p:vec2f)->f32{
  let base=floor(p);var top=-999.;var at=base;
  for(var i=0;i<4;i++){let q=base+vec2f(f32(i&1),f32(i>>1));let y=bare(q);if(y>top){top=y;at=q;}}
  var around=0.;var lower=0;
  for(var i=0;i<16;i++){
    let a=f32(i%4)-2;var q=vec2f(a,-2);
    if(i/4==1){q=vec2f(2,a);}
    if(i/4==2){q=vec2f(-a,2);}
    if(i/4==3){q=vec2f(-2,-a);}
    let y=bare(at+q);
    if(y<top-.4){lower++;around+=y;}
  }
  return select(0.,top-around/f32(max(lower,1)),lower>=12);
}
// The back of a roof edge ends in the air or on the wall of its house. An opening goes down to the ground.
fn opens(at:vec2u,eye:vec3f)->bool{
  for(var y=at.y+1;y/${FACE}==at.y/${FACE};y++){
    let m=textureLoad(marks,vec2u(at.x,y),0).x&31u;
    if(m==${Kind.house}u){continue;}
    if((m&15u)!=${Kind.ground}){return false;}
    let px=vec2f(vec2u(at.x,y-1)%${FACE});let uv=(px+.5)/${FACE/2}.-1;let f=(at.x/${FACE}+at.y/${FACE}*${COLS})%4;let z=far(vec2u(at.x,y-1));
    let w=eye+vec3f(RIGHT[f]*uv.x+FRONT[f],-uv.y).xzy*z;
    return w.y-bare(w.xz)<.6;
  }
  return false;
}
// The edge of a low roof is thin. A wall goes on for at least 80 cm.
fn wall(at:vec2u,z:f32)->bool{
  let up=u32(.8/z*${FACE/2})+1;
  if(up>at.y%${FACE}){return true;}
  return (textureLoad(marks,at-vec2u(0,up),0).x&31u)==${Kind.house+16}u;
}
fn report(n:u32,fault:u32,distance:f32,pixel:u32,size:f32){
  let k=n*${VIEW_WORDS}+fault*${ROW};
  atomicAdd(&found[k],1u);
  atomicMin(&found[k+1],(u32(clamp(distance*100,0,4095))<<16)|pixel);
  atomicMax(&found[k+2],u32(clamp(size*100,0,4e6)));
}
@compute @workgroup_size(8,8) fn look(@builtin(global_invocation_id) at:vec3u){
  let cell=at.xy/${FACE};let px=at.xy%${FACE};let slice=cell.x+cell.y*${COLS};
  let n=slice/4;let f=slice%4;let v=views[n];
  if(v.ahead<=0){return;}
  let uv=(vec2f(px)+.5)/${FACE/2}.-1;
  let ray=vec3f(RIGHT[f]*uv.x+FRONT[f],-uv.y).xzy;
  let m=textureLoad(marks,at.xy,0).x;let kind=m&15u;let front=(m&16u)!=0;let steep=(m&32u)!=0;
  let pixel=px.x+px.y*${FACE}+f*${FACE*FACE};
  let z=far(at.xy);let p=ray*z;let d=length(p);
  if(kind==0){
    // The ground drops away on a hill. It is only missing where the ray goes on below it.
    for(var t=2.;t*length(ray)<${REACH-4};t+=2){let q=v.eye+ray*t;if(q.y<lowest(q.xz)-.3&&bare(q.xz)> -900){report(n,7,length(ray)*t,pixel,0);return;}}
    return;
  }
  if(d>${REACH}){return;}
  if(kind==${Kind.ground}&&!front){report(n,7,d,pixel,d);return;}
  if(kind==${Kind.house}&&!front&&steep&&d<25){
    let w=v.eye+p;let up=w.y-bare(w.xz);
    if(up<1.6&&opens(at.xy,v.eye)){report(n,0,d,pixel,up+1);}
  }
  if(kind==${Kind.ground}&&steep&&d<20){
    let tip=stands(v.eye.xz+p.xz);
    if(tip>.4){report(n,2,d,pixel,tip);}
  }
  if(kind==${Kind.house}&&front&&steep&&px.y+1<${FACE}){
    let below=textureLoad(marks,at.xy+vec2u(0,1),0).x;
    if(((below&15u)==${Kind.ground}||(below&31u)==${Kind.house})&&far(at.xy+vec2u(0,1))>z+.6){
      let w=v.eye+p;let gap=w.y-bare(w.xz);
      // One pixel covers this much of the wall.
      if(gap>.15+z/${FACE/2}.&&gap<1.8&&wall(at.xy,z)){report(n,1,d,pixel,gap);}
    }
  }
  // The room of somebody who walks on to the next place.
  let along=dot(p.xz,v.way);let side=abs(dot(p.xz,vec2f(-v.way.y,v.way.x)));
  if(along>.3&&along<v.ahead&&side<select(.12,.25,kind>=${Kind.tree})){
    let y=p.y+v.foot-v.rise*along/v.ahead;
    if(y>.6&&y<1.7&&(steep||kind!=${Kind.ground})){
      var fault=5u;
      if(kind==${Kind.ground}){fault=3u;}
      if(kind==${Kind.house}){fault=4u;}
      if(kind==${Kind.deck}){return;}
      if(kind>=${Kind.tree}){fault=6u;}
      report(n,fault,d,pixel,y);
    }
  }
}`

export interface View {x:number;y:number;z:number;ahead:number;tx:number;tz:number;rise:number;foot:number
  /** Under or on a deck, where the edge of the ground is hidden on purpose. */
  covered?:boolean}
export interface Found {pixels:number;distance:number;size:number;x:number;y:number;z:number}
/** One run of triangles: of the ground of a slot, or of a vertex buffer. */
export interface Run {slice:number;from:number;count:number;slot:number;buffer?:GPUBuffer}

const RIGHT=[[1,0],[0,1],[-1,0],[0,-1]],FRONT=[[0,-1],[1,0],[0,1],[-1,0]]

/** Turns the numbers of the shader into places. */
export function read(words:Uint32Array,views:readonly View[]):(Found|undefined)[][]{
  return views.map((v,n)=>FAULTS.map((_,k)=>{
    const i=n*VIEW_WORDS+k*ROW,pixels=words[i]
    if(!pixels)return
    const key=words[i+1],distance=(key>>>16)/100,pixel=key&0xffff,f=pixel>>14,a=((pixel&127)+.5)/64-1,b=1-((pixel>>7&127)+.5)/64
    const at=distance/Math.hypot(1,a,b)
    return {pixels,distance,size:words[i+2]/100,x:v.x+(RIGHT[f][0]*a+FRONT[f][0])*at,y:v.y+b*at,z:v.z+(RIGHT[f][1]*a+FRONT[f][1])*at}
  }))
}

export class Gpu{
  private readonly views:GPUBuffer
  private readonly points:GPUBuffer
  private readonly corners:GPUBuffer
  private readonly index:GPUBuffer
  private readonly found:GPUBuffer
  private readonly slots:GPUBuffer
  private readonly spare:GPUBuffer[]=[]
  private readonly marks:GPUTexture
  private readonly depths:GPUTexture
  private readonly stamps?:GPUQuerySet
  private readonly times?:GPUBuffer
  private readonly ground:GPURenderPipeline
  private readonly rest:GPURenderPipeline
  private readonly look:GPUComputePipeline
  private readonly bind:GPUBindGroup
  private readonly bindLook:GPUBindGroup
  nanoseconds=0
  passes=0
  runs=0
  // The device dies with the library object, so keep that too.
  private constructor(readonly device:GPUDevice,private readonly root:GPU,readonly room:number,timed:boolean,private readonly face:number){
    const WIDE=COLS*face,HIGH=VIEWS*FACES/COLS*face,S=GPUBufferUsage,make=(size:number,usage:number)=>device.createBuffer({size,usage})
    this.views=make(VIEWS*32,S.STORAGE|S.COPY_DST)
    this.points=make(room*LATTICE*4,S.STORAGE|S.COPY_DST)
    this.corners=make(room*8,S.STORAGE|S.COPY_DST)
    this.slots=make(4*(3+64*64),S.STORAGE|S.COPY_DST)
    this.found=make(VIEWS*VIEW_WORDS*4,S.STORAGE|S.COPY_SRC|S.COPY_DST)
    // Blocks of 24 m, row by row, so that neighbours in a row are one run.
    const index=new Uint32Array(192*192*6)
    let n=0
    for(let b=0;b<8;b++)for(let a=0;a<8;a++)for(let k=b*24;k<b*24+24;k++)for(let i=a*24;i<a*24+24;i++){
      const p=k*193+i
      index.set([p,p+193,p+1,p+1,p+193,p+194],n)
      n+=6
    }
    this.index=make(index.byteLength,S.INDEX|S.COPY_DST)
    device.queue.writeBuffer(this.index,0,index)
    const texture=(format:GPUTextureFormat)=>device.createTexture({size:[WIDE,HIGH],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC})
    this.marks=texture('r32uint')
    this.depths=texture('depth32float')
    if(timed){
      this.stamps=device.createQuerySet({type:'timestamp',count:4})
      this.times=make(32,S.QUERY_RESOLVE|S.COPY_SRC)
    }
    const module=device.createShaderModule({code:draw})
    const layout=device.createBindGroupLayout({entries:[0,1,2].map(binding=>({binding,visibility:GPUShaderStage.VERTEX,buffer:{type:'read-only-storage'}}))})
    const pipeline=(entryPoint:string,paint:string,buffers:GPUVertexBufferLayout[])=>device.createRenderPipeline({
      layout:device.createPipelineLayout({bindGroupLayouts:[layout]}),
      vertex:{module,entryPoint,buffers},fragment:{module,entryPoint:paint,targets:[{format:'r32uint'}]},
      primitive:{topology:'triangle-list',cullMode:'none',frontFace:'ccw'},
      depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less'}})
    this.ground=pipeline('ground','land',[])
    this.rest=pipeline('rest','solid',[{arrayStride:16,attributes:[{shaderLocation:0,offset:0,format:'float32x3'},{shaderLocation:1,offset:12,format:'uint32'}]}])
    this.look=device.createComputePipeline({layout:'auto',compute:{module:device.createShaderModule({code:count}),entryPoint:'look'}})
    const buffers=(list:GPUBuffer[])=>list.map((buffer,binding)=>({binding,resource:{buffer}}))
    this.bind=device.createBindGroup({layout,entries:buffers([this.views,this.points,this.corners])})
    this.bindLook=device.createBindGroup({layout:this.look.getBindGroupLayout(0),entries:[...buffers([this.views,this.points,this.slots]),
      {binding:3,resource:this.marks.createView()},{binding:4,resource:this.depths.createView()},{binding:5,resource:{buffer:this.found}}]})
  }
  static async open(room:number,library:string,face=FACE){
    const dawn=await import(library) as {create(options:string[]):GPU;globals:object}
    Object.assign(globalThis,dawn.globals)
    const root=dawn.create([]),adapter=await root.requestAdapter()
    if(!adapter)throw Error('No graphics chip that WebGPU can use')
    const timed=adapter.features.has('timestamp-query'),device=await adapter.requestDevice({requiredFeatures:timed?['timestamp-query']:[]})
    device.addEventListener('uncapturederror',event=>{throw Error(event.error.message)})
    return new Gpu(device,root,room,timed,face)
  }
  /** Heights and moved points of one tile. */
  setGround(slot:number,x:number,z:number,points:Uint32Array<ArrayBuffer>){
    this.device.queue.writeBuffer(this.points,slot*LATTICE*4,points)
    this.device.queue.writeBuffer(this.corners,slot*8,new Float32Array([x,z]))
  }
  setSlots(rows:Int32Array<ArrayBuffer>){this.device.queue.writeBuffer(this.slots,0,rows)}
  triangles(data:ArrayBuffer){
    const buffer=this.device.createBuffer({size:data.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST})
    this.device.queue.writeBuffer(buffer,0,data)
    return buffer
  }
  /** Look around from up to 32 places. The buffers of the runs may go as soon as this returns. */
  scan(views:readonly View[],runs:readonly Run[]):Promise<(Found|undefined)[][]>{
    const {device,face}=this,rows=new Float32Array(VIEWS*8)
    views.forEach((v,n)=>rows.set([v.x,v.y,v.z,v.ahead,v.tx,v.tz,v.rise,v.foot],8*n))
    device.queue.writeBuffer(this.views,0,rows)
    const zero=new Uint32Array(VIEWS*VIEW_WORDS)
    for(let i=1;i<zero.length;i+=ROW)zero[i]=0xffffffff
    device.queue.writeBuffer(this.found,0,zero)
    const coder=device.createCommandEncoder(),stamp=(n:number)=>this.stamps&&{timestampWrites:{querySet:this.stamps,beginningOfPassWriteIndex:n,endOfPassWriteIndex:n+1}}
    const pass=coder.beginRenderPass({colorAttachments:[{view:this.marks.createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}],
      depthStencilAttachment:{view:this.depths.createView(),depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:1},...stamp(0)})
    pass.setBindGroup(0,this.bind)
    pass.setIndexBuffer(this.index,'uint32')
    let pipeline:GPURenderPipeline|undefined,buffer:GPUBuffer|undefined,slice=-1
    for(const run of runs){
      const wanted=run.buffer?this.rest:this.ground
      if(pipeline!==wanted)pass.setPipeline(pipeline=wanted)
      if(run.buffer&&run.buffer!==buffer)pass.setVertexBuffer(0,buffer=run.buffer)
      if(run.slice!==slice){
        slice=run.slice
        pass.setViewport(slice%COLS*face,Math.floor(slice/COLS)*face,face,face,0,1)
      }
      if(run.buffer)pass.draw(run.count,1,run.from,slice)
      // The slot goes into the instance number. Virtual Macs, such as those of GitHub, leave a base vertex out of vertex_index.
      else pass.drawIndexed(run.count,1,run.from,0,slice+run.slot*VIEWS*FACES)
    }
    pass.end()
    const look=coder.beginComputePass(stamp(2))
    look.setPipeline(this.look)
    look.setBindGroup(0,this.bindLook)
    look.dispatchWorkgroups(COLS*FACE/8,VIEWS*FACES/COLS*FACE/8)
    look.end()
    const bytes=VIEWS*VIEW_WORDS*4,out=this.spare.pop()??device.createBuffer({size:bytes+32,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    coder.copyBufferToBuffer(this.found,0,out,0,bytes)
    if(this.stamps&&this.times){
      coder.resolveQuerySet(this.stamps,0,4,this.times,0)
      coder.copyBufferToBuffer(this.times,0,out,bytes,32)
    }
    device.queue.submit([coder.finish()])
    this.passes++
    this.runs+=runs.length
    return out.mapAsync(GPUMapMode.READ).then(()=>{
      const all=out.getMappedRange(),words=new Uint32Array(all,0,VIEWS*VIEW_WORDS),t=new BigUint64Array(all,bytes,4)
      if(this.stamps)this.nanoseconds+=Number(t[3]>t[0]?t[3]-t[0]:0n)
      const found=read(words,views)
      out.unmap()
      this.spare.push(out)
      return found
    })
  }
  /** What the last scan drew for its first view: four pictures side by side, one word a pixel. */
  async picture(){
    const {device,face}=this,wide=FACES*face,out=device.createBuffer({size:wide*face*4,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    const coder=device.createCommandEncoder()
    coder.copyTextureToBuffer({texture:this.marks},{buffer:out,bytesPerRow:wide*4},[wide,face])
    device.queue.submit([coder.finish()])
    await out.mapAsync(GPUMapMode.READ)
    const words=new Uint32Array(out.getMappedRange()).slice()
    out.destroy()
    return words
  }
  close(){this.device.destroy()}
}
