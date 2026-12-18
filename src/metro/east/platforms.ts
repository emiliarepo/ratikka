import {arrivalBoards} from '../stations/wayfinding.js'
import type { Batch, Point } from '../stations/frame.js'

type Block=(x:number,z:number,radius:number)=>void
type Sign=(a:Point,b:Point,h:number,row:number)=>void
const pale=0xfff8e6, bright=[1.6,1.6,1.6,1.6], dark=0x32363c

// Hakaniemi: double-sided information spine with a curved, ash slatted
// bench returning around each end. Keep the stair approaches open.
export function hakaniemiSeating(b:Batch,x:number,high:boolean,block:Block,sign:Sign,diagram:number) {
  const box=b.box.bind(b)
  for(const d of [-1.47,-.74,0,.74,1.47])block(x+d,0,.74)
  box(x,0,0,2.89,.41,.69,dark)
  box(x,.34,0,2.95,.072,1.22,0x646764)
  box(x,.42,0,2.86,2.06,.4,0x393e47)
  box(x,2.48,0,2.98,.09,.48,dark)
  const slats=high?7:4, width=.505/slats
  for(const s of [-1,1]){
    sign([x-s*1.35,1.88,s*.21],[x+s*1.35,1.88,s*.21],.52,0)
    sign([x-s*1.35,.96,s*.21],[x+s*1.35,.96,s*.21],.85,diagram)
    box(x,.9,s*.219,2.72,.035,.056,pale)
    box(x,2.4,s*.219,2.72,.024,.056,pale)
    for(let i=0;i<slats;i++){
      const r=.21+width*i, R=r+.86*width
      const oak=i%2?0xc38b51:0xc99662
      box(x,.411,s*(r+R)/2,2.9,.055,R-r,oak)
      const n=high?13:7
      for(let j=0;j<n;j++){
        const point=(k:number,r:number,y:number):Point=>[x+s*(1.45+Math.sin(k*Math.PI/n)*r),y,Math.cos(k*Math.PI/n)*r]
        b.quad(point(j,r,.466),point(j,R,.466),point(j+1,R,.466),point(j+1,r,.466),oak)
        if(i===slats-1)b.quad(point(j,R,.411),point(j,R,.466),point(j+1,R,.466),point(j+1,R,.411),
          oak,[.45,.93,.87,.4])
        if(!i)b.quad(point(j,.38,.01),point(j,.38,.45),point(j+1,.38,.45),point(j+1,.38,.01),dark)
      }
    }
    for(let i=0;i<4;i++)box(x,.52+.077*i,s*.225,2.82,.064,.046,0xbb8657)
    box(x+s*1.17,.43,0,.042,.216,1.05,0x9ca3a6)
  }
}

function kurviReturn(b:Batch,x:number,direction:number,a:number,d:number,enamel:number,block?:Block){
  const count=Math.ceil((d-a)/1.67),span=(d-a)/count,mid=(a+d)/2
  for(let i=0;i<count;i++){
    const z=a+i*span+.011,next=z+span-.022
    if(block)for(const edge of [z+.4,next-.4])block(x-direction*.44,edge,.69)
    for(let row=0;row<3;row++){
      const y=.32+row*.635,u=x+direction*.055
      const light=.56+.07*row+.11*Math.cos(mid+3*i)
      b.quad([u,y,z],[u,y,next],[u,y+.622,next],[u,y+.622,z],enamel,[light,light+.1,light+.31,light+.25])
    }
  }
  b.box(x+direction*.045,0,mid,.074,.318,d-a,0x47494e)
  b.box(x+direction*.045,2.22,mid,.08,.25,d-a,0xebe6d9)
  b.box(x+direction*.045,2.47,mid,.08,.36,d-a,0xc93320)
  for(const z of [a,d])b.box(x+direction*.055,0,z,.124,2.83,.07,0x686661)
}

export function kurviEnds(b:Batch,start:number,end:number,half:number,enamel:number,block:Block) {
  kurviReturn(b,start,-1,-half,half,enamel,block)
  kurviReturn(b,end,1,-half,half,enamel,block)
}

export function kurviAbutment(b:Batch,sign:Sign,x:number,a:number,d:number,enamel:number,exit:number){
  const mid=(a+d)/2
  b.box(x+.04,0,mid,.08,4.18,d-a,0x252326)
  kurviReturn(b,x,-1,a,d,enamel)
  sign([x-.101,2.475,mid-2.67],[x-.101,2.475,mid+2.67],.35,0)
  sign([x-.101,2.221,mid-1.44],[x-.101,2.221,mid+1.44],.246,exit)
  const cabinet=mid-Math.sign(mid)*1.95
  b.box(x-.09,.81,cabinet,.038,1.35,2.4,0x242528)
  for(const k of [-1,1]){
    b.box(x-.123,.835,cabinet+k*.58,.068,1.3,1.14,0x7d8487)
    b.box(x-.162,1.4,cabinet+k*.107,.015,.21,.036,0xe0e0d9)
  }
  b.box(x-.164,1.64,cabinet+.75,.01,.30,.253,0xb42b22)
  b.box(x-.17,1.723,cabinet+.75,.01,.13,.051,0xf5ebca)
}

