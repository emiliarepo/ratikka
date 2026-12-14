import {civic,edge,type Fabric,type Plan} from '../civic/fabric.js'

export const anchor={x:5945,z:-950,radius:420}
export const replacedIds:readonly string[]=[]
const copper=0x456b60,shadow=0x243e3c,wood=0xb17e4c,glass=0x66848f
const tower:readonly Plan[]=[[-6.192,-22.915],[-3.789,-23.552],[-2.988,-20.89],[-5.457,-20.13]]

function draw(shell:Fabric,lit:Fabric,detail:boolean){
  function clad(a:Plan,b:Plan,top:number,offset:number){
    const wall=edge(a,b)
    const rows=detail?Math.ceil((top-7.5)/.56):5
    for(let i=0;i<rows;i++){
      const y=7.5+(top-7.5)*i/rows
      wall.panel(shell,0,wall.length,y,7.5+(top-7.5)*(i+1)/rows,
        [copper,0x507469,0x496e64,0x43665e][i%4],offset)
    }
    wall.panel(shell,0,wall.length,top-.16,top,shadow,offset+.04)
    return wall
  }
  const west=clad([-.24,-8.74],[1.71,11.29],23.27,-1.05)
  for(const [d,corner] of [[0,[2.48,-9.15]],[west.length,[4.43,11.01]]] as const){
    const [x,,z]=west.p(d,23.27,-1.05)
    const end=clad([x,z],corner,23.27,d===0?.12:-.12)
    const out=d===0?.16:-.16
    end.panel(lit,.25,end.length-.25,16.3,22.94,glass,out)
    end.panel(shell,.22,end.length-.22,19.7,19.82,wood,out*1.1)
  }
  shell.cap([[-1.285,-8.64],[2.48,-9.15],[4.43,11.01],[.665,11.39]],23.26,shadow)
  for(const start of [.4,17.1]){
    west.panel(shell,start,start+2.55,15.7,23.14,0xb7b9af,-1.12)
    west.panel(lit,start+.15,start+2.4,15.9,22.94,glass,-1.16)
    for(const y of [17.6,20.44])west.panel(shell,start+.12,start+2.43,y,y+.09,wood,-1.2)
  }
  west.panel(lit,3.05,3.96,10.4,20.08,0x355362,-1.14)
  const north=clad([2.48,-9.15],[14.76,-9.52],20.17,.23)
  north.panel(lit,.25,11.96,9,12.35,glass,.28)
  for(let i=0;i<11;i++)north.panel(shell,.23+i*1.16,.33+i*1.16,8.85,12.5,wood,.33)
  const foyer=edge([4.93,-13.8],[31.96,-16.54])
  foyer.panel(lit,.1,26.98,8.35,11.57,0x405e66,.21)
  foyer.panel(shell,0,27,11.58,11.89,copper,.26)
  for(let i=0;i<=18;i++)foyer.panel(shell,i*1.49,i*1.49+.12,8.28,11.6,wood,.29)
  for(let i=0;i<4;i++){
    const side=edge(tower[i],tower[(i+1)%4])
    const w=side.length
    side.panel(shell,0,w,7.08,20.5,copper)
    if(i%2===0)side.panel(shell,0,w,20.5,26.4,copper)
    else{
      side.panel(shell,.12,w-.12,20.5,26.4,shadow,-.22)
      for(let j=0;j<9;j++)side.panel(shell,0,w,20.8+j*.61,20.95+j*.61,wood)
    }
    side.panel(shell,0,w,26.4,26.82,0x769082)
  }
  shell.cap(tower,26.82,shadow)
}

export function createLaajasalo(quality=1){
  return civic('Laajasalon kirkko',anchor.x,anchor.z,1,0,quality,draw)
}
