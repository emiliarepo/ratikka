import {readRoads,type RoadReply,type RoadRequest} from './roads.js'

const post=(value:RoadReply,transfer:Transferable[]=[])=>self.postMessage(value,{transfer})
self.onmessage=async({data}:MessageEvent<RoadRequest>)=>{
  try{
    const reply=await readRoads(data)
    post(reply,Object.values(reply.net).map(a=>a.buffer))
  }catch(error){post({error:String(error)})}
}
