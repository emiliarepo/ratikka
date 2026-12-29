import {skyLight} from '../desk/light.js'
import * as T from 'three'
import {heater,upholstery,pile,tread as aisle,trainRibs,moulding,brushing,paneLight,railLight} from '../saloon/wear.js'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {attribute,diffuseColor,materialEmissive,max,select,varying,vec3,vec4} from 'three/tsl'
import {openSky,shelter} from '../../render/gpu/lit.js'
import {ownNumber} from '../../render/gpu/nodes.js'
import {initialLevel} from '../../render/levels.js'
import {lying,surfaceWater} from '../../render/materials.js'
import {mirror,place,roomOf,seatInk,sight,wall} from '../saloon/glass.js'
import {evenRows,windowFrom} from '../saloon/window.js'
import {dress,painted} from '../../render/dress.js'
import {passengerDisplays} from './passenger-displays.js'
import {batch,type Batch,type Vertex} from './batch.js'
import {lampLevel} from '../saloon/layout.js'
import {rise,sm5Interior,tread,type TrainInterior} from './interior.js'
import type {VehicleState} from '../artic/index.js'

const ivory=0xeeeae0,steel=0xb9c0c2,edging=0x56595d,shadow=0x292d32
const light=0xfff8d7

/** Colours and fittings of a saloon. */
export interface Trim {
  cushion:number,cushionSide:number,fabric:number,headrest:number,headrestEdge:number
  floor:number,partition:number,wall:number,frame:number
  /** x of the seats next to the aisle, which carry a handle, and of those on a leg. */
  handles:readonly number[],legs:readonly number[]
  /** Inner edges, left and right, of the stair rails, the door screens and the passage between cars. */
  rails:readonly [number,number],screens:readonly [number,number],passage:readonly [number,number]
  /** A light in the middle with spots beside it, or a strip along each side. */
  strips:boolean
  /** Shelves above every window, not only in the low part. */
  shelves:boolean
}
export const sm5Trim:Trim={cushion:0x8e2436,cushionSide:0x75202e,fabric:0x43424a,headrest:0x8e2436,headrestEdge:0x6a1e2d,
  floor:0x686b72,partition:0xb3bfc0,wall:ivory,frame:shadow,handles:[-.295,.745],legs:[-.745,.745],
  rails:[-.095,.546],screens:[-.2,.68],passage:[-.344,.783],strips:false,shelves:false}

// Form the seat shell from a transverse sweep through the lumbar curve.
const profile=[
  [-.242,.409],[-.244,.468],[-.214,.499],[.124,.467],[.16,.5],
  [.166,.637],[.149,.77],[.174,.955],[.194,1.128],[.218,1.149],
  [.25,1.138],[.263,1.094],[.222,.5],[.194,.392],[-.21,.378]
]
// Split at the seam so each concave side has one layer of fabric.
const sides=([
  {rim:[0,1,2,3,4,13,14],ink:'cushionSide'},
  {rim:[4,5,6,7,8,9,10,11,12,13],ink:'fabric'}
] as const).map(({rim,ink})=>{
  const contour=rim.map((i:number)=>new T.Vector2(profile[i][0],profile[i][1]))
  return {ink,faces:T.ShapeUtils.triangulateShape(contour,[]).map(face=>face.map(i=>rim[i]))}
})

