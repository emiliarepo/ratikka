import {aaltoCrown} from '../aalto/platform.js'
import {icePendants,seaBaffles} from '../west/platform.js'
import type {Batch,Point,stationFrame} from './frame.js'

export type Island='ice'|'sea'|'corten'
export const islandRoof=5.8

export function islandCeiling(theme:Island,frame:ReturnType<typeof stationFrame>,solid:Batch,rock:Batch,high:boolean){
  if(theme==='corten')return aaltoCrown(frame,solid,rock,high)
  const {half,length}=frame
  const ice=theme==='ice',black=0x20232b,roof=islandRoof
  const box=solid.box.bind(solid)
  const sides=[-1,1]
  if(ice)icePendants(solid,length,roof,high)
  else seaBaffles(solid,length,roof,high)
  function downlight(x:number,z:number){
    const y=4.92,r=.14,n=high?8:6
    const rim=(j:number,h:number):Point=>[x+r*Math.cos(j*2*Math.PI/n),h,z+r*Math.sin(j*2*Math.PI/n)]
    for(let i=0;i<n;i++)solid.quad(rim(i,y),rim(i+1,y),rim(i+1,y+.24),rim(i,y+.24),black)
    for(let i=0;i<n/2;i++)solid.quad(rim(i,y),rim(i+1,y),rim(-i-1,y),rim(-i,y),0xf3faff,[2,2,2,2])
    box(x,y+.24,z,.025,roof-y-.24,.025,black)
  }
  for(const s of sides){
    const at=(x:number,y:number,inset:number):Point=>[x,y,s*(half(x)-inset)]
    for(const x of [0,length]){
      solid.quad([x,4.18,0],at(x,4.18,-4.7),at(x,roof,-4.7),[x,roof,0],black)
    }
    rock.quad(at(0,roof,-4.7),at(length,roof,-4.7),[length,roof,0],[0,roof,0],0x383e50,[.66,.66,1,1],length/5,2.5)
    solid.quad(at(0,3,-4.66),at(length,3,-4.66),at(length,roof,-4.66),at(0,roof,-4.66),
      ice?0xe4eaff:0xa3b4c5,[1.55,1.55,.55,.55])
    solid.quad(at(0,3.04,-4.55),at(length,3.04,-4.55),at(length,3.13,-4.55),at(0,3.13,-4.55),0xffffff,[2,2,2,2])
    const count=Math.round(length/(ice?2:.52))
    for(let j=0;j<count;j++){
      const x=(j+.5)*length/count
      if(ice){
        box(x,3.14,s*(half(x)+4.63),.023,roof-3.14,.04,0xa7b0be)
        continue
      }
      // The folded tips curve out of the lit wall above the track.
      const fin=(t:number,d:number)=>at(x+d,3.14+t*(roof-3.14),-4.46+2.56*Math.sin(t*Math.PI*.58)**2)
      const steps=high?8:5
      for(let k=0;k<steps;k++){
        const a=k/steps,b=(k+1)/steps
        for(const d of [-.04,.04]){
          solid.quad(at(x+d,3.14+a*(roof-3.14),-4.68),fin(a,d),fin(b,d),at(x+d,3.14+b*(roof-3.14),-4.68),
            0xe9f3ff,[.54,1.14,1.1,.48])
        }
        solid.quad(fin(a,-.04),fin(b,-.04),fin(b,.04),fin(a,.04),0xfff9ec)
      }
    }
    for(const inset of [1.32,3.5,5.68]){
      box(length/2,5.62,s*(half(length/2)-inset),length,.18,.1,0x525358)
    }
    for(let j=0;j<24;j++){
      const x=(j+.5)*length/24
      const z=s*(half(x)-3.5)
      if((j%2===0&&j>=6&&j<=18)||j===11){
        box(x,3.89,z,.07,1.91,.07,black)
        box(x,3.85,z,.1,.07,2.54,0x747a84)
      }
      if(ice){
        for(const d of [-.68,1.28])box(x,4.58,s*(half(x)-d),.04,roof-4.58,.04,black)
        box(x,4.36,s*(half(x)-.3),length/24-.025,.22,2.6,0xcacdd3)
        solid.quad(at(x-.07,4.35,-.92),at(x+.07,4.35,-.92),at(x+.07,4.35,1.52),at(x-.07,4.35,1.52),0xffffff,[2,2,2,2])
      }else{
        downlight(x,s*(half(x)-1.24))
      }
    }
  }
}
