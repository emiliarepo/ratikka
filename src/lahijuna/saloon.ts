import * as T from 'three'
import {passengerDisplays} from './passenger-displays.js'
import {batch,type Batch,type Vertex} from './batch.js'
import {centres,doors,floorAt,lengths,rise,seats,stairs,tread} from './interior.js'
import type {VehicleState} from '../tram/index.js'

const ivory=0xeeeae0,steel=0xb9c0c2,trim=0x56595d,shadow=0x292d32
const wine=0x8e2436,fabric=0x43424a,light=0xfff8d7,granite=0x85848a

// Form the seat shell from a transverse sweep through the lumbar curve.
const profile=[
  [-.242,.409],[-.244,.468],[-.214,.499],[.124,.467],[.16,.5],
  [.166,.637],[.149,.77],[.174,.955],[.194,1.128],[.218,1.149],
  [.25,1.138],[.263,1.094],[.222,.5],[.194,.392],[-.21,.378]
]
// Split at the seam so each concave side has one layer of fabric.
const sides=[
  {rim:[0,1,2,3,4,13,14],ink:0x75202e},
  {rim:[4,5,6,7,8,9,10,11,12,13],ink:fabric}
].map(({rim,ink})=>{
  const contour=rim.map(i=>new T.Vector2(profile[i][0],profile[i][1]))
  return {ink,faces:T.ShapeUtils.triangulateShape(contour,[]).map(face=>face.map(i=>rim[i]))}
})

function chair(b:Batch,x:number,y:number,z:number,f:number){
  const {box,rod,quad}=b
  const p=(s:number,j:number):Vertex=>[x+s*.219,y+profile[j][1],z+f*profile[j][0]]
  for(let j=0;j<profile.length;j++){
    const n=(j+1)%profile.length
    quad(p(-1,j),p(1,j),p(1,n),p(-1,n),j<4?wine:j<10?fabric:trim)
  }
  for(const s of [-1,1])for(const {faces,ink} of sides)for(const [a,b,c] of faces){
    const end=p(s,c)
    quad(p(s,a),p(s,b),end,end,ink)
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
      quad(contour[j],contour[n],face(n),face(j),0x6a1e2d)
      quad(face(j),face(n),mid,mid,wine)
    }
  }
  box(x,y+.363,z,.445,.069,.389,ivory)
  if(Math.abs(x)===.745)box(x,y+.17,z,.105,.34,.2,trim)
  if(x===-.295||x===.745){
    const u=x-.224*Math.sign(x),v=z+f*.205
    rod([u,y+.887,v],[u,y+1.058,v],.014,steel,8)
    rod([u,y+1.058,v],[u+.085*Math.sign(x),y+1.106,v],.014,steel,8)
  }
}

function deck(b:Batch,centre:number,half:number){
  const {box,rod}=b
  const ends=[-half,half]
  for(const {at,up} of stairs)for(const sign of [-1,1]){
    const z=sign*at-centre,d=sign*up
    if(Math.abs(z)>half)continue
    for(let n=0;n<3;n++){
      const v=z+d*n*tread
      ends.push(v)
      box(0,.6+rise*(n+1),v+d*.023,3.01,.012,.046,ivory)
      box(0,.6+rise*(n+.5),v,3.04,rise,.016,shadow)
    }
    for(const x of [-.095,.546]){
      const a:Vertex=[x,1.49,z-d*.08],p:Vertex=[x,2.01,z+d*.85]
      rod([x,.6,a[2]],a,.021,steel,10)
      rod(a,p,.022,steel,10)
      rod(p,[x,1.12,p[2]],.021,steel,10)
    }
  }
  ends.sort((a,b)=>a-b)
  for(let j=1;j<ends.length;j++){
    const a=ends[j-1],v=ends[j],z=(a+v)/2
    const y=.6+Math.round((floorAt(z+centre)-.6)/rise)*rise
    box(0,y-.06,z,3.135,.12,v-a,granite)
    for(const x of [-1.4,1.4])box(x,y+.04,z,.044,.08,v-a,steel)
  }
}