function chair(b:Batch,x:number,y:number,z:number,f:number,trim:Trim){
  const {box,rod,quad}=b
  const p=(s:number,j:number):Vertex=>[x+s*.219,y+profile[j][1],z+f*profile[j][0]]
  for(let j=0;j<profile.length;j++){
    const n=(j+1)%profile.length
    quad(p(-1,j),p(1,j),p(1,n),p(-1,n),j<4?trim.cushion:j<10?trim.fabric:edging)
  }
  for(const s of [-1,1])for(const {faces,ink} of sides)for(const [a,b,c] of faces){
    const end=p(s,c)
    quad(p(s,a),p(s,b),end,end,trim[ink])
  }
  // Radiused head pads with a darker stitched edge.
  const contour:Vertex[]=[]
  for(let j=0;j<12;j++){
    const a=2*Math.PI*j/12,dx=Math.cos(a),dy=Math.sin(a)
    contour.push([x+Math.sign(dx)*Math.pow(Math.abs(dx),.28)*.173,
      y+1.15+Math.sign(dy)*Math.pow(Math.abs(dy),.28)*.131,z+f*.195])
  }
  for(const d of [-1,1]){
    const face=(j:number):Vertex=>{
      const [u,v,w]=contour[j]
      return [u,v,w+d*.056]
    }
    const mid:Vertex=[x,y+1.15,z+f*.195+d*.065]
    for(let j=0;j<12;j++){
      const n=(j+1)%12
      quad(contour[j],contour[n],face(n),face(j),trim.headrestEdge)
      quad(face(j),face(n),mid,mid,trim.headrest)
    }
  }
  box(x,y+.363,z,.445,.069,.389,ivory)
  if(trim.legs.includes(x))box(x,y+.17,z,.105,.34,.2,edging)
  if(trim.handles.includes(x)){
    const u=x-.224*Math.sign(x),v=z+f*.205
    rod([u,y+.887,v],[u,y+1.058,v],.014,steel,8)
    rod([u,y+1.058,v],[u+.085*Math.sign(x),y+1.106,v],.014,steel,8)
  }
}

function deck(b:Batch,centre:number,half:number,{stairs,floorAt,cabDepth,half:trainHalf}:TrainInterior,trim:Trim){
  const {box,rod}=b
  const ends=[-half,half]
  const partition=trainHalf-cabDepth
  for(const z of [-partition-centre,partition-centre])if(Math.abs(z)<half)ends.push(z)
  for(const {at,up} of stairs)for(const sign of [-1,1]){
    const z=sign*at-centre,d=sign*up
    if(Math.abs(z)>half)continue
    for(let n=0;n<3;n++){
      const v=z+d*n*tread
      ends.push(v)
      box(0,.6+rise*(n+1),v+d*.023,3.01,.012,.046,0xeaba39)
      box(0,.6+rise*(n+.5),v,3.04,rise,.016,shadow)
    }
    for(const x of trim.rails){
      const a:Vertex=[x,1.49,z-d*.08],p:Vertex=[x,2.01,z+d*.85]
      rod([x,.6,a[2]],a,.021,steel,10)
      rod(a,p,.022,steel,10)
      rod(p,[x,1.12,p[2]],.021,steel,10)
    }
  }
  ends.sort((a,b)=>a-b)
  for(let j=1;j<ends.length;j++){
    const a=ends[j-1],v=ends[j],z=(a+v)/2
    // The walking ramp passes halfway up a riser at the tread centre.
    // Each horizontal slab meets the top of that riser in both directions.
    const y=Math.min(1.12,.6+Math.ceil((floorAt(z+centre)-.6)/rise)*rise)
    // The cab is screened from the saloon lamps on either side of the partition.
    const cab=Math.abs(centre+z)>partition
    box(0,y-.06,z,3.135,.12,v-a,trim.floor,cab?8:5)
    for(const x of [-1.4,1.4])box(x,y+.04,z,.044,.08,v-a,steel)
  }
}

function vestibule(b:Batch,side:number,z:number,trim:Trim){
  const {box,rod}=b
  box(side*1.516,.615,z,.16,.026,1.31,0xd7b532)
  box(side*1.27,2.98,z,.59,.22,1.39,ivory)
  for(let i=0;i<5;i++)box(side*(1.12+i*.045),2.866,z,.022,.012,1.14,edging)
  for(const d of [-1,1]){
    const v=z+.738*d
    box(side*1.458,1.79,v,.177,2.39,.135,ivory)
    box(side*1.35,1.75,v,.056,.71,.123,steel)
    box(side*1.31,1.96,v,.039,.096,.078,0xbf3226)
    box(side*1.31,1.55,v,.039,.093,.076,0x208760)
    const x=trim.screens[side<0?0:1]
    if(side<0){
      box(-.904,2.106,v,.44,.338,.095,ivory)
      box(-.904,2.106,v,.401,.304,.1,shadow)
      rod([-.904,1.627,v],[-.904,2,v],.025,steel,8)
      box(-.904,1.47,v,.162,.272,.128,trim.strips?0x2b62b0:0xe4751a)
      box(-.904,1.47,v,.135,.228,.139,shadow)
      box(-.904,1.51,v,.109,.098,.144,0x68a695)
    }
    const leg:Vertex=[x,1.63,v],top:Vertex=[x+side*.237,3.123,v]
    rod([x,.6,v],leg,.019,steel,10)
    rod(leg,top,.019,steel,10)
    rod(leg,[side*1.41,1.63,v],.019,steel,10)
    rod([x,.603,v],[x,.685,v],.045,edging,10)
    const w=Math.abs(side*1.4-x)
    box(x+side*w/2,1.041,v,w,.82,.039,trim.partition)
    for(let k=0;k<3;k++)box(x+side*w/2,1.52+k*.107,v,w,.036,.025,0xd8dbd5)
  }
}

