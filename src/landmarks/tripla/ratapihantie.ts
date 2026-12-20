import {type atelier,noise,PI} from '../asema/atelier.js'
import {sign} from './sign.js'

type Frame=ReturnType<typeof atelier>
const limestone=0xe0dfda,slate=0x323d42,nickel=0xb6b8b2
const streetside=77.3,mid=-91
const sections=[[-141,-89.4],[-70.6,-41]] as const
const skin=77.04,back=75.52

export function eastWallBlocks(u:number,v:number,y:number){
  const inner=v<-137?74:back
  return y>=22.35&&y<30&&u>=inner&&u<=skin&&sections.some(([n,s])=>v>=n&&v<=s)
}

function porthole({panel,ring}:Frame,x:number,y:number,r:number,arched=false){
  const inner=r-.104,stop=arched?PI:2*PI,n=arched?14:22
  ring(x,y,inner,r,-.148,-.206,0xd4d1c5,n,0,stop)
  ring(x,y,inner,inner,-.182,-.148,slate,n,0,stop)
  ring(x,y,0,inner,-.182,-.182,0x858678,n,0,stop)
  if(arched){
    panel(x,2*inner,23.1,y,-.182,0x858678)
    for(const side of [-1,1])panel(x+side*(r-.05),.106,23.1,y,-.148,0xc0bfb4)
    panel(x,.027,23.1,y+inner-.03,-.12,0x555449)
    panel(x+.15,.048,y-.45,y+.085,-.10,0xddd8c6)
  }
}

function lettering(g:Frame,x:number,z:number){
  sign(g,'MALL',x,29.48,z,.61,true)
  sign(g,'TRIPLA',x,28.94,z,.41,true)
}

export function ratapihantie(g:Frame,open=false){
  g.wall(streetside,mid,-PI/2)
  for(const [north,south] of sections){
    const c=mid-(north+south)/2,width=south-north
    g.block(c,width,22.35,30,-.31,back-streetside,0x4f5151,true)
    g.panel(c,width,22.35,30.96,skin-streetside,nickel,'fold')
    for(const end of [mid-north,mid-south]){
      g.face(nickel,[end,22.35,-.31],[end,22.35,-.26],[end,30,-.26],[end,30,-.31])
    }
  }
  for(const x of [3.7,10,16.3,22.6,28.9,35.2,41.5])porthole(g,x,29.55,.86)
  for(const [x,r] of [[12.2,1.19],[23.36,1.31],[28.8,1.31],[36.3,1.16]]){
    porthole(g,x,27,r,x>20&&x<34)
  }
  for(const x of [-43.5,-37,-30.5,-24])porthole(g,x,29.35,.67)
  lettering(g,46.6,-.13)
  g.wall(75.52,-141,PI)
  g.block(.76,1.52,22.35,30,-.024,-4,0x454947,true)
  g.panel(0,3.04,22.35,30.96,.025,nickel,'fold')
  lettering(g,0,.18)
  g.wall(streetside,mid,-PI/2)
  g.panel(0,100,30.96,31.25,.04,limestone)
  g.face(limestone,[-50,30.96,-.3],[-50,30.96,.04],[50,30.96,.04],[50,30.96,-.3])
  g.panel(0,100,31.25,37,.008,limestone)
  const landings=[-18.94,-8.74]
  for(const x of landings){
    g.panel(x,4.14,32.8,36.48,.011,slate)
    for(let i=0;i<4;i++){
      const centre=x+(i-1.5)
      g.panel(centre,.932,32.86,35.56,.014,0x577580,'window',.62,1.35)
      g.panel(centre,.932,35.68,36.38,.014,0x657785,'window')
      g.panel(centre,.932,33.96,34.04,.016,nickel)
    }
    for(const side of [-1,1])g.panel(x+side*.12,.058,33.72,34.26,.017,0xeeeae3)
  }
  for(let i=0;i<32;i++){
    const x=(i-15.5)*3.125
    if(landings.some(c=>Math.abs(c-x)<3.95))continue
    for(const j of [0,1]){
      const y=31.48+j*2.7
      g.panel(x,2.88,y,y+2.56,.076,slate)
      g.panel(x,2.72,y+.09,y+2.46,.126,j?0x53646d:0x39464d,'window',.7,1.05)
      g.panel(x,.047,y+.09,y+2.46,.17,0x707575)
    }
  }
  g.wall((59.9+streetside)/2,-141,PI)
  if(open)g.panel(-4.65,8.1,30.06,37,.016,limestone)
  else g.panel(0,17.4,30.06,37,.016,limestone)
  for(let i=-2;i<=(open?-1:2);i++){
    g.panel(i*3.48,3.04,31.47,36.73,.085,slate)
    g.panel(i*3.48,2.88,31.58,36.64,.14,0x485a65,'window',.66,1)
  }
}

// The office has one continuous copper reveal, four storeys tall. Leave a
// real opening in the street wall so the return hides the glass at a rake.
export function officeShell(g:Frame){
  const l=59.9,r=streetside,n=-141,s=-41
  g.wall(0,0)
  g.face(limestone,[l,37,s],[r,37,s],[r,78,s],[l,78,s])
  g.face(limestone,[r,37,n],[l,37,n],[l,78,n],[r,78,n])
  g.face(limestone,[l,37,n],[l,37,s],[l,78,s],[l,78,n])
  g.face(limestone,[l,78,s],[r,78,s],[r,78,n],[l,78,n])
  g.wall(r,mid,-PI/2)
  const pitch=100/32,step=40.68/11
  const west=-6*pitch,east=2*pitch,b=37+3*step,t=b+4*step
  const depth=-1.98
  g.panel(0,100,37,b,0,limestone)
  g.panel(0,100,t,78,0,limestone)
  g.panel((west-50)/2,west+50,b,t,0,limestone)
  g.panel((east+50)/2,50-east,b,t,0,limestone)
  g.face(0x9c523d,[west,b,depth],[west,b,0],[west,t,0],[west,t,depth])
  g.face(0x81402d,[east,b,0],[east,b,depth],[east,t,depth],[east,t,0])
  g.face(0x612f23,[west,t,depth],[east,t,depth],[east,t,0],[west,t,0])
  g.face(0xbb6b50,[west,b,0],[east,b,0],[east,b,depth],[west,b,depth])
  g.panel((west+east)/2,east-west,b,t,depth,slate)
  for(let i=0;i<16;i++)for(let j=0;j<4;j++){
    const x=west+(i+.5)*pitch/2,y=b+j*step
    g.panel(x,pitch/2-.078,y+.062,y+step-.041,depth+.065,0x799aa8,'window',.65,1.09)
  }
  for(let i=0;i<32;i++)for(let j=0;j<11;j++){
    if(i>=10&&i<18&&j>=3&&j<7)continue
    officeBay(g,(i-15.5)*pitch,pitch,j,i+37*j)
  }
}

export function officeBay(g:Frame,x:number,pitch:number,j:number,seed:number){
  const y=37+j*40.68/11
  const tint=noise(seed*43+4)
  const glass=tint>.93?0xa9bbc2:tint>.64?0x93afc0:tint>.19?0x7d9bb3:0x64879e
  g.panel(x,pitch-.37,y+.2,y+3.46,.055,0x343d42)
  g.panel(x,pitch-.51,y+.4,y+3.39,.123,glass,'window',.8,1.07)
}
