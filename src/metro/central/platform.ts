import type {Batch,Point,Station,stationFrame} from '../stations/frame.js'
import {isCentral} from './shaft.js'

interface Platform {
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

// A west-end landing is a junction, not a dead end. Chamfer the first
// enclosed core wider beyond the landing, with both boarding aisles visible
// before it and the same platform edge/rail envelope as the rest of the island.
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
  for(const x of [left+.62,right-.62]){
    for(let d=side(x,-1)+.57;d<side(x,1)-.31;d+=.86)block(x,d,.77)
  }
  for(let x=left+.71;x<right;x+=1.13)for(const k of sides)block(x,side(x,k)-k*.52,.7)
  for(let x=left+1.6;x<right-.88;x+=2.21){
    for(let d=side(x,-1)+1.55;d<side(x,1)-.68;d+=1.87)block(x,d,1.52)
  }

  // Familiar red station-name strip and framed diagram at the landing.
  // Read the two actual metro directions overhead BEFORE picking a side.
  const field=-2.21
  box(left-.071,2.52,field,.135,.32,9.52,red)
  sign([left-.154,2.534,field-3.18],[left-.154,2.534,field+3.18],.29,0)
  box(left-.083,.83,field,.155,1.19,3.39,black)
  sign([left-.171,.9,field-1.6],[left-.171,.9,field+1.6],1.049,diagram)
  box(left-.19,2.06,field,.185,.055,3.54,white)
  for(const k of sides){
    // Separate actual direction boards with generous legibility and simple
    // inset arrows; room for both to appear in the unsteered arrival view.
    const d=z+k*2.08,x=8.55,u=x-.108
    box(x,2.52,d,.184,.68,3.97,black)
    box(x,3.21,d,.084,.7,.095,jamb)
    box(u+.016,2.552,d+k*1.615,.03,.591,.565,0x225788)
    sign([u,2.575,d-1.62-k*.25],[u,2.575,d+1.62-k*.25],.54,k<0?diagram-1:diagram-2)
    const w=d+k*1.615,h=2.866
    b.quad([u-.012,h-.064,w-k*.152],[u-.012,h-.064,w+k*.027],[u-.012,h+.06,w+k*.027],
      [u-.012,h+.06,w-k*.152],0xf1fbff)
    b.quad([u-.012,h-.129,w-k*.008],[u-.012,h,w+k*.172],[u-.012,h+.129,w-k*.008],
      [u-.012,h+.129,w-k*.008],0xf1fbff)
    // Ceiling strips guide to the turning aisles; remain above the landing
    // clearance and keep the open floor/path intact.
    const d0=z+k*2.24,d1=k*(half(14.5)-5.8)
    const light=(a:number,h:number,c:number):Point=>[a,h,c]
    b.quad(light(9.14,3.8,d0-.065),light(14.5,3.8,d1-.065),light(14.5,3.8,d1+.065),
      light(9.14,3.8,d0+.065),white,[1.34,.93,.93,1.34])
  }
}