function accessibleBay(b:Batch,centre:number,trim:Trim){
  const {box,rod,quad}=b
  // Curved accessible WC, with the clear aisle beside its sliding door.
  const wall=(i:number,y:number):Vertex=>{
    const a=i/16*Math.PI/2
    return [-1.452+1.34*Math.sin(a),y,7.99-centre-1.446*Math.cos(a)]
  }
  for(let i=0;i<16;i++){
    quad(wall(i,.604),wall(i+1,.604),wall(i+1,2.91),wall(i,2.91),i===8?steel:ivory)
    rod(wall(i,1.46),wall(i+1,1.46),.021,steel,8)
    rod(wall(i,2.86),wall(i+1,2.86),.066,0xcacbc6,8)
  }
  box(-.783,1.76,8.48-centre,1.34,2.32,1.017,ivory)
  box(-.111,1.76,8.47-centre,.046,2.17,.913,steel)
  box(-.074,1.751,8.47-centre,.041,2.105,.854,0xdedfd8)
  box(-.041,2.64,8.65-centre,.018,.137,.24,0x1e3650)
  box(-.04,1.51,8.81-centre,.037,.126,.055,0x087757)
  for(let j=0;j<5;j++){
    const z=9.37-centre+j*.454
    box(-1.367,1.25,z,.098,.65,.431,trim.fabric)
    box(-1.298,1.156,z,.102,.41,.42,trim.cushion)
    box(-1.298,.904,z,.102,.076,.42,steel)
  }
}

interface Opening {at:number,left:number,right:number}
/** The windows between two doors or ends: the opening of each. */
export function openings(room:TrainInterior,centre:number,start:number,end:number):Opening[]{
  const {windows}=room
  if(typeof windows!=='number')return windows.map(({at,width})=>({at:at-centre,left:at-centre-width/2+.05,right:at-centre+width/2-.05}))
    .filter(w=>w.at>start&&w.at<end)
  const count=Math.max(1,Math.round((end-start)/windows)),pitch=(end-start)/count
  return Array.from({length:count},(_,j)=>{
    const at=start+(j+.5)*pitch
    return {at,left:at-pitch/2+.1045,right:at+pitch/2-.1045}
  })
}

