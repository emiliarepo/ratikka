import {openHorizon,streamHorizon,type HorizonFile,type HorizonReply,type SkylineRequest} from './horizon-stream.js'

const post=(value:HorizonReply,transfer:Transferable[]=[])=>self.postMessage(value,{transfer})
let resume=()=>{}
const skyline=new Promise<void>(resolve=>{resume=resolve})
self.onmessage=async({data}:MessageEvent<HorizonFile|SkylineRequest>)=>{
  if(data==='skyline')return resume()
  try{
    await streamHorizon(data,await openHorizon(data,skyline),post,skyline)
  }catch(error){post({error:String(error)})}
}
