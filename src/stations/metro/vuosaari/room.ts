import {platformLightSteps} from '../../parts/platforms/illumination.js'
import {type CanvasTexture,ClampToEdgeWrapping,Group,Mesh,MeshBasicMaterial,PlaneGeometry} from 'three'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {Batch,type Point,type Station} from '../../parts/platforms/frame.js'
import {drawApproach,drawCanopy} from '../../parts/access/approach.js'
import {cladWall,floorJoints,hallCeiling,noticeCase,type Ceiling,type Cladding} from '../../parts/platforms/hall-finish.js'
import {signPanels} from '../../parts/platforms/finishes.js'
import {hallStrip} from '../../parts/platforms/wayfinding.js'
import {bandRed,bandWhite,metroRed,signPaper} from '../../parts/platforms/symbols.js'
import {initialLevel} from '../../../render/levels.js'
import {column,layPaving,pavings,slatBench} from '../../parts/platforms/slabs.js'
import {letSunIn,rastilaRoof,roofBay,vuosaariRoof} from './glass-roof.js'
import type {Opening} from '../../parts/platforms/own-light.js'
import {colouredWindows,rockFace} from './beside.js'
import type {Layout} from './layout.js'
import {bin,mapCase} from '../../parts/platforms/belongings.js'
import {islandDirectory} from '../../parts/platforms/information.js'
import {layStains} from '../../parts/platforms/stains.js'

