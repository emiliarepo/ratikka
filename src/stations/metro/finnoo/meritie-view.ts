import {type Steps} from '../../../core/works.js'
import {CircleGeometry,Group,Mesh,MeshBasicMaterial,ShapeUtils,Vector2} from 'three'
import {escalatorHeight} from '../../parts/escalator/index.js'
import type {HallAxis} from '../../parts/hall/axis.js'
import {hangSign} from '../../parts/hall/sign-plate.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {batchArtwork,paint} from '../../parts/platforms/finishes.js'
import {exitBoard,hallStrip,signSymbol,stationName} from '../../parts/platforms/wayfinding.js'
import {floorGuide,guideBend,type GuideBand} from '../../parts/platforms/floor-guide.js'
import {metroPylon} from '../../parts/platforms/pylon.js'
import {paneOpacity,reedGlass,smoke} from './glazing.js'
import type {HallFloor} from '../west/contact.js'
import type {Meritie} from './meritie.js'
import type {finnooWestPlan} from './west.js'

const stone=0xded9cc,steel=0xa9adaf,dark=0x292a30,light=0xfffdf3
type West=ReturnType<typeof finnooWestPlan>

export const guideBands:readonly GuideBand[]=[[-.5,.5,0x3b3d42],[-.56,-.5,0xfff1a4]]

/** Clip a grid line to a hall outline and the solids standing in it. */
export function spans(rings:readonly HallFloor['plan'][],at:number,swap:boolean){
  const cuts:number[]=[]
  for(const ring of rings)ring.forEach((p,i)=>{
    const q=ring[(i+1)%ring.length],[a,c]=swap?[p[1],p[0]]:p,[b,d]=swap?[q[1],q[0]]:q
    if((at<a)!==(at<b))cuts.push(c+(d-c)*(at-a)/(b-a))
  })
  cuts.sort((a,b)=>a-b)
  return Array.from({length:cuts.length>>1},(_,i)=>[cuts[2*i],cuts[2*i+1]] as const)
}

