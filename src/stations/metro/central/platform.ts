import {arrivalBoards} from '../../parts/platforms/wayfinding.js'
import type {Batch,Point,Station,stationFrame} from '../../parts/platforms/frame.js'
import {centralBankFoot,centralBankBase} from './mapped-bank.js'
import {isCentral} from './shaft.js'

interface Platform {
  mappedBank?:boolean
  station:Station
  frame:ReturnType<typeof stationFrame>
  solid:Batch
  landings:Point[]
  block:(x:number,z:number,radius:number)=>void
  bench:(x:number,z:number,side:number)=>void
  sign:(p:Point,q:Point,h:number,row:number)=>void
  diagram:number
  high:boolean
}
const dark=0x32383d, steel=0xa9b1b1, red=0xc33121
const sides=[-1,1]

function trackLines({solid,frame:{length,half},high}:Platform,k:number){
  // A continuous abstract diagram rather than a repeating advertising panel.
  const n=Math.ceil(length/(high?.6:1.04))
  const p=(x:number,y:number,d:number):Point=>[x,y,k*(half(x)+4.54-d)]
  solid.quad(p(0,.49,0),p(length,.49,0),p(length,1.98,0),p(0,1.98,0),0xe8e8df,[.54,.54,.97,.97])
  for(const [j,color] of [0x193e6b,0x34678b,0xc35731,0x333e48].entries()){
    const y=(x:number)=>1.2+.49*Math.sin(.28*x+j*.84)+.14*Math.sin(.66*x-j)
    const d=.007*(j+1)
    for(let i=0;i<n;i++){
      const a=length*i/n,b=length*(i+1)/n
      solid.quad(p(a,y(a),d),p(b,y(b),d),p(b,y(b)+.055,d),p(a,y(a)+.055,d),color)
    }
  }
}