const ultra=initialLevel.passes===3
const steel=0x878e94,white=0xe7e6de,black=0x24282d,red=0xc62528
// Hall finishes follow the 2022–2026 photographs listed in the station notes.
interface Finish {floor:number;joint:number;fascia:number;wall:Cladding;ceiling:Ceiling}
const finishes:Record<'buried'|'glazed',Finish>={
  // Puotila: speckled stone blocks, a dark slatted ceiling and dark tiles.
  buried:{floor:0x59616b,joint:0x474e57,fascia:0xc6c4bd,
    wall:{outer:0xb7a69c,inner:0xb9aba2,joint:0x968880,pitch:1.2,course:.7,base:0x3f4247},
    ceiling:{color:0x45484c,joint:0x34373a,pitch:1.2,lamp:'spot'}},
  // Rastila: steel panels under a white slatted ceiling.
  glazed:{floor:0xcbc8be,joint:0xaeaba2,fascia:0x46525f,
    wall:{outer:0xa9adae,inner:0xb8bbba,joint:0x8b9091,pitch:1.5,base:0x55595c},
    ceiling:{color:0xdededa,joint:0xbcbcb7,pitch:1.8,lamp:'strip'}},
}
export function* room({world,station,ends,half,length,dx,dz,span,furniture,approach}:Layout,group=new Group(),line:readonly Station[]=[station]){
  const free:(()=>void)[]=[]
  const solid=new Batch(world),glass=new Batch(world)
  const box=solid.box.bind(solid)
  const buried=station.id==='1000115',terminal=station.id==='1000117'
  const finish=finishes[buried?'buried':'glazed']
  const frame=terminal?white:buried?steel:0x46525f
  const cars:(()=>void)[]=[]
  group.name=station.fi
  const roof=ultra&&!buried?(terminal?vuosaariRoof:rastilaRoof)(span,half(length/2)):undefined,open:[number,number]=[Infinity,-Infinity]
  // The coloured windows of Puotila are on one side, clear of both stairs.
  const windows=ultra&&buried?[span*8,span*Math.round(length/span-8)] as const:undefined
  if(roof&&!terminal)rockFace(solid,ends[0].toe,ends[1].toe,-1.75,5.2,10.15,-1)
  /** The red ring around a white column. */
  const ring=(x:number,z:number)=>{
    const at=(i:number,y:number):Point=>[x+Math.cos(i*Math.PI/8)*.197,y,z+Math.sin(i*Math.PI/8)*.197]
    for(let i=0;i<16;i++)solid.quad(at(i,1.72),at(i+1,1.72),at(i+1,1.88),at(i,1.88),0xa03a2a,[.75,.75,.85,.85])
  }
  // One band of red over white along both walls, with the name in it. All of it is one material, so that the reds cannot differ.
  const band=signPanels<boolean>((c,named,h)=>{
    if(named)return hallStrip(c,0,h,station.fi,station.sv)
    c.fillStyle=metroRed;c.fillRect(0,0,1024,h/2)
    c.fillStyle=signPaper;c.fillRect(0,h/2,1024,h/2)
  })
  const labels=new Map<string,CanvasTexture>()
  function sign(text:string,at:Point,width:number,across:boolean,red=false){
    const key=(red?'red ':'')+text
    let map=labels.get(key)
    if(!map){
      map=batchArtwork(1024,112,ctx=>{
        ctx.fillStyle=red?metroRed:'#17488a';ctx.fillRect(0,0,1024,112)
        ctx.fillStyle=red?'#ffffff':'#cc302b';ctx.fillRect(0,red?98:0,1024,16)
        ctx.fillStyle='white';ctx.font='bold 64px sans-serif';ctx.textAlign='center'
        ctx.fillText(text,512,red?76:87,986)
      })
      map.wrapS=map.wrapT=ClampToEdgeWrapping
      map.anisotropy=1
      labels.set(key,map)
    }
    for(const side of [-1,1]){
      const mesh=new Mesh(new PlaneGeometry(width,width*.11),new MeshBasicMaterial({map}))
      free.push(()=>{mesh.geometry.dispose();mesh.material.dispose()})
      mesh.rotation.y=-Math.atan2(dz,dx)+(across?Math.PI/2:0)+(side<0?Math.PI:0)
      mesh.position.set(...world(at))
      group.add(mesh)
    }
  }
  for(let j=0;j<Math.round(length/span);j++){
    yield
    const a=span*j,b=a+span,x=(a+b)/2
    const left=half(a),right=half(b)
    box(x,-1.85,0,span,.24,20.3,0x443f3c)
    if(!ultra){
      for(const z of [-2,2])box(x,.015,z,.018+span,.008,.024,0x99978f)
      for(let k=0;k<4;k++)box(a+k*span/4,.015,0,.022,.008,2*half(x)-1.5,0xaaa79e)
      solid.quad([a,0,-left],[a,0,left],[b,0,right],[b,0,-right],j%2?0xd4cfc5:0xccc8c2)
    }
    for(const side of [-1,1]){
      yield
      const z=side*half(x)
      box(x,-1,z-side*.08,span,1,.16,0x787777)
      if(!ultra){
        box(x,.008,z-side*.57,span,.012,.27,0xdac271)
        box(x,.01,z-side*.19,span,.01,.35,white)
      }
      box(x,3.98,z,span,.12,.38,0xfff9df)
      solid.quad([a,3.975,z-.17],[b,3.975,z-.17],[b,3.975,z+.17],[a,3.975,z+.17],0xfff9df,[2,2,2,2])
      box(x,4.11,z,span,.26,.56,frame)
      if(buried){
        if(!windows||side<0||b<=windows[0]+.01||a>=windows[1]-.01)box(x,-1.65,side*10,span,6.25,.18,ultra?0xb3aea3:0x90959c)
        if(!ultra&&side===1&&j>10&&j<24){
          const panes=[0xdfb12c,0x5ca2c8,0xc6524e,0x436480]
          for(let k=0;k<4;k++)box(a+(k+.5)*span/4,1.3,9.79,span/4-.06,1.45,.07,panes[(j+k)%4])
        }
        if(windows&&side>0&&b>windows[0]+.01&&a<windows[1]-.01)void 0
        else if(ultra){
          for(let k=0;k<3;k++)solid.quad([a+k*span/3+.02,.35,side*9.84],[a+(k+1)*span/3-.02,.35,side*9.84],[a+(k+1)*span/3-.02,1.95,side*9.84],[a+k*span/3+.02,1.95,side*9.84],white,[1.25,1.25,1.45,1.45])
        }else box(x,1.2,side*9.88,span,1.65,.1,j%7===0?0x9fabc0:white)
      }else{
        // Rastila has bare rock on this side.
        const rocky=ultra&&!terminal&&side<0,rim=ultra&&!terminal?0x35507e:frame
        box(x,-1.8,side*10,span,1.9,.26,ultra?rocky?0x4b4846:0xb9b7b0:0x707579)
        if(!rocky){
          box(a,0,side*10,.19,5.6,.19,rim)
          for(const y of [.14,1.4,3.8,5.38])box(x,y,side*10,span,.1,.13,rim)
        }
        if(!terminal&&side<0&&!ultra){
          box(x,-1.72,side*12,span,4.4,1.5,j%3===0?0x656467:0x777474)
          box(x,2.65,side*12,span,.18,1.74,0xaaaaa4)
        }
        if(ultra&&!terminal&&!rocky){
          // The cutting ends at a wall of pale concrete.
          solid.quad([a,-1.8,side*10.6],[b,-1.8,side*10.6],[b,2.5,side*10.75],[a,2.5,side*10.75],0xb4b1a8,[.62,.62,.95,.95])
          box(a,-1.8,side*10.6,.03,4.3,.16,0x7b7a75)
          box(x,2.44,side*10.8,span,.14,.36,0xc3c0b8)
        }
        if(!rocky)glass.box(x,0,side*10,span,5.6,.06,0xadd7e2)
        box(x,2.02,side*9.91,span,.35,.08,bandWhite,true)
        box(x,2.37,side*9.91,span,.35,.08,bandRed,true)
      }
      if(ultra){
        box(x,-1.02,side*(half(x)+3.1),span,.09,.2,0xc4962a)
        box(x,-1.3,side*(half(x)+3.14),.08,.3,.08,0x4a4c4e)
      }
      // The coloured windows interrupt it.
      if(!(windows&&side>0&&b>windows[0]+.01&&a<windows[1]-.01)){
        const v=side*(buried?9.8:9.86)
        band.face([x+side*span/2,2.02,v],[x-side*span/2,2.02,v],.7,j%6===2)
      }
    }
    const aboveFlight=ends.some(e=>(x-e.toe)*e.sign>-4)
    if(!aboveFlight&&roof){
      open[0]=Math.min(open[0],a);open[1]=Math.max(open[1],b)
      roofBay(solid,glass,roof,a,b,terminal)
    }else if(!aboveFlight&&!buried){
      const ridge=terminal?7.2:5.9
      for(const s of [-1,1]){
        glass.quad([a,ridge,0],[b,ridge,0],[b,5.5,s*10],[a,5.5,s*10],0xb8deef)
        solid.quad([a,ridge,0],[a+.15,ridge,0],[a+.15,5.5,s*10],[a,5.5,s*10],frame)
        for(let k=1;k<5;k++){
          const y=ridge+(5.5-ridge)*k/5
          box(x,y-.07,s*k*2,span,.1,.1,frame)
          if(terminal){
            const z=s*k*2
            solid.quad([a,5.28,z-s*2],[a,5.44,z-s*2],[a,y,z],[a,y-.16,z],frame)
          }
        }
      }
      box(a,5.26,0,.16,.22,20,frame)
    }
  }
  if(buried){
    // A closed box runs from one flight to the other. The slatted ceiling
    // covers the island and pale panels cover the tracks.
    const [l,r]=ends.map(e=>e.toe)
    box((l+r)/2,4.42,0,r-l,.28,20.2,0x393e43)
    hallCeiling(solid,{l,r,back:-4.1,front:4.1},4.41,ultra?{...finish.ceiling,color:0x35332f,joint:0x24221f,pitch:2}:{...finish.ceiling,color:0x55585b})
    // The dark ceiling is an open grid of steel.
    if(ultra){
      for(let x=l;x<r;x+=.3)solid.quad([x,4.396,-4.1],[x+.05,4.396,-4.1],[x+.05,4.396,4.1],[x,4.396,4.1],0x5a5751)
      for(let z=-4.1;z<4.1;z+=.3)solid.quad([l,4.394,z],[r,4.394,z],[r,4.394,z+.05],[l,4.394,z+.05],0x5a5751)
    }
    for(const side of [-1,1])
      solid.quad([l,4.4,side*4.1],[r,4.4,side*4.1],[r,4.4,side*9.9],[l,4.4,side*9.9],0xbab7b0,[1,1,1,1])
  }
  for(const {x,z=0,seat,kind} of furniture){
    yield
    if(kind){
      if(kind==='bin')bin(solid,x,z)
      else mapCase(solid,x)
      continue
    }
    if(ultra){
      if(seat)slatBench(solid,x)
      else if(buried)column(solid,x,0,.3,4.42,0xbdb9b0,1.95)
      else{
        column(solid,x,z,terminal?.19:.17,terminal?3.7:5.2,terminal?white:0x3d434b,terminal?.14:0)
        if(terminal){
          ring(x,z)
          column(solid,x,z,.09,4.3,white)
        }
      }
    }else if(seat){
      box(x,.43,0,2.5,.13,.8,0xab8764)
      for(const u of [-1,1])box(x+u,0,0,.11,.44,.68,steel)
    }else{
      box(x,0,0,buried?.62:.25,buried?4.43:5.5,.38,frame)
      box(x,1.3,0,buried?.65:.28,.14,.42,red)
    }
  }
  for(const e of ends){
    yield
    const {toe,sign:s,run,rise,top,lane,north,south,end}=e
    const width=south-north,mid=(north+south)/2,floor=terminal?0xd3d0c7:finish.floor
    const l=Math.min(toe,end),r=Math.max(toe,end)
    const long=(a:number,b:number,y:number,z:number,h:number,w:number,color:number)=>
      box((a+b)/2,y,z,Math.abs(b-a),h,w,color)
    if(top<0||top>length)long(s<0?0:length,top+s*2.6,-.3,0,.3,7,0xb7b5af)
    const steps=Math.ceil(rise/.165)
    for(let i=0;i<steps;i++){
      yield
      const x=toe+s*(i+.5)*run/steps,y=rise*(i+1)/steps
      box(x,y-.22,lane,run/steps,.22,2.92,steel)
      box(x,y,lane,run/steps*.17,.01,2.92,0xd7d3bd)
      if(!e.stairsOnly)box(x,y+.012,lane-.71,run/steps*.75,.01,1.28,0x454a4c)
      if(e.twin)box(x,y+.012,lane+.71,run/steps*.75,.01,1.28,0x454a4c)
    }
    for(const offset of [-1.46,0,1.46]){
      yield
      const z=lane+offset
      if(e.stairsOnly&&offset===0){
        for(let i=0;i<steps;i+=5)box(toe+s*i*run/steps,rise*i/steps,z,.055,1,.055,steel)
      }else glass.quad([toe,0,z],[toe,1,z],[top,rise+1,z],[top,rise,z],0x8db3c7)
      solid.quad([toe,.95,z],[toe,1.04,z],[top,rise+1.04,z],[top,rise+.95,z],black)
    }
    // A level guard follows each open side of the upper landing.
    for(const side of [-1,1]){
      yield
      const z=lane+side*1.46
      long(toe,top,rise,z,1.04,.065,steel)
      for(const h of [.14,.58,1.05])long(toe,top,rise+h,z,.055,.12,black)
    }
    box(toe,rise,lane,.1,1.04,2.92,steel)
    box(toe,rise+1.04,lane,.12,.065,3,black)
    sign('↓  Laituri · Plattform',[top,rise+2.9,lane],3.7,true)
    for(const z of [lane-1.22,lane+1.22])box(top,rise+3.09,z,.045,1.1,.045,frame)
    long(toe,top,rise-.25,(north+lane-1.46)/2,.25,lane-1.46-north,floor)
    long(toe,top,rise-.25,(south+lane+1.46)/2,.25,south-lane-1.46,floor)
    // Cut the upper deck around each travelling car.
    const near=top+s*.3,far=top+s*2.5
    long(top,near,rise-.25,mid,.25,width,floor)
    long(far,end,rise-.25,mid,.25,width,floor)
    let edge=north
    for(const c of e.lifts){
      yield
      long(near,far,rise-.25,(edge+c.z-1.05)/2,.25,c.z-1.05-edge,floor)
      edge=c.z+1.05
    }
    long(near,far,rise-.25,(edge+south)/2,.25,south-edge,floor)
    if(buried){
      long(toe,end,-1.6,0,.4,20,0x444344)
      box(end,-1.6,0,.35,rise+1.6,7.2,0x87827d)
      for(const side of [-1,1])long(toe,end,-1.6,side*3.58,rise+1.3,.16,0x9d9990)
      // The well rises between two walls. Trains leave through the mouths on
      // either side, under the same slab as the platform.
      const mouth=s<0?-13:length+13,edge=s<0?0:length
      box(toe,4.42,0,.3,rise-4.67,7.32,0x9d9990)
      for(const side of [-1,1]){
        box(mouth,-1.6,side*9.38,.45,6.3,1.25,0x454448)
        box(mouth,-1.6,side*4.02,.45,6.3,.65,0x454448)
        box(mouth,4,side*6.55,.45,.7,4.41,0x454448)
        long(toe,end,4.42,side*6.83,.28,6.34,0x8d8b86)
        long(edge,end,-1.6,side*9.99,6.3,.25,0x90959c)
        long(edge,mouth,-1.85,side*6.8,.24,6.4,0x443f3c)
      }
    }
    if(!buried){
      for(const side of [-1,1]){
        const v=side*9.95
        long(toe,end,-1.7,v,1.7,.35,0x74777b)
        long(toe,end,0,v,.2,.35,frame)
        long(toe,end,4.7,v,.2,.35,frame)
        for(let x=0;x<Math.abs(end-toe);x+=4)box(toe+s*x,-1.7,v,.27,rise+1.7,.27,frame)
      }
    }
    const peak=terminal?1.42:e.stairsOnly?.94:0
    const overhang=buried?2.2:.4,inner=toe-s*overhang,outer=end+s*Math.max(overhang,peak?0:e.porch??0)
    if(peak){
      for(const z of [north,south]){
        glass.quad([inner,rise+4.3,z],[outer,rise+4.3,z],
          [outer,rise+4.3+peak,mid],[inner,rise+4.3+peak,mid],0x9ccade)
        for(let k=1;k<=4;k++)long(inner,outer,rise+4.25+peak*k/4,z+(mid-z)*k/4,.1,.1,frame)
        for(const x of [toe,end])glass.quad([x,rise+4.3,z],[x,rise+4.3,mid],
          [x,rise+4.3+peak,mid],[x,rise+4.3,z],0x9ccade)
      }
    }else{
      const [a,b]=[Math.min(inner,outer),Math.max(inner,outer)]
      long(inner,outer,rise+4.3,mid,.22,width+2*overhang,finish.fascia)
      solid.quad([a,rise+4.285,north-overhang],[a,rise+4.285,south+overhang],
        [b,rise+4.285,south+overhang],[b,rise+4.285,north-overhang],buried?0xa9a7a1:0x8f9599,[.85,.85,.85,.85])
      hallCeiling(solid,{l:l+.1,r:r-.1,back:north+.1,front:south-.1},rise+4.07,finish.ceiling)
      if(e.porch)for(const z of [mid-3.6,mid+3.6])long(end+s*(e.porch-1),end+s*(e.porch-.8),rise,z,4.3,.2,0x46525f)
      for(const z of [north,south])long(inner,outer,rise+4.16,z+Math.sign(z)*overhang,.36,.14,finish.fascia)
    }
    glass.box(toe,rise,mid,.08,4.3,width,0x9fbdd1)
    if(buried)cladWall(solid,'z',toe,north,south,rise,2.8,s<0?1:-1,finish.wall)
    for(let z=north+1.5;z<south;z+=1.5)box(toe,rise,z,.12,4.3,.09,frame)
    for(const h of [.12,2.45,4.16])box(toe,rise+h,mid,.14,.12,width,frame)
    floorJoints(solid,{l,r,back:north,front:south},rise+.002,[
      {l:Math.min(toe,top),r:Math.max(toe,top),back:lane-1.5,front:lane+1.5},
      ...e.lifts.map(c=>({l:Math.min(near,far),r:Math.max(near,far),back:c.z-1.05,front:c.z+1.05})),
    ],terminal?0xb5b2a9:finish.joint)
    for(const c of e.cars)sign('↕  Hissi · Hiss',[c.x-c.sign*1.15,rise+2.57,c.z],2.2,true)
    for(let x=0;x<Math.abs(end-toe);x+=3){
      yield
      for(const z of [north,south]){
        if(!e.entries.some(d=>d.side&&Math.abs(d.x-toe-s*x)<1.9))box(toe+s*x,rise,z,.18,4.3,.18,frame)
      }
      const u=toe+s*x
      if(peak)for(const z of [north,south]){
        solid.quad([u,rise+4.2,z],[u,rise+4.35,z],[u,rise+4.35+peak,mid],[u,rise+4.2+peak,mid],frame)
        box(u,rise+4.18,mid,.1,peak,.1,frame)
      }
      box(u,rise+4.1,mid,.16,.2,width,frame)
      if(peak)for(const z of [mid-2,mid+2])box(toe+s*x,rise+4,z,1.15,.12,.17,0xfffcde)
    }
    for(const z of [north,south]){
      yield
      const entry=e.entries.find(d=>d.side&&d.out===Math.sign(z))
      const pieces=entry?[[Math.min(toe,end),entry.x-1.5],[entry.x+1.5,Math.max(toe,end)]]:[[toe,end]]
      for(const [a,b] of pieces){
        glass.box((a+b)/2,rise,z,Math.abs(b-a),4.3,.06,0x9fbdd1)
        // Rastila's rooms stand along the north side of the west hall.
        const lined=buried||!peak&&z<mid
        if(lined)cladWall(solid,'x',z,Math.min(a,b),Math.max(a,b),rise,buried?2.8:2.4,z<mid?-1:1,finish.wall)
        if(!buried)long(a,b,rise+2.45,z,lined?.24:.1,lined?.3:.09,red)
      }
      // Timetables hang where the wall runs clear of doors and stairs.
      const board=top+s*(Math.abs(end-top)*.62)
      if(!entry&&Math.abs(end-top)>5)noticeCase(solid,'x',z+(z<mid?.14:-.14),board,rise,z<mid?1:-1)
    }
    if(peak&&e.porch){
      // Glass carried on past the door over the approach.
      const z=e.entries.find(d=>!d.side)?.z??mid,far=end+s*e.porch,count=Math.ceil(e.porch/4)
      for(const side of [-1,1]){
        const edge=z+side*3.3
        glass.quad([end,rise+3.7,edge],[far,rise+3.7,edge],[far,rise+4.7,z],[end,rise+4.7,z],0x9ccade)
        for(const k of [0,.5])long(end,far,rise+3.62+k,edge+(z-edge)*k,.1,.1,frame)
        for(let i=0;i<=count;i++){
          const x=end+s*(.4+(e.porch-.6)*i/count)
          if(i)box(x,rise,edge,.2,3.7,.2,frame)
          solid.quad([x,rise+3.6,edge],[x,rise+3.74,edge],[x,rise+4.74,z],[x,rise+4.6,z],frame)
        }
      }
      long(end,far,rise+4.62,z,.12,.12,frame)
      for(let i=1;i<=count;i++)box(end+s*(.4+(e.porch-.6)*i/count),rise+3.62,z,.1,.1,6.6,frame)
    }
    for(const z of [north,south]){
      yield
      long(toe,end,rise+3.1,z,.16,.22,frame)
      long(toe,end,rise+4.16,z,.18,.23,frame)
    }
    const front=e.entries.find(d=>!d.side)
    const panels=front?[[north,front.z-1.5],[front.z+1.5,south]]:[[north,south]]
    for(const [a,b] of panels){
      yield
      glass.box(end,rise,(a+b)/2,.08,4.3,b-a,0x9fbdd1)
      if(buried)cladWall(solid,'z',end,a,b,rise,2.8,s<0?-1:1,finish.wall)
      for(let z=a+1.5;z<b;z+=1.5)box(end,rise,z,.12,4.3,.09,frame)
    }
    for(const door of e.entries){
      yield
      const {x,z,side,out}=door
      if(e.streetLift&&side){
        const {x:lx,bottom}=e.streetLift
        box(lx+3.05,rise-.24,north-1.35,3.9,.24,2.7,white)
        sign('B  '+station.fi,[x,bottom+2.55,z-2.6],3.2,false,true)
      }
      for(const flank of [-1,1]){
        const u=x+(side?flank*1.52:0),v=z+(side?0:flank*1.52)
        box(u,rise,v,.15,3.2,.15,steel)
      }
      box(x,rise+2.52,z,side?3.2:.26,.12,side?.26:3.2,black)
      for(const face of [-1,1])sign('M  '+station.fi+'   '+door.label,
        [x+(side?0:face*.24),rise+2.78,z+(side?face*.24:0)],4.6,!side,true)
      if(door.bus)sign(door.label+'   Bussit · Bussar   '+door.bus,
        [x-(side?0:out*.24),rise+3.36,z-(side?out*.24:0)],5.4,!side)
    }
    sign(e.entries.map(d=>d.label).join('  ')+'   ↑   Ulos · Ut',[toe-s*1.5,2.8,0],4.3,true)
    if(e.stairs){
      const {from,to,count,z,bottom}=e.stairs,step=(to-from)/count
      for(let i=0;i<count;i++){
        const y=bottom+(rise-bottom)*(i+1)/count
        box(from+(i+.5)*step,y-.28,z,step,.28,2.1,0x9d9990)
      }
      for(const v of [-1,1]){
        const edge=z+v*1.05
        solid.quad([from,bottom,edge],[from,bottom+1,edge],[to,rise+1,edge],[to,rise,edge],steel)
      }
      long(to,end,rise-.24,z,.24,2.1,white)
    }
    for(const l of e.cars){
      yield
      const {sign:s,bottom}=l
      const car=new Group(),deck=new Batch(world)
      deck.box(l.x,-.14,l.z,2.2,.15,2.1,0x59636a)
      deck.box(l.x,2.3,l.z,2.2,.12,2.1,white)
      free.push(deck.finish(car));group.add(car)
      for(const side of [-1,1]){
        glass.box(l.x,bottom,l.z+side*1.05,2.2,rise-bottom+2.5,.08,0x9fcddd)
        for(const v of [-1,1])box(l.x+v*1.1,bottom,l.z+side*1.05,.11,rise-bottom+2.5,.11,steel)
      }
      glass.box(l.x+s*1.1,bottom,l.z,.08,rise-bottom+2.5,2.1,0x99aebe)
      sign('↕  Hissi · Hiss',[l.x-s*1.15,bottom+2.57,l.z],2.2,true)
      const leaves=[rise,bottom].map(y=>[-1,1].map(side=>{
        const leaf=new Group(),panel=new Batch(world)
        panel.box(l.x-s*1.1,y,l.z+side*.52,.06,2.3,1.04,steel)
        free.push(panel.finish(leaf));group.add(leaf)
        const [a,,b]=world([l.x,0,l.z]),[c,,d]=world([l.x,0,l.z+side])
        return (open:number)=>leaf.position.set((c-a)*open,0,(d-b)*open)
      }))
      cars.push(()=>{
        const state=l.car.state()
        car.position.y=state.y
        leaves.forEach((pair,i)=>pair.forEach(move=>move(state.doors[i])))
      })
    }
  }
  drawApproach(approach,solid,glass,z=>Math.abs(z)<11)
  for(const c of approach.canopies)drawCanopy(solid,c)
  const openings:Opening[]=[]
  if(windows)free.push(yield* colouredWindows(group,world,solid,...windows,9.9,1,openings))
  if(ultra)free.push(yield* layPaving(group,world,[0,length],half,buried?pavings.puotila:terminal?pavings.vuosaari:pavings.rastila))
  free.push(yield* band.finishing(group,world),yield* solid.finishing(group),yield* glass.finishing(group,.29))
  const sunny=roof&&letSunIn(group,roof,world,open)
  const lamplight=yield* platformLightSteps(group,{world,length},undefined,buried?'covered':'open',undefined,{half:half(length/2),openings,beyond:9.9})
  if(lamplight)free.push(lamplight)
  sunny?.()
  if(ultra){
    free.push(islandDirectory(group,world,station,line,furniture.filter(f=>f.kind==='map').map(f=>f.x)))
    // Feet leave their marks below the benches, and no two of them look alike.
    free.push(yield* layStains(group,world,furniture.filter(f=>f.seat).flatMap(({x},i)=>[
      {x:x+(i%3-1)*.4,z:i%2?.62:-.7,long:1.9+i%4*.3,wide:.8},{x:x-.5+(i%2)*.9,z:i%2?-.55:.6,long:.9,wide:.6}]),.004))
  }
  return {group,update(){for(const draw of cars)draw()},dispose(){
    for(const release of free)release()
    for(const map of labels.values())map.dispose()
  }}
}