export function finnooRooms(group:Group,release:(()=>void)[]){
  return function room(axis:Pick<HallAxis,'place'>){
    const node=new Group(),mesh=new Batch(p=>p),panes=new Batch(p=>p)
    axis.place(node)
    group.add(node)
    release.push(()=>node.removeFromParent())
    function board(u:number,y:number,v:number,angle:number,label:'portalA'|'portalB'|'portalC'|'toLifts'|'left'|'right'|'C'|'change'|'return'|'A'|'B'|'A, B'|'M'|'WC',width=4.8){
      const side=angle===1||angle===-1
      const x=u-(side?angle*.046:0),z=v-(side?0:angle===2?-.046:.046)
      mesh.box(x,y-.016,z,side?.06:width+.04,width/8+.032,side?width+.04:.06,dark)
      if(typeof document==='undefined')return
      const map=batchArtwork(1024,128,c=>{
        if(label.startsWith('portal')||label==='toLifts'){
          hallStrip(c,0,128,'Finnoo','Finno',label==='toLifts'?undefined:label.slice(-1),{lift:true})
          return
        }
        stationName(c,0,64,'Finnoo','Finno')
        if(label==='change'||label==='return'){
          c.fillStyle='#fffcf4'
          c.fillRect(0,64,1024,64)
          c.fillStyle='#18202a'
          c.font='bold 43px sans-serif'
          c.fillText(label==='change'?'M  ↑  Vaihda hissiä  /  Byt hiss':'C  ↑  Vaihda hissiä  /  Byt hiss',32,112)
        }else if(label==='M'||label==='left'||label==='right'||label==='WC'){
          c.fillStyle='#fffcf4'
          c.fillRect(0,64,1024,64)
          if(label!=='WC'){
            signSymbol(c,label==='left'?'←':label==='right'?'→':'↑',0,64,64)
            signSymbol(c,'M',64,64,64)
          }else{
            c.fillStyle='#12689b'
            c.font='bold 54px sans-serif'
            c.fillText('WC',470,115)
          }
        }else exitBoard(c,64,64,label==='C'?['C','Finnoonsilta','Finnobron']:[label,'Meritie','Sjövägen'],'↑',0,1024,64,true)
      })
      release.push(hangSign(node,map,[u,y+width/16,v],angle*Math.PI/2,width))
    }
    function shell({plan,y,open}:HallFloor,top:number,glass:number[],rails:number[]=[],
      {floorPlan=plan,island,ceiling=dark}:{floorPlan?:HallFloor['plan'];island?:HallFloor['plan'];ceiling?:number}={}){
      const points=floorPlan.map(([x,z])=>new Vector2(x,z))
      const hole=island?.map(([x,z])=>new Vector2(x,z))
      for(const h of [y,top]){
        const outline=h===y?points:plan.map(([x,z])=>new Vector2(x,z))
        const corners=[...outline,...hole??[]]
        const p=(i:number):Point=>[corners[i].x,h,corners[i].y]
        for(const [a,b,c] of ShapeUtils.triangulateShape(outline,hole?[hole]:[])){
          mesh.quad(p(a),p(b),p(c),p(c),h===y?0xbab7b0:ceiling)
        }
      }
      // Clip the joints to each concave hall so no grid crosses a well.
      const rings=island?[floorPlan,island]:[floorPlan]
      for(const swap of [true,false]){
        const edges=floorPlan.map(p=>p[swap?1:0])
        for(let x=Math.ceil(Math.min(...edges));x<Math.max(...edges);x++)for(const [a,b] of spans(rings,x,swap)){
          const len=b-a,mid=(a+b)/2
          if(len>=.02)mesh.box(swap?mid:x,y+.001,swap?x:mid,swap?len:.012,.001,swap?.012:len,0x928e88)
        }
      }
      plan.forEach(([x,z],i)=>{
        if(open.includes(i)||rails.includes(i))return
        const [u,v]=plan[(i+1)%plan.length],len=Math.hypot(u-x,v-z)
        const p=(s:number,h:number):Point=>[x+(u-x)*s,h,z+(v-z)*s]
        if(glass.includes(i)){
          reedGlass(mesh,[x,z],[u,v],y,top,smoke,0x44484c,{panes,from:y,to:top})
          return
        }
        mesh.quad(p(0,y),p(1,y),p(1,top),p(0,top),stone,[.67,.67,1.05,1.05])
        const n=Math.ceil(len/1.55)
        for(let j=0;j<n;j++){
          const [a,,b]=p(j/n,y)
          for(let h=.56;h<top-y;h+=1.17)mesh.box(a,y+h,b,.034,.034,.034,0x827d75)
        }
      })
    }
    const pylon=(...at:Point)=>{release.push(metroPylon(node,mesh,at))}
    return {node,mesh,panes,box:mesh.box.bind(mesh),board,shell,pylon,*finishing():Steps{
      release.push(yield* mesh.finishing(node))
      if(!panes.empty)release.push(yield* panes.finishing(node,paneOpacity))
    }}
  }
}

