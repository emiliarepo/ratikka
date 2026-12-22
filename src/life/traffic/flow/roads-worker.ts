import {cityResponse} from '../../../town/ground/files.js'
import {readRoads,type RoadReply,type RoadRequest} from './roads.js'

const post=(value:RoadReply,transfer:Transferable[]=[])=>self.postMessage(value,{transfer})
self.onmessage=async({data}:MessageEvent<RoadRequest>)=>{
  try{
    const net=await readRoads(data,async()=>{
      const {body}=await cityResponse(new URL(data.url))
      if(!body)throw Error('Missing street map')
      return body
    })
    post({net},Object.values(net).map(a=>a.buffer))
  }catch(error){post({error:String(error)})}
}
