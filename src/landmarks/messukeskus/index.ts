import {civic,edge,type Fabric,type Plan} from '../civic/fabric.js'

export const anchor={x:-502,z:-3552,radius:420}
export const replacedIds:readonly string[]=[]
const faces:readonly Plan[]=[
  [-509.83,-3556.59],[-505.98,-3554.2],[-498.97,-3549.85],[-496.46,-3548.30]
]
const threshold=16.24
const steel=0x9ca5aa,carbon=0x242a31,nightGlass=0x536d78

// Trace the surveyed hall face rather than covering the full expo complex or its plaza.
function draw(shell:Fabric,lit:Fabric,detail:boolean){
  for(let i=1;i<faces.length;i++){
    const [a,b]=[faces[i-1],faces[i]].map(([x,z])=>[x-anchor.x,z-anchor.z] as const)
    const span=edge(b,a)
    const panel=(m:Fabric,l:number,r:number,y:number,Y:number,color:number,d=.08)=>
      span.panel(m,l,r,y,Y,color,d)
    panel(shell,.045,span.length-.045,threshold,threshold+5.88,carbon,.041)
    const bays=Math.ceil(span.length/1.26),width=span.length/bays
    for(let n=0;n<bays;n++){
      const l=n*width+.064,r=(n+1)*width-.064
      panel(lit,l,r,threshold+.17,threshold+2.42,n%4===2?0x40525c:nightGlass)
      panel(lit,l,r,threshold+2.57,threshold+4.54,n%4===1?0x60818b:0x455b67)
      panel(shell,l-.038,l+.038,threshold+.12,threshold+4.58,steel,.108)
      if(detail){
        panel(shell,r-.14,r-.096,threshold+1.01,threshold+1.42,steel,.134)
        panel(shell,l+.11,r-.11,threshold+1.16,threshold+1.21,0x849ca3,.11)
      }
    }
    for(const y of [threshold+.06,threshold+2.48,threshold+4.6])
      panel(shell,.065,span.length-.065,y,y+.072,steel,.12)
    panel(shell,.08,span.length-.08,threshold+4.73,threshold+5.74,0x303743,.095)
    // The operator's entrance reference uses restrained amber wayfinding accents.
    if(i===2)panel(shell,span.length*.18,span.length*.82,threshold+5.01,threshold+5.105,0xcdb94e,.129)
  }
}

export function createMessukeskus(quality=1){
  return civic('Messukeskus · eteläinen sisäänkäynti',anchor.x,anchor.z,1,0,quality,draw)
}
