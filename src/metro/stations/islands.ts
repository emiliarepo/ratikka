import type {Batch,Point,stationFrame} from './frame.js'

export type Island='ice'|'sea'
export const islandRoof=5.8

export function islandCeiling(theme:Island,{half,length}:ReturnType<typeof stationFrame>,solid:Batch,rock:Batch,high:boolean){
  const ice=theme==='ice',black=0x20232b,roof=islandRoof
  const box=solid.box.bind(solid)
  const sides=[-1,1]
  function pendant(x:number,z:number,y:number,r:number){
    const large=r>.5,n=large?(high?32:20):(high?8:6)
    const rim=(j:number,h:number,radius:number):Point=>[x+radius*Math.cos(j*2*Math.PI/n),h,z+radius*Math.sin(j*2*Math.PI/n)]
    const top=large?roof:y+.24
    for(let i=0;i<n;i++){
      const a=rim(i,y,r),b=rim(i+1,y,r)
      const upper=ice?r*.38:r
      solid.quad(a,b,rim(i+1,top,upper),rim(i,top,upper),black)
      if(large)solid.quad(a,b,rim(i+1,y,r-.1),rim(i,y,r-.1),0x9ca5ab)
    }
    const lens=large?r-.1:r
    for(let i=0;i<n/2;i++)solid.quad(rim(i,y,lens),rim(i+1,y,lens),rim(-i-1,y,lens),rim(-i,y,lens),
      ice?0xfff1d7:0xf3faff,[2,2,2,2])
    if(!large)box(x,top,z,.025,roof-top,.025,black)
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
      const fin=(t:number,d:number)=>at(x+d,3.14+t*(roof-3.14),-4.46+.59*Math.sin(t*Math.PI*.72)**2)
      const steps=high?6:3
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
        for(let i=0;i<7;i++){
          const phase=j*17+i*5+s*2
          pendant(x+1.53*Math.sin(phase*7),s*(.45+i*.89+.24*Math.sin(phase)),4.52+.49*Math.cos(phase*3),.15)
        }
      }else{
        if(j%4===1)pendant(x,z,5.28,1.21)
        for(const d of [1.24,5.68])pendant(x,s*(half(x)-d),4.97,.13)
      }
    }
  }
}
