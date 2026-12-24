import {letters} from './letters.js'
import {PI,cos,sin,sqrt,stone,light,shade,plinth,brass,bronze,ink,copper,edge,seam,cream,noise,type atelier,type Point3,type LoftSlice} from './atelier.js'
import type {clocks} from './clock.js'
import {bearers} from './bearers.js'
import {frontOpenings,hallBacking,openBays,porch,railFrontage} from './hall-frontage.js'
import {doorRow} from './door-leaf.js'
import type {Opening} from './atelier.js'

/** Two rows of doors, one to the street and one to the hall, with posts and a lintel between them. */
function mainDoors({face,block}:ReturnType<typeof atelier>,back:number){
  const {bay,leafHalf:half,floor,head}=railFrontage,front=back+.37
  doorRow((colour,...corners)=>face(colour,...corners),{middle:0,pitch:bay,half,low:floor,high:head},openBays,front,1,true)
  const x=(i:number)=>i*bay,post=(bay-2*half)
  for(let i=-2;i<=3;i++){
    const at=i===-2?x(-2)-half-post/4:i===3?x(2)+half+post/4:x(i)-bay/2,w=i===-2||i===3?post/2:post
    block(at,w,floor,head+.02,front+.08,HALL_WALL,0x2c2019)
  }
  block(0,5*bay,head,head+.45,front+.06,HALL_WALL,bronze)
}
/** The wall of the hall behind the doors stands here in the frame of the façade. */
const HALL_WALL=-1.74

