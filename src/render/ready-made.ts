import type {Season} from './weather.js'

// After an update a phone has to build all shaders again, one after another, and the first picture needs some 60 of them. The
// streets that ask for them only stand seconds after the journey begins. So a published game brings a list of the orders that
// the first picture of its own build gave (qa/ready_shaders.py). The page gives the same orders as soon as it has a graphics
// device. Nothing keeps the results: the browser finds a shader that it has built by its text.

type Loose=Record<string,unknown>
interface Stage extends Loose {module:number}
interface Order extends Loose {layout:'auto'|(GPUBindGroupLayoutEntry[]|null)[];vertex:Stage;fragment?:Stage}
export interface ReadyMade {texts:string[];orders:{order:Order;/** The lines whose first picture gave it. */lines:string[]}[]}

/** Which list fits. Trains have their own, and trams one for bare trees and one for green ones. */
export const listFor=(line:string,season:Season)=>/^[A-Z]/.test(line)?'train':season==='winter'?'winter':'summer'

/** The addresses of the lists in the page. Only a published page has any. */
const addresses=(page:Pick<Document,'querySelector'>)=>page.querySelector<HTMLMetaElement>('meta[name=ratikka-shaders]')?.content.split(' ')??[]
export const listed=(name:string,page:Pick<Document,'querySelector'>=document)=>addresses(page).find(address=>address.includes(`shaders-${name}-`))

/** First what every line needs, then what this line needs as well. Shaders of single other lines stay out. */
export function forLine({orders}:ReadyMade,line:string){
  const most=Math.max(0,...orders.map(({lines})=>lines.length)),mine=orders.some(({lines})=>lines.includes(line))
  const share=({lines}:ReadyMade['orders'][number])=>lines.length===most?2:(mine?lines.includes(line):lines.length>1)?1:0
  return orders.filter(of=>share(of)).sort((a,b)=>share(b)-share(a)).map(({order})=>order)
}

/** Safari builds one at a time. The next one waits behind it, or the builder would rest whenever the page is busy. */
const AHEAD=2

/** Give the orders a few at a time, so that those of the page itself can come between, for as long as `go` allows. */
export async function buildReadyMade(device:GPUDevice,texts:readonly string[],orders:readonly Order[],go:()=>boolean){
  const left=orders[Symbol.iterator](),stage=(of:Stage)=>({...of,module:device.createShaderModule({code:texts[of.module]})})
  let built=0
  const give=async()=>{
    for(const next of left){
      if(!go())return
      if(given.has(next))continue
      const {layout,vertex,fragment,...rest}=next
      // A phone that refuses one of them still has use for the others.
      try{
        const order={...rest,vertex:stage(vertex),...fragment?{fragment:stage(fragment)}:{},
          layout:layout==='auto'?layout:device.createPipelineLayout({bindGroupLayouts:layout.map(entries=>entries&&device.createBindGroupLayout({entries}))})}
        await device.createRenderPipelineAsync(order as unknown as GPURenderPipelineDescriptor)
        given.add(next)
        built++
      }catch{}
    }
  }
  await Promise.all(Array.from({length:AHEAD},give))
  return built
}

/** The title builds from the same list as the journey after it, which then leaves out what is there. */
const lists=new Map<string,Promise<ReadyMade>>(),given=new WeakSet<Order>()
let chosen=false
const read=(address:string)=>{
  let list=lists.get(address)
  if(!list)lists.set(address,list=fetch(address).then(answer=>{
    if(!answer.ok)throw Error('No list, '+answer.status)
    return answer.json() as Promise<ReadyMade>
  }))
  return list
}

/** While the title shows, build what every tram line needs, on a graphics device that goes again. */
export async function buildOnTitle(ask:()=>Promise<{device?:GPUDevice}>,season:Season){
  const address=listed(listFor('',season))
  if(!address)return
  const list=await read(address)
  if(chosen)return
  const {device}=await ask()
  if(!device)return
  try{await buildReadyMade(device,list.texts,forLine(list,''),()=>!chosen)}
  finally{device.destroy()}
}

/** As soon as a line is chosen, build the rest of what its first picture needs, for as long as `go` allows. */
export async function buildForChoice(device:GPUDevice,line:()=>string|undefined,season:Season,go:()=>boolean,pause=()=>new Promise<void>(done=>setTimeout(done,50))){
  if(!addresses(document).length)return
  let to:string|undefined
  while(!(to=line())){
    if(!go())return
    await pause()
  }
  chosen=true
  const address=listed(listFor(to,season))
  try{
    if(!address)return
    const list=await read(address)
    return await buildReadyMade(device,list.texts,forLine(list,to),go)
  }finally{lists.clear()}
}
