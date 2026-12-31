import type {Shape} from '../../render/models.js'

/** The line of a fleece blanket over the back of a chair from the wares, from its front edge over the top to its back edge, in metres. The chair
 * looks along -X. */
const LINE=[[.02,.52],[.06,.6],[.098,.7],[.122,.79],[.138,.835],[.163,.85],[.19,.835],[.2,.77],[.203,.68],[.206,.59],[.21,.49]] as const
const HALF=.17,ACROSS=8

/** A blanket that somebody has thrown over the back of a café chair, all of the material with the number `cloth`. */
export function blanket(cloth:number):Shape{
  const position:number[]=[],normal:number[]=[],index:number[]=[],wide=ACROSS+1
  const at=(i:number,j:number)=>{
    const [x,y]=LINE[i],t=j/ACROSS*2-1,end=Math.abs(i-5)/5
    // It falls in soft folds, deepest at the edges, and hangs lower at one side.
    const fold=.011*end*Math.sin(t*7+i*.35),out=i<5?-1:1
    return [x+out*fold,y-.022*end*t*(i<5?1:-.6),t*(HALF+.008*end*Math.sin(i*1.7))] as const
  }
  for(let i=0;i<LINE.length;i++)for(let j=0;j<=ACROSS;j++){
    const a=at(Math.max(0,i-1),j),b=at(Math.min(LINE.length-1,i+1),j),c=at(i,Math.max(0,j-1)),d=at(i,Math.min(ACROSS,j+1))
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[d[0]-c[0],d[1]-c[1],d[2]-c[2]]
    const n=[v[1]*u[2]-v[2]*u[1],v[2]*u[0]-v[0]*u[2],v[0]*u[1]-v[1]*u[0]],long=Math.hypot(...n)||1
    position.push(...at(i,j))
    normal.push(...n.map(k=>k/long))
    if(i&&j){
      const p=i*wide+j
      index.push(p-wide-1,p-1,p,p-wide-1,p,p-wide)
    }
  }
  const count=position.length/3
  return {position:new Float32Array(position),normal:new Float32Array(normal),index:new Uint16Array(index),material:new Uint8Array(count).fill(cloth),
    open:new Uint8Array(count).fill(235),wear:new Uint8Array(count)}
}
