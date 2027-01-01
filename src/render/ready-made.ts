import type {SkyTime} from './weather.js'

// After an update a phone has to build all shaders again, one after another, and the first picture needs some 60 of them. The
// streets that ask for them only stand seconds after the journey begins. So a published game brings a list of the orders that
// the first picture of its own build gave (qa/ready_shaders.py). The page gives the same orders as soon as it has a graphics
// device. Nothing keeps the results: the browser finds a shader that it has built by its text.

type Loose=Record<string,unknown>
interface Stage extends Loose {module:number}
interface Order extends Loose {layout:'auto'|(GPUBindGroupLayoutEntry[]|null)[];vertex:Stage;fragment?:Stage}
export interface ReadyMade {texts:string[];orders:{order:Order;/** The lines whose first picture gave it. */lines:string[]}[]}

/** Which list fits. Trains have their own, and trams one for each kind of day. */
export const listFor=(line:string,{season,weather}:Partial<Pick<SkyTime,'season'|'weather'>>)=>
  /^[A-Z]/.test(line)?'train':season==='winter'?'winter':weather==='rain'?'rain':'summer'

/** The address of a list in the page. Only a published page has any. */
export function listed(name:string,page:Pick<Document,'querySelector'>=document){
  const all=page.querySelector<HTMLMetaElement>('meta[name=ratikka-shaders]')?.content.split(' ')??[]
  return all.find(address=>address.includes(`shaders-${name}-`))
}

/** First what every line needs, then what this line needs as well. Shaders of single other lines stay out. */
export function forLine({orders}:ReadyMade,line:string){
  const most=Math.max(0,...orders.map(({lines})=>lines.length)),mine=orders.some(({lines})=>lines.includes(line))
  const share=({lines}:ReadyMade['orders'][number])=>lines.length===most?2:(mine?lines.includes(line):lines.length>1)?1:0
  return orders.filter(of=>share(of)).sort((a,b)=>share(b)-share(a)).map(({order})=>order)
}

/** Give the orders one at a time, so that those of the page itself can come between, for as long as `go` allows. */
export async function buildReadyMade(device:GPUDevice,texts:readonly string[],orders:readonly Order[],go:()=>boolean){
  let built=0
  const stage=(of:Stage)=>({...of,module:device.createShaderModule({code:texts[of.module]})})
  for(const {layout,vertex,fragment,...rest} of orders){
    if(!go())break
    const order={...rest,vertex:stage(vertex),...fragment?{fragment:stage(fragment)}:{},
      layout:layout==='auto'?layout:device.createPipelineLayout({bindGroupLayouts:layout.map(entries=>entries&&device.createBindGroupLayout({entries}))})}
    // A phone that refuses one of them still has use for the others.
    try{
      await device.createRenderPipelineAsync(order as unknown as GPURenderPipelineDescriptor)
      built++
    }catch{}
  }
  return built
}

/** As soon as a line is chosen, build what its first picture needs. `rest` waits for a quiet moment and says whether to go on. */
export async function buildForChoice(device:GPUDevice,line:()=>string|undefined,day:Partial<Pick<SkyTime,'season'|'weather'>>,rest:()=>Promise<boolean>){
  if(!document.querySelector('meta[name=ratikka-shaders]'))return
  let chosen:string|undefined
  while(!(chosen=line()))if(!await rest())return
  const address=listed(listFor(chosen,day))
  if(!address)return
  const answer=await fetch(address)
  if(!answer.ok)throw Error('No list, '+answer.status)
  const list=await answer.json() as ReadyMade
  let on=true
  void (async()=>{while(on)on=await rest()})()
  const built=await buildReadyMade(device,list.texts,forLine(list,chosen),()=>on)
  on=false
  return built
}
