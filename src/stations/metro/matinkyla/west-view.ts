import {Color,Group,Mesh,MeshBasicMaterial,PlaneGeometry,ShapeUtils,SRGBColorSpace,Vector2} from 'three'
import {drawnPicture} from '../../../render/drawn.js'
import {createEscalator,escalatorHeight} from '../../parts/escalator/index.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {floorGuide,guideRibs} from '../../parts/platforms/floor-guide.js'
import {hallStrip,liftPair} from '../../parts/platforms/wayfinding.js'
import {stoneEdge} from './stone.js'
import {westBanks,westEdge,westLevels,westLifts,westMouths,westWorld} from './west.js'

type Plan=[number,number]
const tiles=[0x243246,0x476879,0x839fa1,0x32465a,0x6a7285,0xa0ad7b,0x304559,0x517d88]

export function createMatinkylaWest(quality:'light'|'high',live=false){
  const floors:{y:number;plan:Plan[];open:number[]}[]=[]
  const group=new Group(),batch=new Batch(p=>p)
  group.position.set(...westWorld([0,0,0]))
  group.rotation.y=-7*Math.PI/8
  const [platform,turn,hall,street]=westLevels
  const roof=3.65
  const signs:(()=>void)[]=[]
  function sign(at:Point,yaw:number,width:number,letter?:string){
    if(typeof document==='undefined')return
    const map=drawnPicture(1024,128,paint=>{
      if(letter)hallStrip(paint,0,128,'Matinkylä','Mattby',letter,{lift:true})
      else liftPair(paint,128,'Matinkylä','Mattby')
    })
    map.colorSpace=SRGBColorSpace
    const mesh=new Mesh(new PlaneGeometry(width,width/8),new MeshBasicMaterial({map,fog:false}))
    mesh.position.set(...at)
    mesh.rotation.y=yaw
    group.add(mesh)
    signs.push(()=>{mesh.geometry.dispose();mesh.material.dispose();map.dispose()})
  }
  function wall(a:Point,b:Point,h:number,color:number){
    batch.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],color,[.69,.69,1,1])
  }
  function striped(a:Point,b:Point){
    const count=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/.22)
    const at=(i:number):Point=>[a[0]+(b[0]-a[0])*i/count,a[1]+(b[1]-a[1])*i/count,a[2]+(b[2]-a[2])*i/count]
    for(let i=0;i<count;i++)wall(at(i),at(i+1),roof,tiles[i%tiles.length])
  }
  // The omitted edges are open to an adjacent room, shaft or street.
  function room(y:number,plan:Plan[],open:number[],stripes:number[]=[]){
    floors.push({y,plan,open})
    const at=(i:number,h=0):Point=>[plan[i][0],y+h,plan[i][1]]
    for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])){
      batch.quad(at(a),at(b),at(c),at(c),0xd6cfc3)
      batch.quad(at(a,roof),at(b,roof),at(c,roof),at(c,roof),0xf3f2ee)
    }
    for(let i=0;i<plan.length;i++){
      if(open.includes(i))continue
      const a=at(i),b=at((i+1)%plan.length)
      if(stripes.includes(i))striped(a,b)
      else stoneEdge(batch,plan,i,y,roof,0xc6bfb5)
    }
  }
  // Keep the glazed overlight and mullions above the clear walking height.
  batch.box(3,platform+2.55,-.36,.16,1.1,10.96,0x35434d)
  wall([1.98,platform+2.45,-5.84],[3,platform+2.45,-5.84],1.2,0x35434d)
  for(let i=0;i<=8;i++)batch.box(2.89,platform+2.55,-5.84+i*1.37,.06,1.1,.07,0x22292c)
  batch.box(2.87,platform+2.45,-.36,.12,.16,10.96,0xe6462a)
  sign([2.77,platform+2.92,-.36],-Math.PI/2,6,'D E')
  // Meet the tapered island's actual west edge, including the skew across its width.
  room(platform,[[westEdge(-5.84),-5.84],[6.16,-5.84],[6.16,-.24],[27.2,-.24],[27.2,.16],
    [27.2,5.12],[westEdge(5.12),5.12]],[1,4,6])
  for(const v of [-5.84,5.12])batch.box(westEdge(v),platform,v,.06,roof,.06,0x35434d)
  room(turn,[[27.94,-5.84],[37.6,-5.84],[37.6,21.39],[39.09,21.39],[39.09,26.99],
    [32.4,26.99],[32.4,-.24],[27.94,-.24]],[3,7])
  room(hall,[[29.5,.16],[36,.16],[36,7.8],[70,17.1],[70,21.14],[80.4,21.14],
    [80.4,15.47],[102.8,15.47],[102.8,20.15],[85.39,20.15],[85.39,21.14],
    [85.39,26.74],[63.52,26.74],[63.52,21.39],[65.4,21.39],[65.4,20.6],
    [29.5,10.8],[29.5,5.12]],[7,10,12,17],[11,4])
  room(street,[[104.63,21.14],[105.1,21.14],[105.1,20.15],[105.1,15.47],
    [107.1,15.47],[111.85,15.47],[111.85,21.14],[111.85,26.74],[104.63,26.74]],
    [2,4,6,8],[7,3])
  // Sloped vestibules meet the two different terrain heights at the doors.
  function apron(a:Point,b:Point,c:Point,d:Point){
    batch.quad(a,b,c,d,0xcac4bb)
    const top=([x,y,z]:Point):Point=>[x,y+roof,z]
    batch.quad(top(a),top(b),top(c),top(d),0xf0f0ee)
    wall(a,d,roof,0x35485c)
    wall(b,c,roof,0x35485c)
    const band=(p:Point,h:number):Point=>[p[0],p[1]+h,p[2]]
    for(const [start,end,side] of [[a,d,1],[b,c,-1]] as const){
      const cross=start[0]===end[0]
      function edge(t:number,h:number,inset:number):Point{
        const d=side*inset
        return [start[0]+(end[0]-start[0])*t+(cross?d:0),
          start[1]+(end[1]-start[1])*t+h,start[2]+(end[2]-start[2])*t+(cross?0:d)]
      }
      const panels=Math.ceil(Math.hypot(end[0]-start[0],end[2]-start[2])/1.35)
      for(let i=0;i<panels;i++){
        const l=(i+.03)/panels,r=(i+.97)/panels
        wall(edge(l,.15,.02),edge(r,.15,.02),2.37,0x597686)
        wall(edge(l,1.04,.03),edge(r,1.04,.03),.07,0xf3db9a)
        wall(edge(l,2.58,.04),edge(r,2.58,.04),.12,0xfff1cf)
        wall(edge(l,2.76,.02),edge(r,2.76,.02),roof-2.76,0x996c49)
      }
    }
    wall(band(c,2.65),band(d,2.65),.23,0xd53529)
    wall(band(c,2.88),band(d,2.88),roof-2.88,0x303b45)
  }
  const {D,E}=westMouths
  apron([111.85,street,D.left],[111.85,street,D.right],[D.lip,D.y,D.right],[D.lip,D.y,D.left])
  apron([E.left,street,15.47],[E.right,street,15.47],[E.right,E.y,E.lip],[E.left,E.y,E.lip])
  // Line the cut through the outer building. Meet the packed street grade.
  for(const mouth of [D,E]){
    const {left,right,lip,end,y,grade}=mouth
    const at=(d:number,w:number,h=y+2.65):Point=>mouth===D?[d,h,w]:[w,h,d]
    batch.quad(at(lip,left,y),at(lip,right,y),at(end,right,grade),at(end,left,grade),0xb9b4ab)
    wall(at(end,left,grade-.12),at(end,right,grade-.12),.12,0x948e87)
    sign(at(end,(left+right)/2,y+3.01),mouth===D?Math.PI/2:Math.PI,right-left,mouth===D?'D':'E')
    batch.quad(at(lip,left),at(lip,right),at(end,right),at(end,left),0xe5e2dc)
    for(const w of [left,right]){
      const a=at(lip,w),b=at(end,w)
      wall([a[0],y-.25,a[2]],[b[0],y-.25,b[2]],2.90,0x35485c)
    }
  }
  sign([113.91,8.67147+3.01,23.94],-Math.PI/2,5.55,'D')
  sign([109.475,8.50687+2.96,11.50],0,4.7,'E')
  for(const [bank,pair] of westLifts.entries()){
    const low=bank?hall:platform,high=bank?street:hall
    const left=bank?102.8:27.2,right=bank?105.1:29.5
    const mid=(pair[0].v+pair[1].v)/2
    for(const [x,y,side] of [[left,low,-1],[right,high,1]]){
      const half=bank?2.34:2.48
      wall([x,y+2.8,mid-half],[x,y+2.8,mid+half],roof-2.8,0x263646)
      sign([x+side*.08,y+3.27,mid],side*Math.PI/2,half*1.94)
      batch.box(x,y,mid,.13,2.8,2*half-4.25,0x34445b)
      for(const s of [-1,1])batch.box(x,y,mid+s*(half-.045),.128,2.8,.09,0x34445b)
    }
  }
  for(const v of [0,5,10,15,20,24]){
    batch.box(35,turn+roof-.09,v,4.9,.08,.19,0x353639)
    for(const u of [33.5,35,36.5])batch.box(u,turn+roof-.11,v,.28,.015,.11,0xfffcf0)
  }
  for(let u=36;u<67;u+=4){
    const v=10.4+(u-36)*.273
    batch.box(u,hall+roof-.09,v,.32,.08,2.45,0x30333a)
    batch.box(u,hall+roof-.11,v,.17,.015,2.24,0xfffcf0)
  }
  for(const u of [65.6,72,78,84])batch.box(u,hall,25.9,.45,roof,.45,0xf5f2ee)
  for(const u of [67,73,79,84,108,111]){
    const y=u>100?street:hall
    batch.box(u,y+roof-.09,23.94,.18,.07,5.45,0x32353b)
    for(const v of [22,24,26])batch.box(u,y+roof-.11,v,.11,.015,.24,0xfffcf0)
  }
  const banks=westBanks.map(({from,to,v,low,high},i)=>{
    const run=to-from,rise=high-low
    const bank=createEscalator({run,rise,width:5.4,lanes:3,quality})
    bank.group.position.set(from,low,v-.9)
    group.add(bank.group)
    const count=Math.ceil(run/.27)
    for(let j=0;j<count;j++){
      const section=(k:number,side:number,h=0):Point=>[from+run*k/count,
        low+escalatorHeight(run*k/count,run,rise)+h,v+side*(i===0&&side===1?2.78:2.8)]
      const tint=new Color(0xffaf63).lerp(new Color(0x9a417e),j/count).getHex()
      for(const side of [-1,1]){
        wall(section(j,side,-.22),section(j+1,side,-.22),roof+.22,i===0?tint:tiles[j%tiles.length])
      }
      for(const h of [-.22,roof])batch.quad(section(j,-1,h),section(j,1,h),section(j+1,1,h),
        section(j+1,-1,h),h<0?0x303135:i===0?0x61514e:0xf4f3ec)
    }
    return bank
  })
  const cars=westLifts.map((pair,i)=>pair.map(({u,v})=>{
    const low=i?hall:platform,high=i?street:hall
    const left=i?102.8:27.2,right=i?105.1:29.5
    for(const side of [-1,1]){
      const z=v+side*1.14
      wall([left,low,z],[right,low,z],high-low+roof,0x334553)
      for(const [x,y] of [[left,low],[right,high]]){
        batch.box(x,y,v+side*.98,.14,2.5,.26,0x838d92)
        batch.box(x,y+2.5,v+side*.53,.14,.29,1.06,0x283b53)
      }
    }
    wall([left,low+roof,v-1.14],[left,low+roof,v+1.14],high-low,0x545e68)
    wall([right,low,v-1.14],[right,low,v+1.14],high-low,0x545e68)
    if(live)return
    const car=new Group(),cab=new Batch(p=>p)
    cab.box(0,-.09,0,2.3,.09,2.24,0x9fa7a9)
    cab.box(0,2.36,0,2.3,.09,2.24,0xfffdf4)
    for(const sign of [-1,1])cab.box(0,0,sign*1.09,2.3,2.36,.05,0xb6bfc2)
    car.position.set(u,low,v)
    group.add(car)
    const dispose=cab.finish(car)
    return {dispose,move(y:number){car.position.y=Math.max(low,Math.min(high,y))}}
  }))
  // Ribs lead from both doors to the banks and lifts, and on to the island.
  const ribs=guideRibs([-.09,0,.09],.038,0x626563)
  const guide=(y:number,...path:Plan[])=>floorGuide(batch,path.map(([u,v])=>[u,y,v]),ribs)
  const upper=(westLifts[1][0].v+westLifts[1][1].v)/2,lower=(westLifts[0][0].v+westLifts[0][1].v)/2
  guide(street,[111.8,23.94],[105.8,23.94])
  guide(street,[109.47,15.6],[109.47,23.94])
  guide(street,[109.47,upper],[106.3,upper])
  guide(hall,[84.2,23.94],[64.7,24.19])
  guide(hall,[101.5,upper],[82.9,upper],[82.9,23.96])
  guide(hall,[67.9,24.15],[67.9,18.81],[39.05,10.91],[33.8,9.4],[33.04,7.9],[33.04,lower],[30.8,lower])
  guide(turn,[37.9,24.19],[35,24.19],[35,-3.04],[29.1,-3.04])
  guide(platform,[25.9,lower],[4,lower])
  const release=batch.finish(group)
  return {group,floors,moveLift(bank:0|1,index:0|1,y:number){cars[bank][index]?.move(y)},
    update(seconds:number){for(const b of banks)b.update(seconds)},
    dispose(){group.removeFromParent();release();for(const releaseSign of signs)releaseSign();for(const b of banks)b.dispose();for(const car of cars.flat())car?.dispose()}}
}