/** A side window between its frames. */
interface Pane {side:number,left:number,right:number,base:number,top:number}
function paneGeometry(panes:readonly Pane[]){
  const position:number[]=[],edges:number[]=[],index:number[]=[]
  for(const {side,left,right,base,top} of panes){
    const i=position.length/3,x=side*1.53
    position.push(x,base,left,x,base,right,x,top,right,x,top,left)
    for(let k=0;k<4;k++)edges.push(base,top)
    index.push(i,i+1,i+2,i,i+2,i+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('edges',new T.Float32BufferAttribute(edges,2))
  g.setIndex(index)
  return g
}

function room(i:number,glass:Batch,panes:Pane[],plan:TrainInterior,trim:Trim){
  const {lengths,centres,doors,seats,floorAt,cabDepth}=plan
  const finishes=new Map([[trim.cushion,2],[trim.cushionSide,2],[trim.fabric,2],[trim.headrest,2],
    [trim.headrestEdge,2],[trim.partition,3],[steel,4],[trim.floor,5]])
  const b=batch(finishes),{box,rod}=b
  const half=lengths[i]/2,centre=centres[i],end=i===0?-1:i===lengths.length-1?1:0
  deck(b,centre,half,plan,trim)
  const front=end<0?-half+cabDepth:-half,back=end>0?half-cabDepth:half
  const mid=(front+back)/2,len=back-front
  box(0,3.273,mid,3.145,.135,len,trim.wall)
  if(trim.strips)for(const s of [-1,1])box(s*.62,3.196,mid,.07,.022,len,light)
  else box(0,3.193,mid,.39,.025,len,steel)
  if(!trim.strips)for(let j=0;j<Math.floor(len/1.49);j++){
    const z=front+.745+j*1.49
    box(0,3.172,z,.327,.023,1.418,light)
    for(const s of [-1,1])rod([s*.75,3.188,z],[s*.75,3.212,z],.086,light,12)
  }
  for(const side of [-1,1]){
    const gaps=doors.filter(d=>d.section===i&&d.side===side).map(d=>d.z-centre)
    let start=front
    for(const stop of [...gaps,back+.67]){
      const finish=stop-.67,row=openings(plan,centre,start,finish)
      for(const [j,{at:z,left,right}] of row.entries()){
        // The wall of this window reaches halfway to its neighbours.
        const from=j?(row[j-1].right+left)/2:start,to=j<row.length-1?(right+row[j+1].left)/2:finish
        const centreline=(from+to)/2,span=to-from
        const high=floorAt(z+centre)>.85
        const base=high?1.86:1.5,top=high?2.79:2.55
        panes.push({side,left,right,base,top})
        box(side*1.51,(base+.6)/2,centreline,.135,base-.6,span,trim.wall,high?7:6)
        box(side*1.51,(top+3.22)/2,centreline,.141,3.22-top,span,trim.wall)
        for(const [a,v] of [[from,left],[right,to]])box(side*1.51,(top+base)/2,(a+v)/2,.143,top-base,v-a,trim.wall)
        for(const [v,d] of [[left,-1],[right,1]]){
          box(side*1.488,(base+top)/2,v-d*.0125,.106,top-base,.049,trim.frame)
          box(side*1.488,d>0?top:base,z,.106,.066,right-left+.017,trim.frame)
        }
        box(side*1.413,base-.061,centreline,.125,.043,span,steel)
        if(high&&!trim.shelves)continue
        for(const x of [1.01,1.422])rod([side*x,2.863,from],[side*x,2.863,to],.026,steel,8)
        for(let k=0;k<10;k++)box(side*1.22,2.856,centreline+span*(k/10-.45),.406,.024,.048,steel)
        rod([side*1.01,2.863,from],[side*1.326,3.2,from],.022,steel)
      }
      if(stop<back){
        vestibule(b,side,stop,trim)
        for(const d of [-1,1]){
          const x=trim.screens[side<0?0:1],v=stop+.738*d
          glass.quad([x,1.43,v],[side*1.415,1.43,v],[side*1.415,2.39,v],[x+.122*side,2.39,v],0x93bac3)
          rod([x+.122*side,2.39,v],[side*1.415,2.39,v],.014,steel,8)
        }
      }
      start=stop+.67
    }
    for(const sign of [-1,1]){
      if(sign===end)continue
      const inner=trim.passage[side<0?0:1],w=1.5535-Math.abs(inner),x=inner+side*w/2
      box(x,2.13,sign*(half-.131),w,2.211,.259,trim.strips?trim.partition:ivory)
      for(let j=0;j<8;j++)box(x,2.88+j*.024,sign*(half-.265),w*.61,.011,.009,edging)
      for(let j=0;j<6;j++)box(x-side*(w/2-.022),2.14,sign*(half-.024-j*.039),.076,2.143,.029,edging)
    }
  }
  for(const door of doors)if(door.section===i&&door.side===1){
    const z=door.z-centre
    for(const d of [-1,1]){
      box(.13,2.978,z+d*.737,.955,.158,.113,steel)
      box(.13,3.124,z+d*.737,.151,.139,.055,edging)
    }
  }
  if(plan.wc!==undefined&&i===lengths.length/2)accessibleBay(b,centre-plan.wc,trim)
  for(const seat of seats)if(seat.section===i)chair(b,seat.x,floorAt(seat.z),seat.z-centre,seat.facing,trim)
  if(end){
    const at=(d:number)=>end*(half-d)
    box(0,2.25,at(cabDepth-.01),3.12,2.3,.1,trim.strips?trim.partition:ivory)
    box(0,2.157,at(cabDepth+.056),.906,2.083,.05,steel)
    box(0,2.157,at(cabDepth+.086),.835,2.018,.024,0xd2cfc3)
    for(let j=0;j<8;j++)box(0,2.883+j*.021,at(cabDepth+.103),.57,.013,.012,edging)
    box(.318,2.04,at(cabDepth+.132),.107,.023,.078,steel)
    box(0,1.06,at(cabDepth/2-.005),3.13,.114,cabDepth-.02,edging)
  }
  // Carry the luminaire colour through the city lighting at night.
  const geometry=b.build()
  const color=geometry.getAttribute('color'),p=geometry.getAttribute('position')
  const lamp=new T.Color(light)
  for(let j=0;j<color.count;j++){
    const x=Math.abs(p.getX(j)),y=p.getY(j)
    const lit=color.getX(j)===1&&Math.abs(color.getY(j)-lamp.g)<.001
    const shading=lit?2.45:y<1.17&&x>.4?.76:y>2.65?.99:1
    color.setXYZ(j,color.getX(j)*shading,color.getY(j)*shading,color.getZ(j)*shading)
  }
  return geometry
}

const finish=varying(attribute<'float'>('finishId','float')).setInterpolation('flat','first')
const wallTone=select(finish.equal(6),heater(.6,.9,1.55),heater(1.12,.74,1.55))
const cabFloor=aisle.mul(skyLight.mul(.39).add(.075))
const lining=select(finish.equal(8),cabFloor,select(finish.greaterThan(5),wallTone,1))
const materialTone=select(finish.equal(2),upholstery,select(finish.equal(3),moulding,
  select(finish.equal(4),brushing,select(finish.equal(5),aisle.mul(trainRibs.mul(.48).add(1)),lining))))
const fittings=select(finish.equal(4),railLight,select(finish.equal(2),pile,vec3(0)))

const edges=varying(attribute<'vec2'>('edges','vec2')).setInterpolation('flat','first')
const night=ownNumber<{night:number}>(m=>m.night)
// The backs stand in pairs, two to a window.
const view=windowFrom({...mirror,place,sight,sill:edges.x,lintel:edges.y,wall,dark:max(night,openSky.oneMinus()),clear:vec4(0),
  seats:evenRows(vec3(1.83,.16,.47),seatInk,.52,edges.x)})
function windows(trim:Trim){
  const strip=trim.strips?[.62,.035,99] as const:[0,.164,1.49] as const
  const m=new MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,fog:false})
  m.colorNode=view
  // Only passengers look through these, so no driver needs them dimmed.
  return Object.assign(m,{night:0,room:roomOf({seat:trim.headrest,wall:trim.wall,heights:[0,0,0,0],
    fittings:{glass:1.53,ceiling:3.19,driver:99,strip,rail:[1.01,2.863,99],light}})})
}