// The bank lands at the east end facing west: the eastbound aisle
// is on the left. Keep the apron fully open and all fittings on the wall.
export function kurviLanding(b:Batch,sign:Sign,diagram:number,end:number,half:number,landing:Point){
  const [x,,z]=landing
  arrivalBoards(b,sign,diagram,x-5.3,z,-1)

  // Enamel return at the foot of the bank: route strip, recessed utilities
  // and a framed network panel. Use the existing bilingual sign atlas.
  const box=b.box.bind(b)
  for(const side of [-1,1]){
    const d=side*half*.43
    sign([end+.102,2.50,d+2.17],[end+.102,2.50,d-2.17],.34,0)
    box(end+.089,.67,d,.062,1.52,3.98,dark)
    box(end+.125,.711,d,.018,1.43,3.88,0x356297)
    sign([end+.15,.89,d+1.80],[end+.15,.89,d-1.80],1.09,diagram)
    box(end+.13,2.13,d,.104,.052,3.87,pale)
    const cabinet=side*half*.77
    box(end+.085,.84,cabinet,.06,1.35,2.13,dark)
    for(const k of [-1,1]){
      box(end+.122,.885,cabinet+k*.517,.022,1.265,.998,0x7d8487)
      box(end+.145,1.39,cabinet+k*.104,.034,.21,.036,0xb7bdbe)
    }
    box(end+.14,1.69,cabinet-.65,.01,.31,.257,0xb42b22)
    box(end+.14,1.54,cabinet+.61,.01,.16,.157,0xebecdf)
  }
  // Granite inlays lead across the apron, ending before the existing
  // platform-edge stripes. No additional colliders or raised geometry.
  for(const u of [end+2.39,end+5.73,end+8.94]){
    const v=u+.21
    b.quad([u,.004,-half],[v,.004,-half],[v,.004,half],[u,.004,half],0x68676a)
  }
}

// REDI: rail-side suspended metal screen and warm tube, with the clear
// skylight and a row of shallow pendant lights over each waiting aisle.
export function rediLight(b:Batch,v:(d:number)=>number,high:boolean) {
  const count=high?32:14
  const w=3.46/count
  for(let i=0;i<count;i++){
    const z=v(-3.59+(i+.5)*w)
    b.quad([-77,17.05,z-w*.375],[20,17.05,z-w*.375],[20,17.05,z+w*.375],[-77,17.05,z+w*.375],0x64676a)
  }
  for(const d of [-.22,-3.55])b.box(-28.5,17.04,v(d),97,.21,.084,dark)
  for(let j=0;j<16;j++){
    const x=-74+6*j,z=v(3.43)
    b.box(x,17.03,v(-1.85),.07,.082,3.54,0x4c5256)
    b.box(x,16.988,v(-.4),5.87,.065,.13,dark)
    b.quad([x-2.85,16.985,v(-.45)],[x+2.85,16.985,v(-.45)],
      [x+2.85,16.985,v(-.35)],[x-2.85,16.985,v(-.35)],pale,bright)
    if(Math.min(...[-55,-24.5,4].map(d=>Math.abs(x-d)))<.7)continue
    b.box(x,16.57,z,.043,1.27,.043,dark)
    const n=high?12:6
    const point=(i:number,r:number,y:number):Point=>[x+Math.cos(i*2*Math.PI/n)*r,y,z+Math.sin(i*2*Math.PI/n)*r]
    for(let i=0;i<n;i++){
      b.quad(point(i,.17,16.53),point(i+1,.17,16.53),point(i+1,.32,16.72),point(i,.32,16.72),
        0x827f7b,[.61,.71,.99,.96])
      b.quad(point(i,.165,16.526),point(i+1,.165,16.526),[x,16.525,z],[x,16.525,z],pale,bright)
    }
  }
}

// Kulosaari: patterned suspended screen under the central spine. The two
// translucent wings stay over the tracks, not over the entire island.
export function kulosaariSoffit(b:Batch,west:number,east:number,high:boolean) {
  const mid=(east+west)/2,len=east-west
  const count=high?25:13
  for(const side of [-1,1]) {
    const w=2.15/count
    for(let i=0;i<count;i++){
      const z=i*w*side, z1=z+w*.76*side
      b.quad([west,3.52,z],[east,3.52,z],[east,3.52,z1],[west,3.52,z1],i%5===1?0x878683:0x72716d)
    }
    for(let x=west;x<east;x+=2){
      b.box(x,3.504,side*1.07,.042,.025,2.13,dark)
      if((x-west)%4===0){
        const z=side*1.15
        b.box(x+2,3.476,z,3.68,.04,.135,0xadb3b7)
        b.quad([x+.2,3.47,z-.053],[x+3.8,3.47,z-.053],[x+3.8,3.47,z+.053],[x+.2,3.47,z+.053],pale,bright)
      }
    }
    b.box(mid,3.436,side*2.17,len,.448,.069,0x424649)
  }
}
