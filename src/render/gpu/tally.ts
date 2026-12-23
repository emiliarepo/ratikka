/** Counts what the page asks of the graphics chip, for the session log. */
export function tally(device:GPUDevice){
  const n={encoders:0,passes:0,submits:0,writes:0,bytes:0,pictures:0,recorded:0}
  let frames=0
  const {queue}=device
  const open=device.createCommandEncoder.bind(device),record=device.createRenderBundleEncoder.bind(device)
  device.createCommandEncoder=how=>{
    const encoder=open(how),begin=encoder.beginRenderPass.bind(encoder)
    n.encoders++
    encoder.beginRenderPass=pass=>{
      n.passes++
      return begin(pass)
    }
    return encoder
  }
  device.createRenderBundleEncoder=how=>{
    n.recorded++
    return record(how)
  }
  const submit=queue.submit.bind(queue),write=queue.writeBuffer.bind(queue)
  queue.submit=work=>{
    n.submits++
    submit(work)
  }
  // The start and size are elements of a typed array, and bytes of anything else.
  queue.writeBuffer=(buffer,at,data,from=0,size)=>{
    n.writes++
    n.bytes+=size===undefined?data.byteLength:size*('BYTES_PER_ELEMENT' in data?Number(data.BYTES_PER_ELEMENT):1)
    write(buffer,at,data,from,size)
  }
  for(const name of ['writeTexture','copyExternalImageToTexture'] as const){
    const send:unknown=queue[name]
    Object.defineProperty(queue,name,{configurable:true,writable:true,value(...how:unknown[]){
      n.pictures++
      Reflect.apply(send as (...how:unknown[])=>void,queue,how)
    }})
  }
  return {
    frame(){frames++},
    /** The mean of a frame since the last reading, or nothing if no frame was drawn. */
    read(){
      const each=(count:number)=>(count/frames).toFixed(1),line=frames?
        `each frame ${each(n.encoders)} encoders, ${each(n.submits)} submits, ${each(n.passes)} passes, `+
        `${each(n.writes)} writes of ${each(n.bytes/1000)} kB, ${each(n.pictures)} pictures sent, ${each(n.recorded)} bundles recorded`:''
      Object.assign(n,{encoders:0,passes:0,submits:0,writes:0,bytes:0,pictures:0,recorded:0})
      frames=0
      return line
    },
  }
}