function vestibule(b:Batch,side:number,z:number){
  const {box,rod}=b
  box(side*1.516,.615,z,.16,.026,1.31,0xd7b532)
  box(side*1.27,2.98,z,.59,.22,1.39,ivory)
  for(let i=0;i<5;i++)box(side*(1.12+i*.045),2.866,z,.022,.012,1.14,trim)
  for(const d of [-1,1]){
    const v=z+.738*d
    box(side*1.458,1.79,v,.177,2.39,.135,ivory)
    box(side*1.35,1.75,v,.056,.71,.123,steel)
    box(side*1.31,1.96,v,.039,.096,.078,0xbf3226)
    box(side*1.31,1.55,v,.039,.093,.076,0x208760)
    const x=side<0?-.2:.68
    if(side<0){
      box(-.904,2.106,v,.44,.338,.095,ivory)
      box(-.904,2.106,v,.401,.304,.1,shadow)
      rod([-.904,1.627,v],[-.904,2,v],.025,steel,8)
      box(-.904,1.47,v,.162,.272,.128,0xe4751a)
      box(-.904,1.47,v,.135,.228,.139,shadow)
      box(-.904,1.51,v,.109,.098,.144,0x68a695)
    }
    const leg:Vertex=[x,1.63,v],top:Vertex=[x+side*.237,3.123,v]
    rod([x,.6,v],leg,.019,steel,10)
    rod(leg,top,.019,steel,10)
    rod(leg,[side*1.41,1.63,v],.019,steel,10)
    rod([x,.603,v],[x,.685,v],.045,trim,10)
    const w=Math.abs(side*1.4-x)
    box(x+side*w/2,1.041,v,w,.82,.039,0xb3bfc0)
    for(let k=0;k<3;k++)box(x+side*w/2,1.52+k*.107,v,w,.036,.025,0xd8dbd5)
  }
}

function accessibleBay(b:Batch,centre:number){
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
    box(-1.367,1.25,z,.098,.65,.431,fabric)
    box(-1.298,1.156,z,.102,.41,.42,wine)
    box(-1.298,.904,z,.102,.076,.42,steel)
  }
}