// Two boarding strips with one shared west-end landing. HSL shows
// continuous separation beyond the junction. The chamfer leaves both
// aisles visible before the full-depth core; track edges stay fixed.
function universityLanding({solid:b,frame:{half},landings,block,sign,diagram,high}:Platform,
  left:number,right:number){
  const [,,z]=landings[0]??[4,0,-7.37]
  // Starting faces of the wedge are short and forward of the lower bank;
  // the core expands behind them to line up with the glazed platform fascia.
  const gate=left+8.41,radial=(x:number)=>half(x)-8.39
  const side=(x:number,k:number)=>{
    const nose=k<0?6.95:2.7
    return k*(nose+(radial(x)-nose)*Math.max(0,Math.min(1,(x-left)/(gate-left))))
  }
  const box=b.box.bind(b)
  const jamb=0x9ca5a5,black=0x292d34,ivory=0xd6d2c7,dove=0x75797a,white=0xfff1d7
  const wash=(k:number)=>k<0?.91:1.04
  const at=(x:number,k:number,h:number,inset=0):Point=>[x,h,side(x,k)+inset*k]
  for(const k of sides){
    const across=(d:number,h:number,dx=0):Point=>[left-dx,h,d*k]
    const end=Math.abs(side(left,k))
    const corner=new Array(Math.ceil(end/.66)+1).fill(0)
    // Porcelain panels, square enamel joints and flush toe at the return.
    for(let i=0;i<corner.length-1;i++){
      const lo=end*i/(corner.length-1),hi=end*(i+1)/(corner.length-1)
      for(const [a,t,colour] of [[0,.23,black],[.23,1.04,ivory],[1.04,1.85,ivory],[1.85,2.52,ivory],
        [2.52,2.84,red],[2.84,3.54,ivory],[3.54,4.14,dove]]){
        const l=wash(k)
        b.quad(across(lo+.006,a+.006),across(hi-.006,a+.006),across(hi-.006,t-.006),across(lo+.006,t-.006),
          colour,[.64*l,.72*l,1.04*l,.93*l])
      }
    }
    const bands=[[0,.22,black],[.22,.71,ivory],[.71,2.32,0x44606c],[2.32,2.52,jamb],
      [2.52,2.84,red],[2.84,3.51,ivory],[3.51,4.14,dove]]
    for(const [l,r] of [[left,gate],[gate,right]]){
      const n=Math.ceil((r-l)/.91)
      for(let j=0;j<n;j++){
        const a=l+(r-l)*j/n,t=l+(r-l)*(j+1)/n
        for(const [lo,hi,c] of bands){
          const q=wash(k)*(1-.18*(j%3===0?1:0))
          b.quad(at(a,k,lo),at(t,k,lo),at(t,k,hi),at(a,k,hi),c,[.64*q,.84*q,1.15*q,.92*q])
        }
        // Thin framed glazing, low neutral reflection and warm overhead bands.
        b.quad(at(a+.011,k,.29,.012),at(a+.059,k,.29,.012),at(a+.059,k,2.54,.012),at(a+.011,k,2.54,.012),
          jamb)
        b.quad(at(a+.07,k,2.08,.014),at(t-.047,k,2.03,.014),at(t-.047,k,2.12,.014),at(a+.07,k,2.19,.014),
          0x9daeb1,[.65,.53,.73,.85])
        if(high&&j%3===0)b.quad(at(a+.12,k,.312,.014),at(t-.051,k,.312,.014),
          at(t-.051,k,.35,.014),at(a+.12,k,.35,.014),0x6a7779)
      }
    }
    // Rub rail and ceiling margin read across the turn, continuous on both sides.
    for(const [a,t] of [[left,gate],[gate,right]]){
      for(const [lo,hi,c] of [[.224,.262,0x9a9791],[2.49,2.52,jamb],[2.84,2.914,0xcac1ab]]){
        b.quad(at(a,k,lo,.021),at(t,k,lo,.021),at(t,k,hi,.021),at(a,k,hi,.021),c)
      }
    }
  }
  // The tapered spine meets the end wall. No walk behind its far end;
  // also cover its inside so pre-rebuild walking saves can be relocated.
  for(let d=side(left,-1)+.26;d<side(left,1);d+=.79)block(left+.48,d,.71)
  for(let x=left+.37;x<=right;x+=x<gate?.56:1){
    for(const k of sides)block(x,side(x,k)-k*.52,.7)
  }
  for(let x=left+1.5;x<=right;x+=x<gate?1.18:2.08){
    const lo=side(x,-1)+1.55,hi=side(x,1)-1.55,count=Math.ceil((hi-lo)/2.02)
    for(let i=0;i<=count;i++)block(x,lo+(hi-lo)*i/count,1.52)
  }
  for(let d=side(right,-1)+.4;d<side(right,1);d+=.82)block(right-.59,d,.74)

  // Familiar red station-name strip and framed diagram at the landing.
  // Read the two actual metro directions overhead BEFORE picking a side.
  const field=-2.21
  box(left-.071,2.52,field,.135,.32,9.52,red)
  sign([left-.154,2.534,field-3.18],[left-.154,2.534,field+3.18],.29,0)
  box(left-.083,.83,field,.155,1.19,3.39,black)
  sign([left-.171,.9,field-1.6],[left-.171,.9,field+1.6],1.049,diagram)
  box(left-.19,2.06,field,.185,.055,3.54,white)
  arrivalBoards(b,sign,diagram,8.55,z,1)
  for(const k of sides){
    // Ceiling strips guide to the turning aisles; remain above the landing
    // clearance and keep the open floor/path intact.
    const d0=z+k*2.24,d1=k*(half(14.5)-5.8)
    const light=(a:number,h:number,c:number):Point=>[a,h,c]
    b.quad(light(9.14,3.8,d0-.065),light(14.5,3.8,d1-.065),light(14.5,3.8,d1+.065),
      light(9.14,3.8,d0+.065),white,[1.34,.93,.93,1.34])
  }
}