// Each row follows its boarding edge as the platform tapers. The through
// openings between bays remain full-height, including the two bank landings.
export function centralPlatform(ctx:Platform){
  const {station,frame:{length,half},solid:b,landings,block,bench,sign,diagram,high}=ctx
  if(!isCentral(station.id))return false
  const rail=station.id==='1000103',uni=station.id==='1000104'
  const box=b.box.bind(b)
  // The University has an island. What reads as two halls is the thick
  // enclosed centre with glazed sides, not a second space to walk behind
  // two freestanding screens. Keep narrow transverse links and leave the
  // shared bank landing clear. The packed deck and track edges stay fixed.
  const centres=uni?[[16.8,38.3],[41.8,73.2],[76.7,108.1],[111.6,length-5.8]] as const:[]
  for(const [index,[left,right]] of centres.entries()){
    const radial=(x:number)=>half(x)-8.39
    for(const z of [-1,1]){
      const outer=(x:number,y:number):Point=>[x,y,z*radial(x)]
      const leftIn:Point=[left,0,0],rightIn:Point=[right,0,0]
      if(index!==0){
        b.quad(outer(left,0),outer(right,0),outer(right,4.14),outer(left,4.14),0x637177)
        b.quad(leftIn,outer(left,0),outer(left,4.14),[left,4.14,0],0x8e8f89,[.47,.65,1.08,.88])
      }
      const n=Math.ceil(radial(right)/.82)
      for(let j=0;j<n;j++){
        const u=z*radial(right)*(j+.01)/n,v=z*radial(right)*(j+1-.01)/n
        const pane=(d:number,y:number):Point=>[right+.006,y,d]
        for(const [lo,hi,c] of [[0,.27,0x46494a],[.27,1.41,0xbfb8ab],[1.41,2.53,0xa9a59c],
          [2.53,2.84,red],[2.84,3.48,0xbab5a8],[3.48,4.14,0x797976]])
          b.quad(pane(u,lo),pane(v,lo),pane(v,hi-.007),pane(u,hi-.007),c,[.57,.72,1.06,.92])
      }
      b.quad(rightIn,outer(right,0),outer(right,4.14),[right,4.14,0],0x8c8984,[.47,.58,.97,.86])
      if(index!==0)b.quad([left,4.14,0],[right,4.14,0],outer(right,4.14),outer(left,4.14),0x727470)
    }
    if(index===0){
      universityLanding(ctx,left,right)
      continue
    }
    // Closed border plus sparse interior fill to handle old walking saves.
    // 0.8 m circles, with overlapping centers, cannot be threaded through.
    for(let x=left+.71;x<right;x+=1.13){
      for(const z of [-1,1])block(x,z*(radial(x)-.54),.7)
    }
    for(let x=left+1.6;x<right-.88;x+=2.21){
      for(let d=-radial(x)+1.82;d<radial(x)-1;d+=2.18)block(x,d,1.52)
    }
    for(const x of [left+.62,right-.62]){
      for(let d=-radial(x)+.59;d<radial(x)-.3;d+=.88)block(x,d,.77)
    }
    // Low return across the sides, not another track gap.
    for(const x of [left-.185,right+.185]){
      const r=radial(x)
      box(x,3.55,0,.37,.59,r*2+2.01,0xa6a39b)
      box(x,3.49,0,.24,.055,r*2+.32,0xcac6b9)
      box(x,3.468,0,.13,.025,r*2-.38,0xffeee0)
    }
  }
  for(const k of sides){
    if(uni){
      trackLines(ctx,k)
      // Darker, recessed mesh between the outer and inner ceiling trays.
      const ceiling=(x:number,d:number):Point=>[x,3.805,k*(half(x)-d)]
      for(let x=0;x<length;x+=1.19){
        const end=Math.min(length,x+1.16)
        b.quad(ceiling(x,3.85),ceiling(end,3.85),ceiling(end,5.34),ceiling(x,5.34),0x554f49)
      }
    }
    const n=uni?centres.length:7
    const pitch=(length-10)/n
    for(let i=uni?1:0;i<n;i++){
      const [left,right]=centres[i]??[0,0]
      const w=uni?right-left-1.6:rail?8.4:10.4
      const x=uni?(left+right)/2:5+pitch*(i+.5)
      const z=k*(half(x)-(rail?8.82:8.39))
      if(!uni&&landings.some(([u,,v])=>Math.abs(x-u)<w/2+9.1&&Math.abs(z-v)<6))continue
      const r=rail?1.46:uni?.63:1.04,edge=w/2-r
      for(let j=0;j<=Math.ceil(2*edge/.64);j++)block(x-edge+2*edge*j/Math.ceil(2*edge/.64),z,r)
      const palette=rail?0xc9bca5:uni?0xc6c6bf:0xb08b69
      // Rounded tile returns on the old pier cores; wood batten screens
      // at Kamppi, square-jointed white enamel at the university.
      for(const s of sides){
        const dz=z+s*r
        b.quad([x-edge,0,dz],[x+edge,0,dz],[x+edge,4.14,dz],[x-edge,4.14,dz],palette,[.54,.59,1.14,1])
        const slices=high?14:8
        for(let j=0;j<slices;j++){
          const a=j*Math.PI/slices,c=(j+1)*Math.PI/slices
          function point(angle:number,y:number,d=0):Point{
            return [x+s*(edge+(r+d)*Math.sin(angle)),y,z+(r+d)*Math.cos(angle)]
          }
          for(const [low,up,color] of [[0,.23,dark],[.23,2.52,palette],[2.52,2.88,red],[2.88,4.14,palette]]){
            const l=.83-.28*Math.sin(a),q=.83-.28*Math.sin(c)
            b.quad(point(a,low),point(c,low),point(c,up),point(a,up),color,[l*.76,q*.76,q,l])
          }
          if(high&&rail)for(let y=.4;y<2.5;y+=.2){
            b.quad(point(a,y,.006),point(c,y,.006),point(c,y+.013,.006),point(a,y+.013,.006),0x998e78)
          }
        }
        box(x,0,dz,2*edge,.23,.058,dark)
        box(x,2.49,dz,2*edge,.045,.045,steel)
        if(uni)box(x,2.29,dz+s*.196,edge*2,.24,.048,0xe9e6d9)
        box(x,2.53,dz,2*edge,.35,.052,red)
        box(x,2.89,dz,2*edge,.08,.048,steel)
        sign([x-s*1.52,2.539,dz+s*.032],[x+s*1.52,2.539,dz+s*.032],.332,0)
        if(rail||uni){
          const step=rail?.2:.4
          if(high){
            for(let u=-edge+.08;u<edge;u+=step)box(x+u,.23,dz+s*.006,.014,2.26,.012,rail?0xa69783:0x9ca6ab)
            for(let y=.23+step;y<2.49;y+=step)box(x,y,dz+s*.009,2*edge,.014,.01,rail?0xa69783:0x9ca6ab)
          }
        }else{
          const step=high?.137:.233
          for(let u=-edge+.073;u<edge;u+=step)box(x+u,.23,dz+s*.031,step*.42,2.26,.069,0x6c4830)
        }
        if(rail){
          box(x,.24,dz+s*.04,1.12,2.24,.043,0x765540)
          for(let q=-4;q<=4;q++)box(x+q*.116,.24,dz+s*.064,.051,2.24,.04,0xa07958)
        }else if(uni||i%2===1){
          // Recessed windows with folded metal jambs and differentiated reflections.
          for(const dx of uni?[-7.16,-3.58,0,3.58,7.16]:[2.12]){
            box(x+dx,.23,dz+s*.093,3.54,2.23,.077,steel)
            for(let j=0;j<3;j++){
              const u=x+dx+(j-1)*1.13,face=dz+s*.142
              b.quad([u-.535,.37,face],[u+.535,.37,face],[u+.535,2.37,face],[u-.535,2.37,face],
                uni?0x536879:0x887358,[.17,.29,.86,.54])
              box(u,2.15,face+s*.01,1.04,.061,.012,0xf6e2bb)
              box(u,1.12,face+s*.01,1.06,.044,.012,steel)
              if(uni){
                // Muted image of the opposite platform lighting and line strip.
                box(u,2.01,face+s*.01,1.05,.091,.012,0x793f35)
                box(u,.41,face+s*.01,1.04,.28,.012,0x303943)
              }
            }
          }
        }
        if(k===s){
          const bx=rail||uni?x:x-1.82
          if(uni){
            // Yellow shell seats, dark floor inset, wall-side cantilever.
            const face=dz+s*.59
            for(const q of [-1,0,1])block(bx+q,face,.64)
            box(bx,.002,face,3.54,.008,1.12,0x443f3b)
            box(bx,.32,face,3,.105,.36,dark)
            for(const q of [-1,1])box(bx+q,.01,face-s*.14,.12,.32,.28,steel)
            for(let j=-2;j<=2;j++){
              const u=bx+j*.59
              box(u,.412,face,.56,.07,.53,0xe3b64c)
              box(u,.5,face-s*.239,.56,.4,.06,0xe8c05e)
              box(u,.9,face-s*.239,.56,.03,.08,steel)
            }
          }else bench(bx,dz+s*.59,s)
          if(!rail&&!uni){
            const panelZ=dz+s*.16
            box(bx,1.03,dz+s*.107,2.74,1.21,.08,dark)
            sign([bx-s*1.32,1.08,panelZ],[bx+s*1.32,1.08,panelZ],1.11,diagram)
          }
        }
      }
    }
  }
  return true
}

// A compact sightline into the bank from the platform scene. Keep the
// existing landing and its blocking envelope; the continuous ride above
// that landing (including the full-width steps) lives in the passage scene.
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
