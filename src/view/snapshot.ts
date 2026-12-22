import {requireNode} from '../ui/art.js'

/** The picture alone. The interface is not part of the canvas. */
export function snapshot(stage:{frame(dt:number,input:object):void}):Promise<File|null>{
  // The drawing buffer is only readable in the task that drew it.
  stage.frame(0,{})
  return new Promise(resolve=>requireNode('world',HTMLCanvasElement).toBlob(blob=>
    resolve(blob&&new File([blob],'ratikka-'+Date.now()+'.png',{type:'image/png'}))))
}
export function download(file:File){
  const link=document.createElement('a')
  link.download=file.name
  link.href=URL.createObjectURL(file)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),3000)
}