function universityAisle(ctx:Platform,k:number){
  const {frame:{half,length},solid:b,block,sign,diagram}=ctx
  trackLines(ctx,k)
  const ceiling=(x:number,d:number):Point=>[x,3.805,k*(half(x)-d)]
  for(let x=0;x<length;x+=1.19){
    const end=Math.min(length,x+1.16)
    b.quad(ceiling(x,3.85),ceiling(end,3.85),ceiling(end,5.34),ceiling(x,5.34),0x554f49)
  }
  const face=(x:number,d:number)=>k*(half(x)-8.39+d)
  for(let x=30;x<length-5;x+=16){
    for(const [dy,h,row] of [[2.53,.3,0],[1.16,.65,diagram]]){
      const w=row===0?3.89:2.08,d=row===0?.049:.117
      if(row!==0)b.box(x,dy-.052,face(x,.067),w*2+.1,h+.104,.071,dark)
      sign([x-k*w,dy,face(x-k*w,d)],[x+k*w,dy,face(x+k*w,d)],h,row)
    }
    const u=x+5
    if(u>length-2)continue
    for(const j of [-1,0,1])block(u+j,face(u+j,.65),.64)
    const p=(x:number,d:number):Point=>[x,.009,face(x,d)]
    b.quad(p(u-1.72,.05),p(u+1.72,.05),p(u+1.72,1.29),p(u-1.72,1.29),0x443630)
    b.box(u,.32,face(u,.58),3,.105,.36,dark)
    for(const q of [-1,1])b.box(u+q,.01,face(u+q,.51),.12,.32,.28,steel)
    for(let j=-2;j<=2;j++){
      const v=u+j*.59
      b.box(v,.412,face(v,.62),.56,.07,.53,0xe3b64c)
      b.box(v,.48,face(v,.381),.56,.4,.06,0xe8c05e)
      b.box(v,.88,face(v,.381),.56,.03,.08,steel)
    }
  }
}

function core(ctx:Platform,a:number,e:number,half:number,rail:boolean){
  const {solid:b,block,bench,sign,diagram,high}=ctx
  const x=(a+e)/2,r=rail?1.38:1.04,w=(e-a)/2-r,h=rail?4.15:4.19
  const tile=rail?0xd1c4ab:0xbc9a70,grout=rail?0x9f907b:0x806241
  const bands=[[0,.18,dark],[.18,2.38,tile],[2.38,2.61,0xeaece8],[2.61,2.91,red],[2.91,h,tile]]
  const columns=Math.ceil(w*2/.81),rows=Math.ceil((half-r)*2/.81)
  for(let i=0;i<=columns;i++){
    const u=x-w+2*w*i/columns
    for(const k of sides)block(u,k*(half-r),r)
  }
  for(let i=1;i<rows;i++){
    const d=(half-r)*(2*i/rows-1)
    for(const k of sides)block(x+k*w,d,r)
  }
  for(let u=x-w+1;u<x+w;u+=1.85)
    for(let v=r-half+1;v<half-r;v+=1.85)block(u,v,1.34)
  for(const k of sides){
    const z=half*k
    for(const [lo,hi,tone] of bands){
      b.quad([x-w,lo,z],[x+w,lo,z],[x+w,hi,z],[x-w,hi,z],tone,[.71,.66,1,.97])
      const end=x+k*(w+r)
      b.quad([end,lo,r-half],[end,lo,half-r],[end,hi,half-r],[end,hi,r-half],tone,[.58,.65,.85,.82])
    }
    for(const side of sides){
      const n=high?12:6
      const p=(i:number,y:number,d=0):Point=>[x+side*(w+(r+d)*Math.sin(i*Math.PI/(2*n))),y,
        k*(half-r+(r+d)*Math.cos(i*Math.PI/(2*n)))]
      for(let j=0;j<n;j++){
        const l=.97-.39*j/n,q=.97-.39*(j+1)/n
        for(const [lo,hi,tone] of bands)
          b.quad(p(j,lo),p(j+1,lo),p(j+1,hi),p(j,hi),tone,[.73*l,.73*q,q,l])
        if(high&&rail)for(let y=.38;y<2.38;y+=.2)
          b.quad(p(j,y,.007),p(j+1,y,.007),p(j+1,y+.009,.007),p(j,y+.009,.007),grout)
      }
    }
    const face=z+k*.023
    for(let u=x-w+.09;u<x+w;u+=rail?.20:high?.115:.23){
      const width=rail?.008:high?.054:.093
      b.quad([u,.18,face],[u+width,.18,face],[u+width,2.38,face],[u,2.38,face],grout,[.68,.54,.88,.88])
    }
    if(rail)for(let y=.38;y<2.38;y+=.2){
      b.quad([x-w,y,face],[x+w,y,face],[x+w,y+.01,face],[x-w,y+.01,face],grout)
    }
    for(const dir of sides){
      const at=x+dir*w*.5
      if(dir===k)bench(at,z+k*.57,k)
      else{
        b.box(at,.83,z+k*.064,4.14,1.31,.092,0x646669)
        sign([at-k*1.98,.91,z+k*.12],[at+k*1.98,.91,z+k*.12],1.14,diagram)
        b.box(at,2.15,z+k*.116,4.16,.054,.17,0xf8f4e3)
      }
    }
    const runs=Math.max(1,Math.round(w/6.5))
    for(let i=0;i<runs;i++){
      const u=x-w+2*w*(i+.5)/runs
      sign([u-k*2.39,2.61,face],[u+k*2.39,2.61,face],.3,0)
    }
  }
}

