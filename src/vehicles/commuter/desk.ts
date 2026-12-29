import type {TrainStock} from '../train-type.js'
import { footwell } from '../desk/footwell.js';
import * as T from 'three'
import {dress} from '../../render/dress.js'
import {abs,diffuseColor,float,positionGeometry as p,smoothstep,varying,vec3} from 'three/tsl'
import {skyLight,throughCab} from '../desk/light.js'
import {type Shape,shelter} from '../../render/gpu/lit.js'
import type {DeskAction as AnyAction} from '../desk/parts.js'
import type {CarSection} from '../artic/index.js'
import {batch,type Vertex} from './batch.js'
import {instruments} from './instruments.js'

// Both desks face local -Z, including the reversed car at the far end.
const deskLighting:Shape=light=>{
  shelter(light)
  const incoming=throughCab(p,skyLight,p.z.sub(.48),float(.30),float(1.31),float(3.02))
  // The wings turn towards the driver. Light on the shelf follows their rake.
  const at=varying(p)
  const depth=at.z.sub(abs(at.x).mul(.29)).sub(1.29)
  const spill=smoothstep(1.72,1.83,at.y).mul(smoothstep(.015,.39,abs(depth)).oneMinus())
  const switches=smoothstep(.02,.068,at.y).mul(smoothstep(.22,.38,at.y).oneMinus())
  const shelf=smoothstep(.008,.066,diffuseColor.g).mul(smoothstep(1.84,1.88,at.y).oneMinus())
  const lamps=vec3(.035,.076,.109).mul(spill).mul(shelf).add(diffuseColor.rgb.mul(switches).mul(1.25))
  light.indirectDiffuse.addAssign(diffuseColor.rgb.mul(incoming).mul(.61).add(lamps.mul(skyLight.oneMinus())))
}

type DeskAction=Exclude<AnyAction,'wiper'>

