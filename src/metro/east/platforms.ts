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
      const strip=(a:number,bottom:number,colour:number,intensity:number[])=>b.quad(
        [u,y+a,z],[u,y+a,next],[u,y+bottom,next],[u,y+bottom,z],colour,intensity)
      strip(0,.485,enamel,[light,light+.09,light+.25,light+.21])
      strip(.485,.609,enamel,[light+.21,light+.25,light+.36,light+.32])
      strip(.609,.622,0xffdb68,[light+.12,light+.18,light+.21,light+.26])
    }
  }
  b.box(x+direction*.045,0,mid,.074,.318,d-a,0x47494e)
  b.box(x+direction*.045,2.22,mid,.08,.25,d-a,0xebe6d9)
  b.box(x+direction*.045,2.47,mid,.08,.36,d-a,0xc93320)
  b.box(x+direction*.091,.292,mid,.037,.026,d-a,0x9f9e96)
  b.box(x+direction*.092,2.204,mid,.04,.019,d-a,0x56514c)
  b.box(x+direction*.057,2.83,mid,.092,.057,d-a,0x121418)
  for(const z of [a,d])b.box(x+direction*.055,0,z,.124,2.83,.07,0x686661)
  for(let z=a+.15;z<d;z+=.27){
    const u=x+direction*.068
    b.quad([u,2.887,z],[u,4.147,z],[u,4.147,z+.034],[u,2.887,z+.034],0x171719)
  }
}

function kurviCanopy(b:Batch,start:number,end:number,side:number,half:number){
  const z=(d:number)=>side*(half+d),len=end-start,n=Math.round(len/1.16)
  b.box((start+end)/2,3.636,z(2.42),len,.121,.072,0x414044)
  for(let i=0;i<n;i++){
    const a=start+i*len/n,u=start+(i+1)*len/n,m=(a+u)/2
    const l=.47+.16*Math.cos(i*1.72)
    b.quad([a,3.897,z(.1)],[u,3.897,z(.1)],[u,3.897,z(2.41)],[a,3.897,z(2.41)],0xafa08b,[l,l+.22,l+.35,l+.11])
    b.box(m,3.655,z(2.711),.065,.083,5.225,0x49474a)
    if(i%4===2){
      b.box(m,3.563,z(.931),.268,.091,1.317,0x71706c)
      b.quad([m-.092,3.558,z(.347)],[m-.092,3.558,z(1.515)],
        [m+.092,3.558,z(1.515)],[m+.092,3.558,z(.347)],pale,bright)
    }
  }
  const u=end-.65,d=z(1.8)
  b.box(u,3.51,d,.034,.36,.034,0x99978c)
  b.box(u,3.22,d,.109,.312,.652,0x232326)
  b.box(u,3.247,d,.116,.258,.598,0x07845e)
  b.box(u,3.275,d,.123,.19,.039,pale)
  for(const k of [-1,1]){
    const x=u+.064*k
    for(const dir of [-1,1])b.quad([x,3.48,d],[x,3.377,d+dir*.096],[x,3.346,d+dir*.071],[x,3.424,d],pale,bright)
  }
}

export function kurviEnds(b:Batch,start:number,end:number,half:number,enamel:number,block:Block) {
  kurviReturn(b,start,-1,-half,half,enamel,block)
  kurviReturn(b,end,1,-half,half,enamel,block)
  for(const s of [-1,1]){
    kurviCanopy(b,start,end,s,half)
    const z=s*(half-.9)
    b.box(end+.135,.02,z,.196,2.8,1.33,0x262427)
    b.box(end+.248,.23,z,.032,2.18,1.17,0xece3d0)
    const face=(v:number,y:number,d:number,h:number,c:number,depth:number)=>{
      const x=end+depth
      b.quad([x,y,z+v],[x,y,z+v+d],[x,y+h,z+v+d],[x,y+h,z+v],c)
    }
    face(-.585,.23,1.17,2.18,s<0?0x76a8a2:0xde6d3e,.274)
    for(let i=0;i<16;i++){
      const radius=.27,y=1.77,z0=-.15
      const ray=(j:number):Point=>[end+.283,y+Math.sin(j*Math.PI/8)*radius,z+z0+Math.cos(j*Math.PI/8)*radius]
      b.quad(ray(i),ray(i+1),[end+.283,y,z+z0],[end+.283,y,z+z0],pale)
    }
    for(let i=0;i<12;i++){
      const h=.37+((i*3+5)%7)*.09
      const a=i*.098-.585
      face(a,.23,.097,h,i%2?0x19485b:0x25566b,.285)
      for(let j=0;j<h-.24;j+=.102)face(a+.03,.41+j,.035,.044,pale,.292)
    }
    b.box(end+.206,2.45,z,.144,.045,1.24,pale)
    b.box(end+.205,.12,z,.151,.078,1.24,0x414446)
    if(end-start<14)continue
    const x=(start+end)/2-(end-start)*.02,v=s*(half+.8)
    for(let j=0;j<4;j++)for(let i=0;i<6;i++){
      const u=x-.294+i*.104,h=.857+j*.188
      b.box(u,h,v,.079,.124,.021,[0xd95135,0x368597,0x7d9958,0xe4c951][(i+j)%4])
      b.box(u,h+.106,v,.055,.022,.03,pale)
    }
    b.box(x+.381,.59,v,.12,.199,.039,0x232e35)
    b.box(x+.381,.7,v+s*.024,.087,.054,.014,0x83c8d6)
    b.box(x,.255,v,.716,.172,.028,0x312f30)
    b.box(x,.396,v+s*.024,.716,.026,.057,0x737574)
  }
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
  for(const s of [-1,1]){
    const v=z+s*2.08,u=x-5.401
    sign([u,2.575,v-1.86],[u,2.575,v+1.86],.54,diagram+1)
  }

  // Enamel return at the foot of the bank: route strip, recessed utilities
  // and a framed network panel. Use the existing bilingual sign atlas.
  const box=b.box.bind(b)
  for(const side of [-1,1]){
    const d=side*half*.43
    sign([end+.102,2.50,d+2.17],[end+.102,2.50,d-2.17],.34,0)
    box(end+.089,.947,d,.062,.885,4.52,dark)
    box(end+.125,.986,d,.018,.81,4.44,0x356297)
    sign([end+.15,1.055,d+2.17],[end+.15,1.055,d-2.17],.677,diagram)
    box(end+.13,1.835,d,.104,.042,4.46,pale)
    for(const k of [-1,1])box(end+.147,.94,d+k*2.26,.081,.906,.03,0x9d9b91)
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
  for(const u of [end+1.61,end+2.15,end+4.9,end+7.61,end+8.15,end+11.17]){
    if(u+.21>x-2.2)continue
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
