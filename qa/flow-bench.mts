// node qa/flow-bench.mjs [scalar.wasm simd.wasm]
// Compares the vehicle step of the flow layer in TypeScript, in a worker and in
// Rust. The game ships the TypeScript. To build the two optional modules:
//   rustc --target wasm32-unknown-unknown --crate-type cdylib -Copt-level=3 -Clto=fat \
//     -Cpanic=abort -Cstrip=symbols [-Ctarget-feature=+simd128] -o simd.wasm qa/flow-kernel.rs
import {readFileSync} from 'node:fs'
import {loadavg} from 'node:os'
import {Worker} from 'node:worker_threads'
import {drive,type Cars,type Links} from '../web/life/traffic/flow/kernel.js'

type Numbers=Int32Array<ArrayBuffer>|Float32Array<ArrayBuffer>|Float64Array<ArrayBuffer>
type Field=readonly [keyof Cars|keyof Links,Int32ArrayConstructor|Float32ArrayConstructor|Float64ArrayConstructor,'car'|'link'|'sample']
const fields:readonly Field[]=[['link',Int32Array,'car'],['s',Float64Array,'car'],['v',Float64Array,'car'],['next',Float64Array,'car'],
  ['half',Float32Array,'car'],['top',Float32Array,'car'],['pull',Float32Array,'car'],['ahead',Int32Array,'car'],['cap',Float32Array,'car'],
  ['brake',Float32Array,'car'],['first',Int32Array,'link'],['count',Int32Array,'link'],['length',Float32Array,'link'],['v',Float32Array,'sample']]
const per=8,samples=26

/** Queues of eight on a ring of lanes, laid out over any buffer. */
function traffic(n:number,buffer=new ArrayBuffer(size(n)),base=0){
  const lanes=Math.ceil(n/per),rows:Numbers[]=[],at:number[]=[]
  let cursor=base
  for(const [,Type,kind] of fields){
    const count=kind==='car'?n:kind==='link'?lanes:lanes*samples
    cursor=Math.ceil(cursor/16)*16
    at.push(cursor)
    rows.push(new Type(buffer,cursor,count))
    cursor+=count*Type.BYTES_PER_ELEMENT
  }
  const row=(i:number)=>rows[i] as never
  const cars:Cars={link:row(0),s:row(1),v:row(2),next:row(3),half:row(4),top:row(5),pull:row(6),ahead:row(7),cap:row(8),brake:row(9)}
  const none=new Float32Array(0)
  const links:Links={first:row(10),count:row(11),length:row(12),v:row(13),x:none,y:none,z:none}
  return {cars,links,at,rows}
}
function size(n:number){return n*(4*8+3*8)+Math.ceil(n/per)*(12+samples*4)+16*fields.length+64}
function fill({cars:c,links:l}:ReturnType<typeof traffic>,n:number){
  for(let k=0;k<l.first.length;k++){
    l.first[k]=k*samples;l.count[k]=samples-1;l.length[k]=200
    for(let j=0;j<samples;j++)l.v[k*samples+j]=12+4*Math.sin(k+j*.4)
  }
  for(let i=0;i<n;i++){
    const place=i%per
    c.link[i]=i%23===22?-1:Math.floor(i/per)
    c.s[i]=190-place*22;c.v[i]=8+i%5;c.next[i]=0;c.half[i]=2.25;c.top[i]=.9+i%7*.02;c.pull[i]=1.7
    c.ahead[i]=place&&(i-1)%23!==22?i-1:-1;c.cap[i]=i%3?Infinity:14;c.brake[i]=i%11?0:.4
  }
}
// The same start for every run keeps the branches alike.
function timed(n:number,reset:()=>void,step:()=>void){
  const each=Math.max(20,Math.round(4e5/n)),spans:number[]=[]
  for(let round=0;round<60;round++){
    reset()
    const start=performance.now()
    for(let i=0;i<each;i++)step()
    spans.push((performance.now()-start)/each)
  }
  spans.sort((a,b)=>a-b)
  return spans[30]
}
interface Exports {memory:WebAssembly.Memory;drive(input:number,n:number,dt:number):void}
function rust(file:string,n:number){
  const started=performance.now()
  const {memory,drive:run}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(file))).exports as unknown as Exports
  const ready=performance.now()-started,input=memory.buffer.byteLength,base=input+64
  memory.grow(Math.ceil((base+size(n))/65536))
  const place=traffic(n,memory.buffer as ArrayBuffer,base)
  new Uint32Array(memory.buffer,input,place.at.length).set(place.at)
  return {place,run:()=>run(input,n,.1),ready}
}
const inputs=[0,1,2,4,5,6,7,8,9],outputs=[1,2],table:Record<string,string|number>[]=[]
const [scalar,simd]=process.argv.slice(2)
for(const n of [1000,5000,20000]){
  const js=traffic(n),row:Record<string,string|number>={vehicles:n}
  const ts=timed(n,()=>fill(js,n),()=>drive(js.cars,js.links,n,.1))
  row['TypeScript ms']=ts.toFixed(4)
  const speeds=js.cars.v.slice()
  for(const [name,file] of [['Rust',scalar],['Rust SIMD',simd]]){
    if(!file)continue
    const {place,run,ready}=rust(file,n)
    row[name+' ms']=timed(n,()=>fill(place,n),run).toFixed(4)
    const error=Math.max(...speeds.map((v,i)=>Math.abs(v-place.cars.v[i])))
    if(error>1e-6)throw Error(name+' differs by '+error)
    row[name+' + copies ms']=timed(n,()=>{fill(js,n);fill(place,n)},()=>{
      for(const i of inputs)place.rows[i].set(js.rows[i])
      run()
      for(const i of outputs)js.rows[i].set(place.rows[i])
    }).toFixed(4)
    row[name+' load ms']=ready.toFixed(2)
  }
  // The page posts the state and receives it back. Only that time is its own.
  const code=`import {parentPort} from 'node:worker_threads'
    import {drive} from ${JSON.stringify(new URL('../web/life/traffic/flow/kernel.js',import.meta.url).href)}
    parentPort.on('message',({cars,links,n})=>{drive(cars,links,n,.1);parentPort.postMessage({cars,links,n})})`
  const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(code)))
  const own:number[]=[],round:number[]=[]
  fill(js,n)
  for(let i=0;i<80;i++){
    const start=performance.now(),copy=js.rows.slice(0,10).map(a=>a.slice()),links=js.rows.slice(10).map(a=>a.slice())
    const [link,s,v,next,half,top,pull,ahead,cap,brake]=copy,[first,count,length,limit]=links
    const none=new Float32Array(0)
    worker.postMessage({n,cars:{link,s,v,next,half,top,pull,ahead,cap,brake},links:{first,count,length,v:limit,x:none,y:none,z:none}},
      [...copy,...links].map(a=>a.buffer))
    const sent=performance.now()
    const back=await new Promise<{cars:Cars}>(resolve=>worker.once('message',resolve)),received=performance.now()
    js.cars.s.set(back.cars.s);js.cars.v.set(back.cars.v)
    own.push(sent-start+performance.now()-received);round.push(performance.now()-start)
  }
  await worker.terminate()
  own.sort((a,b)=>a-b);round.sort((a,b)=>a-b)
  row['worker, page ms']=own[40].toFixed(4);row['worker, round trip ms']=round[40].toFixed(4)
  table.push(row)
}
console.log('Node',process.version,'load',loadavg()[0].toFixed(1))
for(const row of table)console.log(row)