function consoleBody(stock:TrainStock){
  const b=batch(),{box,rod}=b
  const old=stock==='sm2',modern=stock==='sm7'
  const body={sm2:0xbab5a5,sm4:0x40464b,sm5:0x46525b,sm7:0x304866}[stock]
  const edge=old?0x574738:0x27323b,pad=0x181c23,steel=0xa8afb0
  footwell(b.quad,0,1.12,1.31,.45,1.03)
  box(0,1.34,1.01,2.86,.93,.6,body)
  // The straight support ends behind the concave edge on the newest desk.
  const inset=modern?.05:0
  box(0,1.77,1.33-inset,2.84,.104,.83-2*inset,edge)
  box(0,1.825,1.33-inset,2.83,.012,.825-2*inset,body)
  box(0,1.68,1.73-2*inset,.54,.18,.04,edge)
  if(stock==='sm5'){
    for(let i=0;i<5;i++)for(let j=0;j<7;j++)box((j-3)*.06,1.70-i*.026,1.755,.041,.013,.002,steel)
    // Recessed writing shelf, sprung clip and service card.
    box(0,1.835,1.534,.287,.008,.35,edge)
    box(0,1.841,1.54,.21,.003,.29,0xe5e5d9)
    box(0,1.849,1.399,.084,.013,.017,steel)
    for(let i=0;i<12;i++){
      box(-.027,1.843,1.43+i*.017,.126,.001,.002,0x596573)
      box(.066,1.843,1.43+i*.017,.035,.001,.002,0x596573)
    }
  }else if(old){
    box(0,1.834,1.534,.554,.005,.413,0x75797a)
    box(0,1.69,1.764,.552,.264,.026,pad)
    for(let i=-9;i<=9;i++)box(i*.028,1.69,1.779,.008,.241,.006,0x373434)
    rod([0,1.836,1.658],[0,1.882,1.658],.06,steel,16)
  }else if(modern){
    // Curved front edge of the blue writing desk, returned into the wings.
    for(let i=-8;i<8;i++){
      const point=(k:number,h:number):Vertex=>[k*.035,h,1.718+k*k*.002]
      b.quad([i*.035,1.843,1.31],point(i,1.843),point(i+1,1.843),[(i+1)*.035,1.843,1.31],body)
      b.quad(point(i,1.71),point(i+1,1.71),point(i+1,1.843),point(i,1.843),edge)
    }
    for(let i=-3;i<=3;i++)box(i*.049,1.856,1.418,.043,.024,.046,i===0?0xd39b32:pad)
  }else{
    // Empty sprung tablet cradle on the Sm4.
    box(0,1.846,1.575,.346,.028,.343,pad)
    for(const s of [-1,1]){
      box(s*.158,1.87,1.574,.023,.024,.34,0x65696b)
      box(0,1.869,1.575+s*.156,.285,.017,.012,steel)
    }
    for(let i=0;i<6;i++)box(0,1.615+i*.022,1.754,.474,.01,.009,pad)
  }
  for(const s of [-1,1]){
    box(s*.81,1.28,1.6,1.05,1,.43,body)
    box(s*.79,1.813,1.64,1.035,.04,.45,edge)
    box(s*.79,1.835,1.64,1.022,.008,.438,old?0x908679:modern?body:0x52595d)
    if(!old)box(s*.389,1.848,1.765,.207,.04,.32,pad)
    for(const x of [.3,.68,.94])for(const z of [1.459,1.828])rod([s*x,1.84,z],[s*x,1.844,z],.005,steel)
    // Slanted pillars, inner seal and demister vents below the glass.
    for(const d of [0,.064])rod([s*(1.34-d),1.81,1.36],[s*(.95-d),3.02,.52],.067,d?pad:body,8)
    for(let i=0;i<13;i++)box(s*(.055+i*.039),1.825,.954,.025,.02,.14,pad)
  }
  if(!old){
    box(.39,1.87,1.754,.046,.009,.246,0x969da4)
    box(.39,1.876,1.754,.033,.005,.238,0x080c10)
    for(let i=-4;i<=4;i++)box(.349,1.87,1.754+i*.029,.024,.004,.004,i>0?0xc5533f:0xd9e1d9)
  }
  // Handset, coiled lead and gooseneck microphone.
  box(-.697,1.872,1.65,.23,.068,.096,pad)
  for(const x of [-.786,-.61])rod([x,1.897,1.639],[x,1.955,1.664],.044,0x11151a,12)
  rod([-.792,1.956,1.664],[-.61,1.956,1.664],.022,pad,12)
  let a:Vertex=[-.788,1.93,1.66]
  const turns=old?28:48
  for(let j=1;j<=turns;j++){
    const t=j/turns
    const p:Vertex=[-.79+.01*Math.sin(j*1.6),1.92-.32*t*t,1.68+.26*Math.sin(t*1.57)+.009*Math.cos(j*1.6)]
    rod(a,p,.004,pad,5)
    a=p
  }
  rod([-.398,1.84,1.453],[-.42,2.16,1.57],.006,pad)
  rod([-.42,2.16,1.57],[-.386,2.23,1.62],.007,pad)
  rod([-.386,2.23,1.62],[-.36,2.259,1.665],.016,pad,10)
  for(let i=0;i<4;i++)for(let j=0;j<3;j++){
    const x=-.545+i*.054,z=1.48+j*.045
    box(x,1.844,z,.049,.015,.04,pad)
    box(x,1.854,z,.036,.012,.028,[0x50625a,0xd66c20,0xa5342e,0xd1d2c8][(i+j)%4])
  }
  return b.build()
}

function control(action:DeskAction,stock:TrainStock){
  const b=batch(),{box,rod}=b
  const black=0x171b20
  if(action==='lever'&&stock==='sm2'){
    // A rotating power wheel with a spinner. Its hub shares the drag target.
    const rim=(i:number,j:number):Vertex=>{
      const a=i*Math.PI/16,b=j*Math.PI/3,r=.179+.014*Math.cos(b)
      return [r*Math.cos(a),.014*Math.sin(b),r*Math.sin(a)]
    }
    for(let i=0;i<32;i++)for(let j=0;j<6;j++)
      b.quad(rim(i,j),rim(i,j+1),rim(i+1,j+1),rim(i+1,j),black)
    rod([0,-.065,0],[0,.015,0],.034,black,12)
    box(0,0,0,.35,.017,.035,black)
    box(0,0,.088,.035,.017,.176,black)
    rod([.138,0,.113],[.138,.061,.113],.021,black,10)
  }else if(action==='lever'||action==='reverse'){
    const h=action==='lever'?.149:.08
    rod([0,-.021,0],[0,h,0],.011,0xb3b6b1,12)
    rod([0,h-.065,0],[0,h,0],.026,black,16)
    rod([0,h-.02,0],[0,h+.012,0],.031,0x30363c,16)
    rod([0,h+.012,0],[0,h+.017,0],.024,black,16)
  }else if(action==='emergency'){
    rod([0,0,0],[0,.016,0],.046,0xf5c720,20)
    rod([0,.016,0],[0,.056,0],.019,0x9c1313,16)
    rod([0,.05,0],[0,.071,0],.04,0xc41c1b,24)
    rod([0,.071,0],[0,.076,0],.035,0xf43a28,24)
  }else{
    box(0,.01,0,.077,.022,.069,black)
    box(0,.026,0,.064,.021,.054,{bell:0xe9a420,doors:0x14ac6b,power:0xe0ded6,brake:0xca3522}[action])
    const bars=action==='doors'?2:1
    for(let i=0;i<bars;i++)box((i-(bars-1)/2)*.014,.037,0,.006,.002,.025,black)
  }
  return b.build()
}

