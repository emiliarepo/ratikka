import {xyz,type LinePose,type Point} from '../../render/mesh.js'
import {glowing,type StationBatch} from './station-batch.js'

// The wooden station house of 1903 beside track 4. Its outline is the one of the building register (b754608).
// Windows, roofs and colours follow photographs on Wikimedia Commons. Heights come from their perspective.
const beige=0xcbbfae,batten=0xbdb09e,white=0xe9e4d9,pane=0x37444d,tile=0xa8452f,brick=0x93503c,metal=0xa3afb4,seam=0x8f9ca2,soffit=0x9a8f7f
/** Metres above the ground: the eaves, the ridge, and the band between the storeys. */
const EAVES=7.5,RIDGE=10.9,BAND=4.15
const [R0,R1,S0,S1]=[-26.85,-15.5,-65.3,-45.15]

type Side='track'|'street'|'south'|'north'
type Box=readonly [r0:number,r1:number,s0:number,s1:number]

/** `p` stands on the ground at the middle of the station, along the railway to the north-west. */
export function woodenHouse(p:LinePose,m:StationBatch){
  const at=(r:number,h:number,s:number):Point=>xyz(p,r,h,s)
  /** A flat block on one side of a box, so far along it, and how far it stands out. */
  const on=([r0,r1,s0,s1]:Box,side:Side,along:number,h:number,wide:number,high:number,out:number,colour:number)=>{
    if(side==='track'||side==='street')m.axis(p,side==='track'?r1+out/2:r0-out/2,h,s0+along,out,high,wide,colour)
    else m.axis(p,r0+along,h,side==='north'?s1+out/2:s0-out/2,wide,high,out,colour)
  }
  const window=(box:Box,side:Side,along:number,low:number,wide:number,high:number,rows=4)=>{
    on(box,side,along,low+high/2,wide+.24,high+.24,.07,white)
    on(box,side,along,low+high/2,wide,high,.085,pane)
    on(box,side,along,low+high/2,.05,high,.105,white)
    for(let i=1;i<rows;i++)on(box,side,along,low+high*i/rows,wide,.035,.1,white)
    on(box,side,along,low-.14,wide+.36,.07,.16,white)
  }
  const door=(box:Box,side:Side,along:number)=>{
    on(box,side,along,1.45,1.3,2.5,.07,white)
    on(box,side,along,1.35,1.06,2.2,.09,0x6d7568)
    on(box,side,along,1.95,.7,.7,.11,pane)
  }
  /** Boards that stand upright, with a white post at every corner. */
  const walls=(box:Box,high:number,posts:readonly number[]=[])=>{
    const [r0,r1,s0,s1]=box
    for(const r of [r0+.1,r1-.1])m.solid.axis(p,r,(high-.6)/2,(s0+s1)/2,.2,high+.6,s1-s0,beige)
    for(const s of [s0+.1,s1-.1])m.solid.axis(p,(r0+r1)/2,(high-.6)/2,s,r1-r0,high+.6,.2,beige)
    for(const side of ['track','street','south','north'] as const){
      const long=side==='track'||side==='street',l=long?s1-s0:r1-r0,n=Math.round(l/.5)
      for(let i=1;i<n;i++)on(box,side,l*i/n,high/2+.2,.06,high-.4,.03,batten)
      for(const along of [.17,l-.17,...long?posts:[]])on(box,side,along,high/2,.34,high,.055,white)
      on(box,side,l/2,.2,l,.5,.06,0x8b8a84)
    }
  }
  /** A hipped roof over a box, which reaches out all round. */
  const hip=([r0,r1,s0,s1]:Box,out:number,low:number,high:number,colour:number,line:number)=>{
    const [a,b,c,d]=[r0-out,r1+out,s0-out,s1+out],mid=(a+b)/2,half=Math.min((b-a)/2,(d-c)/2-.4),e=[at(mid,high,c+half),at(mid,high,d-half)] as const
    const corners=[at(a,low,c),at(b,low,c),at(b,low,d),at(a,low,d)] as const
    m.quad(corners[0],corners[1],e[0],e[0],colour);m.quad(corners[2],corners[3],e[1],e[1],colour)
    m.quad(corners[1],corners[2],e[1],e[0],colour);m.quad(corners[3],corners[0],e[0],e[1],colour)
    const under=[at(a,low-.05,c),at(b,low-.05,c),at(b,low-.05,d),at(a,low-.05,d)] as const
    m.quad(...under,soffit)
    for(let i=0;i<4;i++)m.beam(under[i],under[(i+1)%4],.1,.2,white)
    m.beam(e[0],e[1],.16,.08,line)
    for(const [i,k] of [[0,0],[1,0],[2,1],[3,1]] as const)m.beam(corners[i],e[k],.16,.08,line)
    // Seams of the metal, or rows of roof tiles.
    const n=Math.round((d-c-2*half)/(colour===metal?.6:1.1))
    for(let i=1;i<n;i++)for(const r of [a,b]){
      const s=c+half+(d-c-2*half)*i/n
      m.beam(at(r,low+.01,s),at(mid,high+.01,s),.05,.05,line)
    }
  }
  const main:Box=[R0,R1,S0,S1],depth=S1-S0,middle=(S0+S1)/2
  walls(main,EAVES,[4.6,depth-4.6])
  for(const side of ['track','street','south','north'] as const){
    const l=side==='track'||side==='street'?depth:R1-R0
    on(main,side,l/2,BAND,l,.2,.08,white)
    on(main,side,l/2,EAVES-.2,l,.4,.1,white)
  }
  hip(main,.55,EAVES,RIDGE,tile,0x8f3826)
  // The street side: single windows at the ends, pairs and tall windows between them.
  for(const [along,wide] of [[2.4,1.05],[7,.95],[8.4,.95],[11.7,.95],[13.1,.95],[17.7,1.05]] as const)window(main,'street',along,4.85,wide,1.6)
  for(const along of [6.4,7.8,9.4,10.8,12.4,13.8])window(main,'street',along,1.05,.95,2.2,5)
  for(const along of [2.4,17.7])window(main,'street',along,1.15,1.05,1.6)
  // The track side.
  for(const [along,wide] of [[1.7,.55],[2.9,.55],[7.2,1.1],[12.9,1.1],[17.2,.55],[18.4,.55]] as const)window(main,'track',along,4.85,wide,1.6)
  for(const along of [5.6,6.7,8.8,13.4,14.5])window(main,'track',along,1.05,.85,1.9)
  for(const along of [10.7,16.9])door(main,'track',along)
  for(const side of ['south','north'] as const)for(const along of [2.6,8.2])window(main,side,along,4.95,1,1.5)

  // A round gable in the middle, with a round window. Its vault runs back into the roof.
  {
    const half=2.7,rise=2.5,n=14,face=R1+.14,back=(R0+R1)/2+1.2
    const arch=(i:number,grow=0):readonly [number,number]=>[middle-Math.cos(i*Math.PI/n)*(half+grow),EAVES-.1+Math.sin(i*Math.PI/n)*(rise+grow)]
    for(let i=0;i<n;i++){
      const [s,h]=arch(i),[t,k]=arch(i+1),[u,j]=arch(i,.24),[v,g]=arch(i+1,.24)
      m.quad(at(face,h,s),at(face,k,t),at(face,EAVES-.1,t),at(face,EAVES-.1,s),beige)
      m.quad(at(face+.16,h,s),at(face+.16,k,t),at(face+.16,g,v),at(face+.16,j,u),white)
      m.quad(at(face+.16,j,u),at(face+.16,g,v),at(face-.3,g,v),at(face-.3,j,u),white)
      m.quad(at(face+.16,h,s),at(face+.16,k,t),at(face,k,t),at(face,h,s),white)
      m.quad(at(face-.3,h+.12,s),at(face-.3,k+.12,t),at(back,k+.12,t),at(back,h+.12,s),tile)
      const ring=(r:number,q:number)=>at(face+.03,EAVES+1.05+Math.sin(q*2*Math.PI/n)*r,middle+Math.cos(q*2*Math.PI/n)*r)
      m.quad(ring(.52,i),ring(.52,i+1),ring(.36,i+1),ring(.36,i),white)
      m.quad(ring(.37,i),ring(.37,i+1),at(face+.03,EAVES+1.05,middle),at(face+.03,EAVES+1.05,middle),pane)
    }
  }
  // Three small gables on the street side.
  for(const s of [-2.9,0,2.9]){
    const r=R0+1.2,h=EAVES+1,top=h+1,back=r+1.9
    m.quad(at(r,h,middle+s-1),at(r,h,middle+s+1),at(r,top,middle+s),at(r,top,middle+s),pane)
    for(const e of [-1,1]){
      m.beam(at(r-.04,h-.04,middle+s+e*1.15),at(r-.04,top+.08,middle+s),.12,.2,white)
      m.quad(at(r-.1,h,middle+s+e*1.1),at(r-.1,top+.1,middle+s),at(back,top+.1,middle+s),at(r+.4,h+.05,middle+s+e*1.1),tile)
    }
  }
  for(const [r,s,wide,top] of [[-20.6,-57.6,.75,12.6],[-19.4,-47.6,.65,12.3],[-21.6,-52.6,1.1,12]] as const){
    m.axis(p,r,(top+8.4)/2,s,wide,top-8.4,wide,brick)
    m.axis(p,r,top-.1,s,wide+.18,.22,wide+.18,brick)
    m.axis(p,r,top+.03,s,wide-.1,.06,wide-.1,0x2b2927)
  }

  // The low house in the south under its wide metal roof, and the one in the north.
  const south:Box=[-20.8,-15.65,-73.35,S0],north:Box=[-17.5,-15.05,S1,-38.8]
  walls(south,3.35,[4]);walls(north,3.35,[3.2])
  hip(south,1.75,3.35,5.25,metal,seam);hip([-18.9,-15.05,S1,-38.8],1.75,3.35,4.85,metal,seam)
  for(const along of [2,6])window(south,'track',along,2.05,1.5,.75,2)
  window(north,'track',1.7,2.05,1.5,.75,2)
  door(south,'south',2.6)
  // The gabled bay between them, with three windows towards the trains.
  const bay:Box=[-15.7,-13.55,-66.85,-61.87],[,b1,c0,c1]=bay,peak=(c0+c1)/2
  walls(bay,3.4)
  for(const along of [1.15,2.49,3.83])window(bay,'track',along,1,.85,1.95)
  m.quad(at(b1,3.35,c0),at(b1,3.35,c1),at(b1,4.75,peak),at(b1,4.75,peak),beige)
  for(const e of [-1,1]){
    const foot=peak+e*((c1-c0)/2+.75)
    m.quad(at(b1+.7,3.1,foot),at(b1+.7,4.95,peak),at(-17.4,4.95,peak),at(-17.4,3.1,foot),metal)
    m.beam(at(b1+.7,3.04,foot),at(b1+.7,4.89,peak),.1,.22,white)
  }
  // The long roof along the track, on slanting struts.
  const from=c1+.4,to=S1+.2
  m.quad(at(R1,4.25,from),at(R1,4.25,to),at(-12.85,3.3,to),at(-12.85,3.3,from),metal)
  m.quad(at(R1,4.17,from),at(R1,4.17,to),at(-12.85,3.22,to),at(-12.85,3.22,from),soffit)
  m.beam(at(-12.85,3.24,from),at(-12.85,3.24,to),.1,.2,white)
  for(let s=from+.3;s<to;s+=.6)m.beam(at(R1,4.27,s),at(-12.85,3.32,s),.05,.05,seam)
  const strut=(r:number,s:number)=>{
    m.beam(at(r,1.9,s),at(r+2,3.35,s),.14,.14,white)
    m.beam(at(r,2.9,s),at(r+2.3,3.25,s),.12,.12,white)
  }
  for(const s of [-60.6,-57.2,-53.8,-50.4,-47])strut(R1,s)
  for(const s of [-73.1,-69.8,-67.4])strut(-15.65,s)
  for(const s of [-42.4,-39])strut(-15.05,s)
  for(const [r,s] of [[-14,-58.9],[-14,-48.7],[-14.4,-70.4]] as const){
    m.axis(p,r,3.12,s,.22,.16,.22,glowing)
    m.beam(at(r,3.2,s),at(r,3.6,s),.03,.03,0x3b4247)
  }
}