export function* centralPlatform(ctx:Platform){
  const {station,frame:{length,half},mappedBank}=ctx
  if(!isCentral(station.id))return false
  if(station.id==='1000104'){
    universityLanding(ctx,16.8,length-.08)
    for(const k of sides)universityAisle(ctx,k)
  }else if(station.id==='1000103'){
    core(ctx,7.1,34,half(22)-7.62,true)
    core(ctx,mappedBank?98:78,length-5.8,half(100)-7.62,true)
    if(mappedBank){
      const [x,,z]=ctx.frame.local([...centralBankFoot])
      core(ctx,69,79,half(74)-7.62,true)
      for(let u=0;u<=centralBankBase;u+=.77){
        for(const k of sides)ctx.block(x+u,z+k*3.64,.27)
        if(u>2)for(let d=-3;d<=3;d++)ctx.block(x+u,z+d,.67)
      }
    }
  }else{
    for(const [a,b] of [[18,45.6],[53.6,76.8],[84,99.2]])
      core(ctx,a,b,half((a+b)/2)-7.31,false)
  }
  return true
}

export function centralThreshold(station:Station,b:Batch,sign:Platform['sign'],index:number,shared:boolean,
  front:number,s:number,run:number,z:number){
  const rail=station.id==='1000103',uni=station.id==='1000104'
  const west=!rail&&!uni&&station.entrances[index].label==='A'
  const lanes=rail?4:3,pitch=4.18/lanes,lead=rail?1.32:.55
  const x=(t:number)=>front+s*t
  const box=b.box.bind(b)
  const trim=rail?0xa38c71:west?0xcbd1cc:uni?0x9dabaf:0x34383e
  const lining=rail?0x69513e:west?0x534449:uni?0x516678:0x373c40
  box(x(run),0,z,.09,4,4.8,0x171b22)
  box(x(run/2),3.12,z,run,1.03,4.78,0x28272a)
  for(const k of sides){
    const edge=z+k*2.26
    box(x(run/2),0,edge,run,3.11,.26,lining)
    box(x(run/2),0,edge,run,.18,.28,steel)
    box(x(run/2),2.6,edge,run,.31,.29,red)
    box(x(run/2),2.46,edge,run,.14,.29,0xf2eee6)
    if(!uni)for(let t=.18;t<run;t+=rail?.22:.18){
      box(x(t),.19,edge+k*.14,rail?.17:.073,2.26,.04,rail?0x926b4f:0x917456)
    }
    box(x(run/2),3.06,z+k*1.41,run,.05,.139,0xfffae7)
    sign([x(run/2-k*s*1.65),2.61,edge+k*.16],[x(run/2+k*s*1.65),2.61,edge+k*.16],.28,0)
  }
  if(uni){
    // June 2026 lower threshold: ochre landing pad, glazed lifts to the
    // left when walking out, and steel ceiling over the three-lane bank.
    b.quad([front-s*2.7,.006,z-3.52],[front-s*2.7,.006,z+5.23],
      [x(run),.006,z+5.23],[x(run),.006,z-3.52],0x9c6a50)
    for(let t=-2.56;t<run;t+=1.39)for(const d of [-3.02,2.08,4.62]){
      const u=x(t),v=z+d
      b.quad([u-.108,.009,v-.108],[u+.108,.009,v-.108],[u+.108,.009,v+.108],[u-.108,.009,v+.108],0x55616a)
    }
    const outer=front+s*Math.min(1.34,run*.63)
    for(const d of [z+3.32,z+4.46]){
      box(outer,0,d,.173,2.98,1.15,0x626765)
      const u=outer-s*.102
      for(const k of sides)box(u,.113,d+k*.246,.05,2.26,.472,0x677e7d)
      box(u-s*.038,2.48,d,.09,.19,1.11,red)
      box(u-s*.043,2.39,d,.09,.09,1.11,0xf3e7d3)
    }
    for(const k of [-1,1])box(front+s*.21,3.22,z+k*3.93,.89,.118,.24,0xffeac5)
  }
  const bank=run-lead,steps=Math.max(1,Math.floor(bank/.31))
  const rise=Math.min(2.94,bank*.52)
  for(let i=0;i<lanes;i++){
    const u=z+(i+.5-lanes/2)*pitch
    for(let j=0;j<steps;j++){
      const d=lead+j*bank/steps,h=(j+1)*rise/steps
      box(x(d+bank/(2*steps)),0,u,bank/steps,h,pitch-.1,0x73797b)
      box(x(d+.013),h,u,.036,.012,pitch-.12,0xbfbdb1)
    }
  }
  for(let i=0;i<=lanes;i++){
    const u=z+(i-lanes/2)*pitch
    for(const k of sides){
      const zz=u+k*.066
      b.quad([x(lead),0,zz],[x(run),0,zz],[x(run),rise+.91,zz],[x(lead),.91,zz],0x819295,[.36,.34,.8,.97])
      b.quad([x(lead),.91,zz],[x(run),rise+.91,zz],[x(run),rise+1,zz],[x(lead),1,zz],0x212327)
    }
    b.quad([x(lead),1,u-.066],[x(run),rise+1,u-.066],[x(run),rise+1,u+.066],[x(lead),1,u+.066],0x18181d)
    box(x(lead),0,u,.13,1,.14,steel)
    box(x(lead-.07),.74,u,.019,.078,.099,i%2?0xa0e37e:0xe65742)
  }
  // Folded-open leaves with unobstructed views through the jambs. No
  // translucent plane or extra pass between the walker and the treads.
  for(let i=0;i<=lanes;i++){
    const u=z+(i-lanes/2)*pitch
    box(front,0,u,.16,2.6,.096,trim)
    box(x(.057),0,u+.048,.033,2.6,.026,steel)
    if(rail){
      box(x(.77),0,u,.062,2.37,.063,trim)
      for(const h of [.07,.96,2.32])box(x(.37),h,u,.76,.048,.045,trim)
      for(let j=0;j<7;j++)box(x(.14+j*.086),1.31,u,.04,.055,.014,0xf4f3e7)
    }
  }
  box(front,2.46,z,.18,.87,4.82,dark)
  const face=x(-.12)
  if(shared){
    sign([face,2.93,z-s*2.35],[face,2.93,z+s*2.35],.34,0)
    for(const k of sides)sign([face,2.49,z+s*k*1.16-s*1.12],[face,2.49,z+s*k*1.16+s*1.12],.41,k<0?1:2)
  }else sign([face,2.5,z-s*2.3],[face,2.5,z+s*2.3],.73,index+1)
  for(let j=-13;j<=13;j++)box(x(-.03),3.34,z+j*.176,.12,.76,.067,rail?0x3e3734:trim)
  for(const k of sides)box(x(.03),2.41,z+k*1.13,.14,.042,1.88,0xfff5e6)
}