export function cabDesk(sections:CarSection[],stock:TrainStock,back:number,doors:readonly number[]){
  const panel=instruments(doors,stock)
  const display=new T.MeshBasicMaterial({map:panel.texture,toneMapped:false})
  const body=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.66})
  const frame=new T.MeshStandardMaterial({color:0x222a30,roughness:.45})
  dress(body,{},deskLighting)
  dress(frame,{},shelter)
  const cabinet=new T.BoxGeometry(.923,.394,.11)
  const base=consoleBody(stock)
  const faces=[-1,0,1].map((s,i)=>{
    const plane=new T.PlaneGeometry(.902,.361)
    const uv=plane.getAttribute('uv')
    for(let j=0;j<uv.count;j++)uv.setX(j,(i+uv.getX(j))/3)
    return {s,plane}
  })
  const controls:[DeskAction,number,number,number][]=[
    stock==='sm2'?['lever',0,1.933,1.658]:['lever',.39,1.88,1.755],['reverse',.275,1.837,1.515],
    ['power',.517,1.84,1.61],['brake',.615,1.84,1.61],
    ['doors',-.28,1.84,1.59],['bell',-.28,1.84,1.488],['emergency',.757,1.84,1.63]
  ]
  const handles=controls.map(([action])=>control(action,stock))
  const desks=[0,sections.length-1].map(i=>{
    const {group,length}=sections[i],end=i===0?-1:1
    const desk=new T.Group()
    desk.position.z=end*(length/2-back)
    if(end===1)desk.rotation.y=Math.PI
    group.add(desk)
    desk.add(new T.Mesh(base,body))
    for(const {s,plane} of faces){
      const board=new T.Mesh(cabinet,frame)
      board.rotation.set(-.31,-s*.55,0,'YXZ')
      board.position.set(s*.855,2.012,1.225+Math.abs(s)*.241)
      const lcd=panel.watch(new T.Mesh(plane,display))
      lcd.position.z=.056
      board.add(lcd)
      desk.add(board)
    }
    return desk
  })
  const parts=desks.flatMap(desk=>controls.map(([action,x,y,z],i)=>{
    const mesh=new T.Mesh(handles[i],body.clone())
    mesh.position.set(x,y,z)
    desk.add(mesh)
    return {action,mesh,y,z}
  }))
  const picker=new T.Raycaster()
  const targets=parts.map(p=>p.mesh)
  return {
    parts,
    visible(active:boolean){for(const desk of desks)desk.visible=active},
    pick(ray:T.Ray){
      picker.ray.copy(ray)
      picker.far=3
      const hit=picker.intersectObjects(targets,false)[0]
      return parts.find(p=>p.mesh===hit?.object)
    },
    update({mesh,action,y,z}:typeof parts[number],level:number,value:number){
      mesh.material.emissive.setScalar(level*.35)
      if(action==='lever'&&stock==='sm2')mesh.rotation.y=value*1.52
      else if(action==='lever'){
        mesh.position.z=z-.098*value
        mesh.rotation.x=-.23*value
      }else if(action==='reverse')mesh.rotation.x=-.4*value
      else mesh.position.y=y-.012*value
    },
    draw:panel.draw,
    dispose(){
      for(const p of parts)p.mesh.material.dispose()
      for(const g of handles)g.dispose()
      for(const {plane} of faces)plane.dispose()
      for(const m of [base,body,frame,cabinet,display,panel.texture])m.dispose()
    }
  }
}
export type TrainDesk=ReturnType<typeof cabDesk>