function room(i:number,glass:Batch){
  const b=batch(),{box,rod}=b
  const half=lengths[i]/2,centre=centres[i],end=i===0?-1:i===3?1:0
  deck(b,centre,half)
  const front=end<0?-half+3.89:-half,back=end>0?half-3.89:half
  const mid=(front+back)/2,len=back-front
  box(0,3.273,mid,3.145,.135,len,ivory)
  box(0,3.193,mid,.39,.025,len,steel)
  for(let j=0;j<Math.floor(len/1.49);j++){
    const z=front+.745+j*1.49
    box(0,3.172,z,.327,.023,1.418,light)
    for(const s of [-1,1])rod([s*.75,3.188,z],[s*.75,3.212,z],.086,light,12)
  }
  for(const side of [-1,1]){
    const openings=doors.filter(d=>d.section===i&&d.side===side).map(d=>d.z-centre)
    let start=front
    for(const stop of [...openings,back+.67]){
      const width=stop-.67-start,count=Math.max(1,Math.round(width/1.64)),pitch=width/count
      for(let j=0;j<count;j++){
        const z=start+(j+.5)*pitch,high=floorAt(z+centre)>.85
        const base=high?1.86:1.5,top=high?2.79:2.55
        box(side*1.51,(base+.6)/2,z,.135,base-.6,pitch,ivory)
        box(side*1.51,(top+3.22)/2,z,.141,3.22-top,pitch,ivory)
        box(side*1.51,(top+base)/2,z-pitch/2,.143,top-base,.209,ivory)
        for(const d of [-1,1]){
          box(side*1.488,(base+top)/2,z+d*(pitch/2-.117),.106,top-base,.049,shadow)
          box(side*1.488,d>0?top:base,z,.106,.066,pitch-.192,shadow)
        }
        box(side*1.413,base-.061,z,.125,.043,pitch,steel)
        if(high)continue
        for(const x of [1.01,1.422])rod([side*x,2.863,z-pitch/2],[side*x,2.863,z+pitch/2],.026,steel,8)
        for(let k=0;k<10;k++)box(side*1.22,2.856,z+pitch*(k/10-.45),.406,.024,.048,steel)
        rod([side*1.01,2.863,z-pitch/2],[side*1.326,3.2,z-pitch/2],.022,steel)
      }
      if(stop<back){
        vestibule(b,side,stop)
        for(const d of [-1,1]){
          const x=side<0?-.2:.68,v=stop+.738*d
          glass.quad([x,1.43,v],[side*1.415,1.43,v],[side*1.415,2.39,v],[x+.122*side,2.39,v],0x93bac3)
          rod([x+.122*side,2.39,v],[side*1.415,2.39,v],.014,steel,8)
        }
      }
      start=stop+.67
    }
    for(const sign of [-1,1]){
      if(sign===end)continue
      const x=side<0?-.949:1.168,w=side<0?1.21:.77
      box(x,2.13,sign*(half-.131),w,2.211,.259,ivory)
      for(let j=0;j<8;j++)box(x,2.88+j*.024,sign*(half-.265),w*.61,.011,.009,trim)
      for(let j=0;j<6;j++)box(x-side*(w/2-.022),2.14,sign*(half-.024-j*.039),.076,2.143,.029,trim)
    }
  }
  for(const door of doors)if(door.section===i&&door.side===1){
    const z=door.z-centre
    for(const d of [-1,1]){
      box(.13,2.978,z+d*.737,.955,.158,.113,steel)
      box(.13,3.124,z+d*.737,.151,.139,.055,trim)
    }
  }
  if(i===2)accessibleBay(b,centre)
  for(const seat of seats)if(seat.section===i)chair(b,seat.x,floorAt(seat.z),seat.z-centre,seat.facing)
  if(end){
    const at=(d:number)=>end*(half-d)
    box(0,2.178,at(3.88),3.12,2.15,.1,ivory)
    box(0,2.157,at(3.946),.906,2.083,.05,steel)
    box(0,2.157,at(3.976),.835,2.018,.024,0xd2cfc3)
    for(let j=0;j<8;j++)box(0,2.883+j*.021,at(3.993),.57,.013,.012,trim)
    box(.318,2.04,at(4.022),.107,.023,.078,steel)
    box(0,3.167,at(1.94),3.107,.12,3.88,shadow)
    box(0,3.02,at(.72),2.41,.2,1.44,shadow)
    box(0,1.06,at(1.94),3.13,.114,3.87,trim)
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

export function saloon(sections:{group:T.Group}[]){
  const surface=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x282728,shininess:12})
  surface.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance *= diffuseColor.rgb;')
  }
  const divider=new T.MeshBasicMaterial({transparent:true,opacity:.23,vertexColors:true,side:T.DoubleSide,depthWrite:false})
  const panels:T.BufferGeometry[]=[]
  const displays=passengerDisplays()
  const rooms=sections.map(({group},i)=>{
    const glass=batch()
    const mesh=new T.Mesh(room(i,glass),surface)
    const pane=glass.build()
    panels.push(pane)
    mesh.add(new T.Mesh(pane,divider))
    group.add(mesh)
    displays.attach(mesh,i)
    return mesh
  })
  return {
    visible(on:boolean){for(const room of rooms)room.visible=on},
    draw(state:VehicleState){
      surface.emissive.setScalar(.19+.55*(state.night??0))
      displays.draw(state)
    },
    dispose(){
      for(const room of rooms)room.geometry.dispose()
      displays.dispose()
      for(const m of [surface,divider,...panels])m.dispose()
    }
  }
}
