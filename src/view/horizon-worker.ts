import {streamHorizon,type HorizonFile,type HorizonReply,type SkylineRequest} from './horizon-stream.js'

const post=(value:HorizonReply,transfer:Transferable[]=[])=>self.postMessage(value,{transfer})
let resume=()=>{}
const skyline=new Promise<void>(resolve=>{resume=resolve})
self.onmessage=async({data}:MessageEvent<HorizonFile|SkylineRequest>)=>{
  if(data==='skyline')return resume()
  try{
    const response=await fetch(data.url,{redirect:'error'})
    if(!response.ok||!response.body)throw Error('Missing released city role horizon.rc')
    await streamHorizon(data,response.body,post,skyline)
  }catch(error){post({error:String(error)})}
}