export function* finishMeritie(group:Group,west:West,plan:Meritie){
  const {long,hall,V,B,A,run,foot,head,centre,depth,shaft,passage,lower,upper}=plan
  const release:(()=>void)[]=[]
  const room=finnooRooms(group,release)
  const corridor=room(west)
  corridor.shell(passage,V+west.roof,[])
  for(let i=0;i<22;i++){
    yield
    const u=i<10?22.6:22.6+(i-10)*.47
    corridor.box(u,V+4.12,-6.45-i,3.8,.046,.048,i%3===0?light:steel)
  }
  corridor.board(22.7,V+2.6,-7,0,'A, B',4.4)
  corridor.board(22.7,V+2.6,-7.08,2,'right',4.4)
  for(const z of [-7,-7.08])for(const x of [21.1,24.3])corridor.box(x,V+3.16,z,.032,1.03,.032,steel)
  yield* corridor.finishing()

  const shaftRoom=room(long)
  const {mesh,box,board}=shaftRoom
  // Länsimetro 55377448400 and 52515579847, looking down from B.
  // The three panel widths and alternating light slots follow the photographs.
  // Bay spacing and lamp heights are estimates.
  const height=(d:number)=>V+escalatorHeight(d,run,B-V)
  const p=(d:number,h:number,v:number):Point=>[d,height(d)+h,v]
  const concrete=typeof document==='undefined'?undefined:paint(512,512,c=>{
    const wash=c.createLinearGradient(0,0,0,512)
    wash.addColorStop(0,'#999890')
    wash.addColorStop(.14,'#f2f1e9')
    wash.addColorStop(.63,'#dad8cd')
    wash.addColorStop(1,'#888884')
    c.fillStyle=wash
    c.fillRect(0,0,512,512)
    for(let i=0;i<512;i++){
      c.fillStyle='rgba(77,65,56,'+(.022+.018*Math.sin(i*17))+')'
      c.fillRect(i,0,1,512)
    }
    const glow=c.createRadialGradient(256,240,4,256,240,160)
    glow.addColorStop(0,'#fffef7')
    glow.addColorStop(1,'rgba(255,254,247,0)')
    c.fillStyle=glow
    c.fillRect(0,0,512,512)
    c.fillStyle='#77746d'
    c.fillRect(0,0,1,512)
    c.fillRect(0,170,512,2)
    for(let x=32;x<512;x+=64)for(let y=26;y<512;y+=57){
      for(const offset of [2,0]){
        c.fillStyle=offset?'#fffef1':'#64615b'
        c.beginPath()
        c.arc(x,y+offset,2.4,0,2*Math.PI)
        c.fill()
      }
    }
  })
  const walls=new Batch(q=>q,concrete)
  const bays=16,panels=6,n=bays*panels
  for(let i=0;i<n;i++){
    yield
    const a=run*i/n,b=run*(i+1)/n
    mesh.quad(p(a,-.24,-3.1),p(a,-.24,3.1),p(b,-.24,3.1),p(b,-.24,-3.1),dark)
    mesh.quad(p(a,4.19,-3.1),p(a,4.19,3.1),p(b,4.19,3.1),p(b,4.19,-3.1),0x16161a)
    for(const s of [-1,1]){
      yield
      const z=s*3.1
      walls.quad(p(a,-.24,z),p(b,-.24,z),p(b,4.19,z),p(a,4.19,z),
        concrete?0xffffff:stone,undefined,(i+1)/panels,1,0,i/panels)
      mesh.quad(p(a,4.04,s*2.7),p(b,4.04,s*2.7),p(b,4.19,s*2.7),p(a,4.19,s*2.7),dark)
      mesh.quad(p(a,4.12,s*2.85),p(b,4.12,s*2.85),p(b,4.12,s*2.89),p(a,4.12,s*2.89),steel)
      if(i%panels===panels/2){
        box(a,height(a)+1.98,s*3.07,.15,.22,.07,dark)
        box(a,height(a)+2.05,s*2.96,.14,.055,.26,steel)
        box(a,height(a)+2.04,s*2.9,.15,.045,.18,0xffffff)
      }
    }
    for(const v of [-1.8,0,1.8]){
      yield
      const l=v-.9,r=v+.9
      mesh.quad(p(a,4.05,l),p(b,4.05,l),p(b,4.05,r),p(a,4.05,r),0x444449,[.84,.93,1,.95])
      mesh.quad(p(a,4.04,l),p(b,4.04,l),p(b,4.04,l+.02),p(a,4.04,l+.02),0x77777b)
    }
    mesh.quad(p(a,4.03,-2.7),p(a,4.03,2.7),p(a+.018,4.03,2.7),p(a+.018,4.03,-2.7),0x79797c)
    if(i%panels===1){
      const wide=i%(2*panels)===1
      const left=wide?-2.7:.9,start=wide?-1.9:1.52
      mesh.quad(p(a-.095,4,left),p(a+.095,4,left),p(a+.095,4,2.7),p(a-.095,4,2.7),0x101014)
      mesh.quad(p(a-.065,3.98,start),p(a+.065,3.98,start),p(a+.065,3.98,2.58),p(a-.065,3.98,2.58),light)
      if(!wide){
        const centre=p(a,4.01,.57)
        const rim=(angle:number)=>p(a+.085*Math.cos(angle),4.01,.57+.095*Math.sin(angle))
        for(let j=0;j<12;j++)mesh.quad(centre,rim(j*Math.PI/6),rim((j+1)*Math.PI/6),centre,steel)
      }
    }
  }
  release.push(yield* walls.finishing(shaftRoom.node),()=>concrete?.dispose())
  for(const [u,y,s,roof] of [[0,V,-1,V+4.19],[run,B,1,A+4.19]]){
    yield
    box(u,y+4.05,0,.045,.14,5.4,dark)
    for(const [l,r] of [[3.1,3.49],[5.51,5.7]])box(u+s*.025,y,(l+r)/2,.14,roof-y,r-l,steel)
    box(u+s*.012,y+2.92,4.5,.135,roof-y-2.92,2.02,dark)
    if(s>0)box(u,y+4.19,0,.14,roof-y-4.19,6.2,0x667882)
    for(const v of [-2.7,-.9,.9,2.7]){
      yield
      box(u+s*.14,y,v,.105,1.16,.11,steel)
      box(u+s*.2,y+1,v,.036,.095,.086,0xc43228)
    }
    for(const v of [-2,0,2])box(u+s*.74,y+3.1,v,.034,roof-y-3.1,.034,dark)
    board(u+s*.75,y+2.51,0,s,s>0?'M':'A, B')
    board(u+s*.64,y+2.51,0,-s,s>0?'A, B':'M')
    board(u+s*.19,y+2.56,4.5,s,s>0?'M':'A, B',2.1)
  }
  yield* shaftRoom.finishing()

  const street=room(hall),slab=street.box,roof=A+4.19
  street.shell(lower,roof,[8,10])
  street.shell(upper,roof,[4,5,7,8],[1])
  for(const [u,v,y,angle] of [[0,0,B,0],[29.25,8.82,A,-1]]){
    yield
    for(const s of [-1,1]){
      yield
      slab(u+(angle?0:s*2.35),y,v+(angle?s*2.35:0),angle?.42:.15,2.65,angle?.15:.42,steel)
      slab(u+(angle?0:s*1.35),y,v+(angle?s*1.35:0),.08,2.65,.08,dark)
    }
    for(const side of [-1,1]){
      yield
      const x=u+(angle?0:side*1.83),z=v+(angle?side*1.83:0)
      street.panes.box(x,y,z,angle?.052:.92,2.61,angle?.92:.052,smoke)
      for(const h of [.94,1.03,1.51])slab(x,y+h,z,angle?.067:.92,.029,angle?.92:.067,light)
    }
    slab(u,y+2.61,v,angle?.45:4.83,.69,angle?4.83:.45,steel)
    street.panes.box(u-(angle?.03:0),y+3.3,v+(angle?0:.03),angle?.06:4.83,roof-y-3.3,angle?4.83:.06,smoke)
    street.board(u+angle*.25,y+2.62,v+(angle?0:.25),angle,angle?'A':'B')
    street.board(u-angle*.25,y+2.62,v-(angle?0:.25),angle?1:2,angle?'portalA':'portalB')
  }
  for(let i=0;i<3;i++){
    yield
    const u=4.02+1.53*i
    slab(u,B,.09,1.5,2.66,.18,steel)
    slab(u-.56,B+1,.196,.05,.27,.055,dark)
    slab(u,B+1.68,.19,.16,.21,.03,0x444c57)
  }
  street.board(5.55,B+2.68,.22,0,'WC',4.6)
  for(const [u,y,s] of [[shaft-depth,B,-1],[shaft+depth,A,1]]){
    yield
    slab(u,y+2.72,5.45,.18,roof-y-2.72,4.2,0x47535d)
    for(const v of [3.4,5.53,7.53])slab(u,y,v,.13,roof-y,.16,steel)
    street.board(u+s*.2,y+2.56,5.45,s,s<0?'A':'B',4.1)
  }

  for(const z of [7.53,11.13]){
    yield
    const p=(u:number,h:number):Point=>[u,B+escalatorHeight(u-foot,head-foot,A-B)+h,z]
    for(let i=0;i<24;i++){
      yield
      const a=foot+(head-foot)*i/24,b=foot+(head-foot)*(i+1)/24
      street.mesh.quad(p(a,-.22),p(b,-.22),p(b,1),p(a,1),steel)
    }
  }
  slab((foot+head)/2,roof,centre,head-foot,.14,3.6,dark)
  slab((foot+head)/2,B,11.22,head-foot,roof-B,.14,stone)
  slab((foot+shaft+depth)/2,B,7.45,shaft+depth-foot,A-B,.14,0x434a4f)
  slab((shaft+depth+head)/2,A-.18,7.49,head-shaft-depth,1.14,.12,steel)
  slab((shaft+depth+head)/2,A+.96,7.49,head-shaft-depth,.06,.15,0x8e7051)
  slab((shaft+depth+foot)/2,roof,7.38,shaft+depth-foot,.12,.34,dark)
  // Both cars pass the upper floor in one glazed shaft with a dividing frame.
  for(const [v,w] of [[3.39,.08],[5.535,.05],[7.52,.08]])slab(shaft,B,v,2*depth,roof-B,w,0x47535d)
  for(const z of [7.4,11.31]){
    yield
    for(const u of [foot+.15,head-.15])slab(u,u<head?B:A,z,.18,roof-(u<head?B:A),.18,steel)
  }
  for(let i=0;i<19;i++)slab(foot+.35+i*.66,roof-.09,centre,.034,.07,4.1,i%5===1?light:steel)
  for(const [u,y,s] of [[foot,B,-1],[head,A,1]]){
    yield
    for(const v of [7.85,10.85])slab(u+s*.63,y+3.02,v,.046,roof-y-3.02,.046,steel)
    street.board(u+s*.63,y+2.53,centre,s,s<0?'A':'B',3.7)
    street.board(u+s*.52,y+2.53,centre,-s,s<0?'M':'A',3.7)
  }
  for(const v of [4.1,8.25,12.4])for(let u=-4;u<29;u+=3.6)slab(u,roof-.09,v,.18,.065,.18,light)
  for(let i=0;i<9;i++)slab(-23+i*2.1,roof-.1,26-i*1.9,.92,.063,.12,light)
  // Photographs show one narrow luminous line in the daylit halls.
  const line:readonly GuideBand[]=[[-.03,.03,0xffeeac]]
  const joint:Point=[0,B,5.46]
  floorGuide(street.mesh,[[-25.9,B,26.4],...guideBend([-25.9,B,26.4],[-5.7,B,9],joint,3),
    ...guideBend([-5.7,B,9],joint,[0,B,0],2),[0,B,0]],line,.006)
  floorGuide(street.mesh,[[0,B,4],...guideBend([0,B,4],[0,B,5.46],[4,B,5.46],1.4),[11.54,B,5.46]],line,.004)
  floorGuide(street.mesh,[[29.25,A,8.82],[19.3,A,8.82]],line,.006)
  floorGuide(street.mesh,[[13.86,A,5.46],...guideBend([13.86,A,5.46],[17,A,5.46],[21,A,8.82],1.6),
    ...guideBend([17,A,5.46],[21,A,8.82],[24,A,8.82],1.6)],line,.004)
  // Upper clock and the canopy over each threshold.
  slab(23.1,A+3.03,6,.053,roof-A-3.03,.053,dark)
  hallClock(group,release,hall.world(23.1,A+2.75,6),Math.atan2(-hall.dz,hall.dx)-Math.PI/2)
  slab(24.19,A-.23,8.6,10.12,.21,17.2,0x65696c)
  for(const {plan:edge,y} of plan.approaches){
    yield
    const underside=y===A?A-1.1:B-.22
    const points=edge.map(([x,z])=>new Vector2(x,z))
    const at=(i:number,h:number):Point=>[edge[i][0],h,edge[i][1]]
    for(const [a,b,c] of ShapeUtils.triangulateShape(points,[])){
      yield
      street.mesh.quad(at(a,y),at(b,y),at(c,y),at(c,y),0xaca9a3)
      street.mesh.quad(at(a,underside),at(b,underside),at(c,underside),at(c,underside),steel)
    }
    for(const swap of [true,false])for(let x=-4;x<51;x+=2)for(const [a,b] of spans([edge],x,swap))
      if(b-a>.1)slab(swap?(a+b)/2:x,y+.001,swap?x:(a+b)/2,swap?b-a:.016,.001,swap?.016:b-a,0x86837d)
    for(let i=0;i<edge.length;i++){
      yield
      const j=(i+1)%edge.length
      street.mesh.quad(at(i,y),at(j,y),at(j,underside),at(i,underside),steel)
    }
  }
  for(const x of plan.racks){
    yield
    for(const z of [-1.46,-.54])slab(x,B,z,.055,.83,.055,steel)
    slab(x,B+.83,-1,.055,.055,.98,steel)
  }
  for(const [x,z] of plan.piers)slab(x,B,z,.7,A-B-1.1,.7,0xaaa79f)
  for(const x of [30.1,37,44,50.4]){
    yield
    const from=x<40?5.7:x<48?12.23:10.4
    slab(x,A-1.87,(from+17)/2,.9,.77,17-from,stone)
  }
  for(const {x,z,w,d,y} of plan.stair){
    yield
    const landing=w===2&&d===2
    if(landing)slab(x,B,z,.7,y-B-.32,.7,stone)
    if(y>B)slab(x,y-.32,z,w,.32,d,0xbab7b0)
    if(landing)continue
    for(const side of [-1,1]){
      yield
      const a=x+(w===2?side*.96:0),b=z+(d===2?side*.96:0)
      slab(a,y,b,.045,1.04,.045,steel)
      slab(a,y+1,b,w===2?.07:w,.055,d===2?.07:d,steel)
    }
  }
  for(const [x,z,w,d] of [[41,7.58,.06,2],[42,6.58,2,.06],[47.6,8.58,2,.06],[48.6,7.58,.06,2]]){
    yield
    const h=x<45?A-(A-B)/3:B+(A-B)/3
    slab(x,h,z,w,1.07,d,steel)
  }
  const {rail}=plan
  for(let i=1;i<rail.length;i++){
    yield
    if(i===7)continue
    const [x,z]=rail[i-1],[u,v]=rail[i],n=Math.ceil(Math.hypot(u-x,v-z)/.125)
    for(const [lo,hi] of [[0,.21],[1.05,1.115]])
      street.mesh.quad([x,A+lo,z],[u,A+lo,v],[u,A+hi,v],[x,A+hi,z],steel)
    for(let j=0;j<n;j++)slab(x+(u-x)*j/n,A+.21,z+(v-z)*j/n,.032,.84,.032,steel)
  }
  // The side of the deck is closed up to its end, where it meets the bridge.
  for(const h of [.12,1.08])street.mesh.quad([49.86,A+h,10.16],[50.9,A+h,10.16],[50.9,A+h+.07,10.16],[49.86,A+h+.07,10.16],steel)
  for(let i=0;i<=7;i++)slab(49.86+1.04*i/7,A,10.16,.032,1.1,.032,steel)
  slab(40.13,A,17.12,21.75,.16,.12,steel)
  slab(40.13,A+1.05,17.12,21.75,.07,.08,steel)
  for(let x=29.4;x<51;x+=.16)slab(x,A+.16,17.12,.032,.89,.032,steel)
  // Narrow roof lights continue past the forked supports above the stair.
  for(let i=0;i<5;i++){
    yield
    const z=5.98+i*1.52
    slab(39.25,A+3.55,z,20,.14,1.26,0x928a80)
    for(const x of [31,36,41,46])slab(x,A+3.53,z,.13,.025,.13,light)
  }
  for(const x of [30,34.25,39,44.7,49])slab(x,A+3.43,9.02,.1,.12,7.36,steel)
  const [mx,mz]=plan.mast
  slab(mx,B,mz,.36,A-B+3.43,.36,steel)
  for(const x of [41,48.4])for(const z of [6,12]){
    yield
    street.mesh.quad([mx-.1,A+2.3,mz],[mx+.1,A+2.3,mz],[x+.1,A+3.55,z],[x-.1,A+3.55,z],steel)
  }
  for(let z=-4.95;z<0;z+=.36)slab(0,B+3.55,z,12,.06,.12,steel)
  slab(0,B+3.36,-5,12,.26,.12,dark)
  // B has straight roof framing. Only the raised A approach has forked posts.
  for(let x=-5.4;x<6;x+=1.2)slab(x,B+3.39,-2.55,.09,.16,4.9,dark)
  slab(0,B+3.32,-.28,11,.07,.08,light)
  for(const [x,y,z] of plan.posts){
    yield
    slab(x,y,z,.16,y===B?3.39:3.55,.16,steel)
    if(y===B)continue
    for(const direction of [-1,1]){
      yield
      const a=x+direction*2
      street.mesh.quad([x-.09,y+2.3,z],[x+.09,y+2.3,z],[a+.09,y+3.55,z],[a-.09,y+3.55,z],steel)
    }
  }
  const [px,pz]=plan.pylon
  street.pylon(px,B,pz)
  exterior(street,plan,roof)
  yield* street.finishing()
  return ()=>release.forEach(f=>f())
}