export function saloon(sections:{group:T.Group}[],plan:TrainInterior=sm5Interior,trim:Trim=sm5Trim){
  const surface=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x282728,roughness:.72})
  dress(surface,{colorNode:painted.mul(materialTone),emissiveNode:materialEmissive.mul(diffuseColor.rgb).add(fittings)},shelter)
  const divider=new T.MeshBasicMaterial({transparent:true,opacity:.23,vertexColors:true,side:T.DoubleSide,depthWrite:false})
  dress(divider,{colorNode:painted.add(paneLight)})
  const film=windows(trim),films:T.Mesh[]=[]
  const panels:T.BufferGeometry[]=[]
  const displays=passengerDisplays(plan)
  const rooms=sections.map(({group},i)=>{
    const glass=batch(),panes:Pane[]=[]
    const mesh=new T.Mesh(room(i,glass,panes,plan,trim),surface)
    const pane=glass.build(),outer=new T.Mesh(paneGeometry(panes),film)
    panels.push(pane,outer.geometry)
    films.push(outer)
    mesh.add(new T.Mesh(pane,divider),outer)
    group.add(mesh)
    displays.attach(mesh,i)
    return mesh
  })
  return {
    visible(on:boolean){for(const room of rooms)room.visible=on},
    draw(state:VehicleState){
      surface.emissive.setScalar(lampLevel(state.night))
      film.night=state.night??0
      // By day in dry weather there is nothing on them that a phone should pay for.
      for(const pane of films)pane.visible=!initialLevel.compact||Math.max(film.night,1-openSky.value,lying.value,surfaceWater.value)>.02
      displays.draw(state)
    },
    dispose(){
      for(const room of rooms)room.geometry.dispose()
      displays.dispose()
      for(const m of [surface,divider,film,...panels])m.dispose()
    }
  }
}