// Fanlight over a broad bronze marquee. Each vertical stops at the actual
// arch, and a stepped return separates the stone voussoirs from the glazing.
export function portal(g: ReturnType<typeof atelier>,clock: Pick<ReturnType<typeof clocks>,'dial'>,main=false,open:boolean|readonly Opening[]=false){
  const {face,panel,pierced,block,ring,loft,bar}=g
  /** Leaves that stand open. The others are closed for good. */
  const openings=Array.isArray(open)?open as readonly Opening[]:[]
  const r=main?6.24:5.7,y=main?12.75:10.72,w=main?10.92:8.56
  const z=main?1.14:0,back=z-2.37,top=main?24.28:21.94
  const arch=(a: number,b: number,t: number,u: number,c: number)=>ring(0,y,a,b,z+t,z+u,c,48,0,PI)
  const n=main?23:19,dx=2*r/n
  const crown=(x: number)=>y+sqrt(Math.max(0,r*r-x*x))
  const sill=main?7.53:7.08,glassBase=sill+.26
  const shadeAtBase=.36+(1.05-.36)*(glassBase-3.35)/(y-3.35)
  panel(0,r*2,glassBase,y,back,0x547381,'warm',shadeAtBase,1.05)
  ring(0,y,0,r,back,back,0x7196a1,40,0,PI,'warm')
  for(let j=1;j<n;j++){
    const x=-r+j*dx,h=crown(x),strong=j%2===0
    block(x,strong?.128:.084,7.99,h,back+.19,back,bronze)
    panel(x,strong?.068:.041,8,h,back+.21,brass)
    for(let k=9.18;k<h-.32;k+=1.13)panel(x,.198,k,k+.205,back+.24,cream)
  }
  for(let h=8.06;h<y+r;h+=1.13){
    const length=h<y?2*r:2*sqrt(r*r-(h-y)**2)
    panel(0,length,h,h+.127,back+.225,brass)
    panel(0,length,h+.128,h+.18,back+.225,bronze)
  }
  // Suspended lights visible through, and partly obscured by, the lattice.
  for(let j=-3;j<=3;j++){
    const x=j*1.59,h=main?12.68+(3-Math.abs(j))*.54:10.91+(3-Math.abs(j))*.41
    panel(x,.043,h,crown(x)-.27,back+.036,bronze)
    ring(x,h,0,.19,back+.044,back+.044,cream,12,0,2*PI,'opal')
    panel(x,.32,h+.12,h+.22,back+.046,brass)
  }
  if(main){
    // It hangs high enough to be seen over the letters from the square.
    block(0,2.38,10.17,12.51,back+.31,back,brass)
    panel(0,2.12,10.3,12.38,back+.33,bronze)
    clock.dial(0,11.34,back+.51,.874)
  }
  if(main&&open)hallBacking(g,r,1.5,8,back+.27,ink)
  else pierced(-r,r,1.5,8,back+.27,ink,openings)
  // One stone landing before the doors. The square rises almost to it, so more steps would lie half under the paving.
  // Its front reaches into the ground. Further in it is thin, because the stairs to the Metro run below it.
  const landing=main?4.15:porch.floor,edgeAt=main?3.14:1.55
  block(0,2*r+.24,landing-.19,landing,edgeAt,back-.2,shade)
  block(0,2*r+.24,3.2,landing-.19,edgeAt,edgeAt-1.2,shade)
  if(main&&open)mainDoors(g,back)
  else for(const s of [-1,1]){
    const x=s*5.73
    panel(x,.79,4.14,7.23,back+.31,bronze)
    for(let i=-1;i<=1;i++)panel(x+i*.226,.137,4.28,7.04,back+.37,cream,'dim')
  }
  const leaves=main&&open?[]:[-4.30,-2.15,0,2.15,4.30].filter(x=>openings.every(o=>Math.abs(o[0]-x)>1))
  for(const x of leaves){
    block(x,2.04,3.6,sill,back+.37,back+.26,0x8e532e)
    for(const s of [-1,1]){
      const a=x+s*.48
      panel(a,.77,4.2,sill-.28,back+.41,brass)
      panel(a,.68,4.27,sill-.37,back+.43,0x754a31)
      for(const h of [4.85,5.86])panel(a,.76,h,h+.1,back+.46,bronze)
      for(const h of [4.69,5.49,6.46]){
        ring(a,h,0,.25,back+.498,back+.498,brass,8)
        ring(a,h,0,.211,back+.505,back+.505,bronze,8)
        ring(a,h,0,.172,back+.52,back+.52,0x516575,8,0,2*PI,'warm')
      }
      block(x+s*.16,.046,4.84,5.65,back+.57,back+.42,cream)
    }
  }
  for(const [x,half,floor,head] of openings){
    block(x,2*half+.19,head,sill,back+.37,back+.26,bronze)
    // Leaves open inward against their genuine jambs, with the same
    // bronze/wood palette and not an opaque quad detached from the arch.
    for(const side of [-1,1]){
      const jamb=x+side*(half+.025),z0=back+.19,z1=z0-.68
      block(jamb,.087,floor+.01,head+.01,back+.46,z0,bronze)
      face(0x704831,[jamb,floor+.02,z0],[jamb,floor+.02,z1],[jamb,head-.02,z1],[jamb,head-.02,z0])
      for(const h of [.74,1.48,2.21].map(d=>floor+d)){
        face(0x516575,[jamb+side*.013,h,z0-.16],[jamb+side*.013,h,z1+.14],
          [jamb+side*.013,h+.28,z1+.14],[jamb+side*.013,h+.28,z0-.16],'warm')
      }
    }
  }
  arch(r,r,-2.36,-.62,shade)
  arch(r,r+.46,-.62,-.09,stone)
  const outer=main?w-1.08:w
  for(let j=0;j<40;j++){
    const a=PI*j/40,b=PI*(j+1)/40
    const p=(angle: number,k: number): Point3=>[k*cos(angle),y+k*sin(angle),z-.09,.88+.19*noise(j)]
    face(stone,p(a,r+.46),p(a,outer),p(b,outer),p(b,r+.46))
    if(!main)face(stone,p(a,w),[w*cos(a),top,z-.09],[w*cos(b),top,z-.09],p(b,w))
    else{
      const k=(a+b)*.5
      face(0x865f56,p(a,r+.46),[outer*cos(a),y+outer*sin(a),z-.067],
        [outer*cos(a+.002),y+outer*sin(a+.002),z-.067],p(a+.002,r+.46))
      if(j%4===0)bar((r+.61)*cos(k),y+(r+.61)*sin(k),(outer-.14)*cos(k),y+(outer-.14)*sin(k),.035,z-.063,light)
    }
  }
  for(const s of [-1,1]){
    const a=s*(w+r)/2
    block(a,w-r,1.5,y,z-.09,back-.08,stone,true)
    for(let j=0;j<15;j++)panel(a,w-r,4.43+j*.55,4.45+j*.55,z-.065,shade)
    block(s*(r+.18),.36,3.45,y,z-.027,z-.09,light)
    // The first return is already the front of the stone pier.
    if(main)for(let j=1;j<5;j++){
      const x=s*(outer+j*.217+.108),front=z+j*.22-.09
      block(x,.215,5.33,y,front,z-.17,light)
      block(x,.215,1.5,5.33,front+.03,z-.17,plinth)
    }
  }
  if(main){
    for(let j=0;j<5;j++){
      const radius=outer+j*.217
      arch(radius,radius+.217,j*.22-.09,j*.22-.09,light)
      arch(radius+.217,radius+.217,j*.22-.09,j*.22+.13,shade)
    }
    arch(w,w+.42,1.04,1.04,copper)
    arch(w+.42,w+.42,1.04,-3.1,seam)
    arch(w+.39,w+.51,1.08,1.08,edge)
    for(let j=0;j<=16;j++){
      const a=j*PI/16
      bar(w*cos(a),y+w*sin(a),(w+.68)*cos(a),y+(w+.68)*sin(a),.105,z+1.12,seam)
    }
    block(0,.082,24,30.23,-.27,-.37,edge,true)
    face(0xf4f3e8,[0,30,-.31],[2.65,29.61,-.94],[2.65,28,-.94],[0,28.39,-.31])
    face(0x275282,[0,29.42,-.27],[2.65,29.03,-.9],[2.65,28.59,-.9],[0,28.98,-.27])
    face(0x275282,[.72,29.9,-.44],[1.14,29.84,-.54],[1.14,28.21,-.54],[.72,28.27,-.44])
  }else{
    block(0,w*2+.36,top-.46,top+.05,z+.19,-2,copper)
    block(0,w*2+.49,top,top+.23,z+.27,-2,edge)
    for(let j=0;j<10;j++)panel(0,w*2,13.3+j*.78,13.324+j*.78,z-.056,shade)
  }

  for(const s of [-1,1]){
    const x=s*(main?15.06:11.05),width=main?6.86:4.96,t=main?2.54:1.75,h=main?16.42:15.32
    // The passage to exit L of the Metro runs under the main front, so its foundations end above it.
    const base=main?railFrontage.lobby.roof:1.48
    // Behind the open west doors the shopping passage turns where this tower would end.
    block(x,width,base,h,t,Array.isArray(open)?-10:-14,stone,true)
    block(x,width+.17,base+.04,5.33,t+.09,-.5,plinth)
    for(let j=-4;j<=4;j++){
      const a=x+j*width/10
      block(a,.23,5.3,h,t+.18,t-.06,shade)
      panel(a,.15,5.33,h,t+.2,light)
    }
    for(let j=0;j<18;j++)panel(x,width,5.81+j*.58,5.835+j*.58,t+.033,shade)
    block(x,width+.27,h-.23,h+.09,t+.37,-4,seam,true)
    const cap=(a: number,b: number,c: number): LoftSlice=>[x,a,t-2.36,b*width,c]
    loft([cap(h,.552,3.13),cap(h+.43,.552,3.13),cap(h+1.83,.48,2.88),cap(h+2.34,0,0)],copper,8)
    loft([cap(h+.41,.565,3.2),cap(h+.54,.565,3.2)],edge,8)
    for(let j=-1;j<=1;j++){
      panel(x+j*width*.225,width*.18,h+.62,h+1.49,t+.39,seam)
      panel(x+j*width*.225,width*.15,h+.67,h+1.43,t+.4,copper)
    }
    if(main)for(const d of [-1,1])bearers(g,x+d*1.41)
  }
  const depth=main?5.68:4.27
  // They stand at the front edge, which would hide their feet from the street if they were further back.
  letters(g,main?18.4:15.9,sill+.3,depth-.1)
  block(0,w*2+.51,sill-.39,sill+.16,depth,back,copper,true)
  block(0,w*2+.73,sill+.12,sill+.26,depth+.07,back,seam,true)
  block(0,w*2+.54,sill-.44,sill-.32,depth+.04,back,edge,true)
  for(let j=-27;j<=27;j++)panel(j*w/27,.044,sill-.29,sill+.13,depth+.035,seam)
  for(let i=-5;i<=5;i++){
    block(i*1.91,.083,sill-.58,sill-.41,depth-.08,back,bronze)
    for(let k=0;k<3;k++)loft([[i*1.91,sill-.61,k*1.6,.1],[i*1.91,sill-.45,k*1.6,.14]],cream,6,'opal')
  }
}