// Mapped shell bw737312588 in the hall frame. Dark reeded glass wraps the low
// escalator wing and the taller street block (ARK 1/2023, frames 036 and 048).
const shell:HallFloor['plan']=[[-10.1,-.12],[29.37,-.12],[29.37,17.35],[-5.1,17.4],[-23.8,35.2],[-34.8,23.8]]
function exterior({mesh,panes}:ReturnType<ReturnType<typeof finnooRooms>>,{A,B,shaft,depth,head}:Meritie,ceiling:number){
  const foot=B-2.6,low=A+4.7,high=A+7.6,step=4
  const wall=(a:readonly [number,number],b:readonly [number,number],from:number,to:number,floor?:number)=>
    reedGlass(mesh,a,b,from,to,smoke,undefined,floor===undefined?undefined:{panes,from:floor,to:ceiling})
  shell.forEach((a,i)=>{
    const b=shell[(i+1)%shell.length]
    if(i===0){
      wall(a,[-2.42,a[1]],foot,low,B)
      wall([-2.42,a[1]],[2.42,a[1]],B+3.3,low,B)
      wall([2.42,a[1]],[step,a[1]],foot,low,B)
      // The lift shaft parts the hall at B from the one at A.
      wall([step,a[1]],[shaft-depth,a[1]],foot,high,B)
      wall([shaft-depth,a[1]],[shaft+depth,a[1]],foot,high)
      wall([shaft+depth,a[1]],b,foot,high,A)
    }else if(i===1){
      wall(a,[a[0],6.4],foot,high,A)
      wall([a[0],6.4],[a[0],11.24],foot,A-1.1)
      wall([a[0],6.4],[a[0],11.24],A+3.3,high,A)
      wall([a[0],11.24],b,foot,high,A)
    }else if(i===2){
      wall(a,[head,a[1]],foot,high,A)
      wall([head,a[1]],[step,a[1]],foot,high)
      wall([step,a[1]],b,foot,low)
    }else wall(a,b,foot,low)
  })
  wall([step,-.12],[step,17.35],low,high)
  const roof=(plan:HallFloor['plan'],y:number)=>{
    const p=(i:number):Point=>[plan[i][0],y,plan[i][1]]
    for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(([x,z])=>new Vector2(x,z)),[]))
      mesh.quad(p(a),p(b),p(c),p(c),0x565b5e)
    plan.forEach((_,i)=>floorGuide(mesh,[p(i),p((i+1)%plan.length)],[[-.15,.15,0x2c2f33]],.02))
  }
  roof(shell,low)
  roof([[step,-.12],[29.37,-.12],[29.37,17.35],[step,17.35]],high)
}

export function hallClock(group:Group,release:(()=>void)[],point:Point,angle:number){
  if(typeof document!=='undefined'){
    const dial=paint(256,256,c=>{
      c.fillStyle='#25262a'
      c.fillRect(0,0,256,256)
      c.fillStyle='#f6f3eb'
      c.beginPath()
      c.arc(128,128,118,0,2*Math.PI)
      c.fill()
      c.translate(128,128)
      c.fillStyle='#222328'
      for(let i=0;i<60;i++){
        c.fillRect(-2,-110,4,i%5===0?18:7)
        c.rotate(Math.PI/30)
      }
      c.rotate(1.05)
      c.fillRect(-3,-96,6,104)
      c.rotate(-2)
      c.fillRect(-5,-66,10,75)
    })
    const clock=new Mesh(new CircleGeometry(.4,48),new MeshBasicMaterial({map:dial}))
    clock.position.set(...point)
    clock.rotation.y=angle
    group.add(clock)
    release.push(()=>{clock.removeFromParent();clock.geometry.dispose();clock.material.dispose();dial.dispose()})
  }
}
