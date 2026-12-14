import {civic,edge,type Fabric} from '../civic/fabric.js'

export const anchor={x:-1313,z:-2215,radius:430}
export const replacedIds:readonly string[]=[]
const faces=[
  [-1321.44,-2208.63,26.17],[-1319.83,-2209.96,25.89],
  [-1318.2,-2211.27,25.66],[-1316.54,-2212.54,25.16],
  [-1314.86,-2213.79,24.66],[-1313.16,-2215,24.15],
  [-1311.44,-2216.19,23.63],[-1309.7,-2217.34,23.1],
  [-1307.94,-2218.46,22.58],[-1306.15,-2219.55,22.09],
  [-1304.35,-2220.6,21.61]
] as const
const sill=13.22
const frame=0x9ca5a5,concrete=0xb2aaa0,backing=0x33444b

function draw(shell:Fabric,lit:Fabric,detail:boolean){
  for(let i=1;i<faces.length;i++){
    const [x,z,y]=faces[i-1],[X,Z,Y]=faces[i]
    const strip=edge([x-anchor.x,z-anchor.z],[X-anchor.x,Z-anchor.z])
    const l=.032,r=strip.length-.032
    function band(m:Fabric,a:number,b:number,y0:number,y1:number,h0:number,h1:number,color:number,d:number){
      m.quad(strip.p(a,y0,d),strip.p(b,y1,d),strip.p(b,h1,d),strip.p(a,h0,d),color)
    }
    const crown=y-.27,crownR=Y-.27
    // Bridge the facade segmentation behind the glazed bays, not the pavement below.
    band(shell,-.021,strip.length+.021,sill,sill,crown,crownR,backing,.057)
    band(shell,l,r,crown-.52,crownR-.52,crown,crownR,concrete,.112)
    strip.panel(lit,l,r,sill+.16,sill+2.42,i%3===0?0x434d52:0x4c676d,.088)
    band(lit,l,r,sill+2.61,sill+2.61,crown-.49,crownR-.49,i%4===0?0x506671:0x587480,.088)
    strip.panel(shell,l,r,sill+2.40,sill+2.625,frame,.119)
    band(shell,l,l+.072,sill,sill,crown-.42,crown-.42,frame,.121)
    if(detail){
      const m=(l+r)/2
      band(shell,m-.021,m+.021,sill+.13,sill+.13,(crown+crownR)/2-.46,(crown+crownR)/2-.46,frame,.12)
      strip.panel(shell,l+.11,r-.11,sill+1.06,sill+1.11,0x829394,.12)
    }
  }
}

export function createJaahalli(quality=1){
  return civic('Helsingin jäähalli · pohjoisjulkisivu',anchor.x,anchor.z,1,0,quality,draw)
}
