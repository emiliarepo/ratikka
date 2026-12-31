import * as T from 'three'
import {drawnPicture} from '../../../render/drawn.js'
import {batch} from '../laiturikatos/frame.js'
import {finite,list,record} from '../../../core/rc.js'
import {onMains} from '../../../render/dress.js'

/** The line, destination and Swedish destination for the sign of each track that trains use, and all their lines. */
export type CentralTrains=ReadonlyMap<number,readonly [line:string,fi:string,sv:string]|null>&{readonly lines:ReadonlySet<string>}
/** The next train from a track, as its sign shows it. A late train has a struck time and a note. */
export interface TrackSign {line:string,to:readonly [fi:string,sv:string],time:string,struck:boolean,notes:readonly string[]}
export type TrackSigns=ReadonlyMap<number,TrackSign>
type Pad={track:number,side:number,ref:string}
type BoardData={pads:Pad[]}
type ParkedSet={pad:{track:number},sm5:{group:{name:string}}}
type Dial=[x:number,y:number,z:number,direction:number]
type Post=[x:number,z:number,radius:number]

function pad(value:unknown):value is Pad{
  return record(value)&&finite(value.track)&&Number.isInteger(value.track)&&value.track>=1&&value.track<=19&&
    finite(value.side)&&typeof value.ref==='string'
}
function boards(value:unknown):value is BoardData{
  if(!record(value)||!list(value.pads))return false
  for(const entry of value.pads)if(!pad(entry))return false
  return true
}

// Station-local column axes, from east to west. The first island begins
// beyond the glass hall, between the first two catenary portals.
const hall=[-15.6,-31.6,-47.6,-63.6,-79.6]
const portal=[.46,-15.6,-31.6,-47.7,-63.7,-79.8,-95.8,-111.9,-127.9,-144]
const swedish=new Map([
  ['Pasila','Böle'],['Kerava','Kervo'],['Lentoasema','Flygplatsen'],['Riihimäki','Riihimäki'],
  ['Kauklahti','Köklax'],['Kirkkonummi','Kyrkslätt'],['Leppävaara','Alberga']
])
const ink=0x18202b,rail=0x485661,cap=0x909a9c
const width=2048,height=1024
const slot=(i:number):[number,number]=>[i%5*408+8,Math.floor(i/5)*204+8]

function paint(data:BoardData,stock:readonly ParkedSet[],trains:CentralTrains|null,signs:()=>TrackSigns|undefined){
  const map=drawnPicture(width,height,p=>{
    p.fillStyle='#10172a'
    p.fillRect(0,0,width,height)
    function label(text:string,x:number,y:number,size:number,max:number,color='white',weight=700){
      p.fillStyle=color
      p.font=weight+' '+size+'px Arial, sans-serif'
      p.textAlign='center'
      p.fillText(text,x,y,max)
    }
    function panel(x:number,w:number,top:string,bottom:string){
      const fill=p.createLinearGradient(0,0,0,188)
      fill.addColorStop(0,top)
      fill.addColorStop(1,bottom)
      p.fillStyle=fill
      p.fillRect(x,0,w,188)
    }
    function departure({line,to:[fi,sv],time,struck,notes}:TrackSign){
      const long=line.length>2,w=long?118:64
      p.fillStyle=long?'#1c7a3d':'#922074'
      p.fillRect(146,10,w,60)
      label(line,146+w/2,long?53:61,long?37:57,w-8)
      const x=(150+w+388)/2,room=230-w
      if(struck){
        label(time,x,31,27,room,'#e1edff',400)
        p.fillStyle='#e1edff'
        p.fillRect(x-34,21,68,3)
        label(notes[0],x,67,38,room,'#ffd25a')
      }else label(time,x,57,48,room)
      p.fillStyle='#7084c0'
      p.fillRect(146,80,236,2)
      label(fi,264,126,42,238)
      if(sv&&fi!==sv)label(sv,264,166,35,238,'#e1edff',400)
    }
    for(const pad of data.pads){
      p.save()
      p.translate(...slot(pad.track-1))
      panel(0,128,'#17243e','#080e1a')
      label(pad.ref,64,91,110,115)
      p.save()
      p.translate(64,142)
      p.fillStyle='#f9fff9'
      p.beginPath()
      p.arc(0,0,39,0,2*Math.PI)
      p.fill()
      p.fillStyle='#18202a'
      for(let i=0;i<60;i++){
        const major=i%5===0
        p.fillRect(major?-1.8:-.6,-37,major?3.6:1.2,major?9:3)
        p.rotate(Math.PI/30)
      }
      p.restore()
      panel(136,256,'#172f79','#0c1a4c')
      const name=stock.find(s=>s.pad.track===pad.track)?.sm5.group.name
      const leaving=trains?.get(pad.track)
      const next=signs()?.get(pad.track)
      if(next)departure(next)
      const service=next?null:leaving?.[0]?['',...leaving]:/^Sm\d \d+ · ([A-Z]) (.+)$/.exec(name||'')
      if(service){
        const [,line,fi,name]=service,sv=name??swedish.get(fi)
        p.fillStyle='#922074'
        p.fillRect(146,10,64,60)
        label(line,178,61,57,58)
        label('Lähijuna',298,35,24,155)
        label('Närtåg',298,61,22,155,'#e1edff',400)
        p.fillStyle='#7084c0'
        p.fillRect(146,80,236,2)
        label(fi,264,126,42,238)
        if(sv&&fi!==sv)label(sv,264,166,35,238,'#e1edff',400)
      }
      p.restore()
    }
    // Wayfinding is independent of the parked sets. Arrows are drawn here
    // so font fallback can't rotate, colour or replace them with emoji.
    for(const [i,fi,sv,range] of [
      [19,'Raiteet','Spår','1–3'],[20,'Raiteet','Spår','12–19'],
      [21,'Asematalo','Stationshus',''],[22,'Raiteet','Spår','4–11']
    ] as const){
      p.save()
      p.translate(...slot(i))
      panel(0,392,'#15377c','#092261')
      p.fillStyle='white'
      p.beginPath()
      p.moveTo(58,46)
      for(const [x,y] of [[99,88],[86,101],[67,81],[67,143],[49,143],[49,81],[29,101],[16,88]])p.lineTo(x,y)
      p.fill()
      if(range){
        label(fi,175,86,37,132)
        label(sv,175,129,35,132,'#eef5ff',400)
        label(range,314,119,67,140)
      }else{
        label(fi,247,86,50,268)
        label(sv,247,143,47,268,'#eef5ff',400)
      }
      p.restore()
    }
  })
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  map.minFilter=T.LinearMipmapLinearFilter
  return map
}

export function createRaide(data:unknown,stock:readonly ParkedSet[],trains:CentralTrains|null=null){
  if(!boards(data))throw new Error('Bad RC station sign pads')
  const group=new T.Group(),posts:Post[]=[],dials:Dial[]=[]
  group.name='Raiteet · Spår'
  const metal=batch(group,new T.MeshLambertMaterial({vertexColors:true}))
  let shown:TrackSigns|undefined,text=''
  const map=paint(data,stock,trains,()=>shown)
  const light=onMains(new T.MeshBasicMaterial({map,toneMapped:false}))
  const signs=batch(group,light)
  const {box}=metal
  function face(x:number,y:number,z:number,d:number,w:number,h:number,index:number,start=0,top=0,pw=392,ph=188,cross=false){
    const [a,b]=slot(index)
    const l=(a+start+1)/width,r=(a+start+pw-1)/width
    const t=1-(b+top+1)/height,u=1-(b+top+ph-1)/height
    const dx=cross?0:d*w/2,dz=cross?-d*w/2:0
    signs.quad([x-dx,y-h/2,z-dz],[x+dx,y-h/2,z+dz],[x+dx,y+h/2,z+dz],[x-dx,y+h/2,z-dz],
      0,[l,u,r,u,r,t,l,t])
  }
  function arm(x:number,z:number,dir:number,end:number,y:number){
    box(x+dir*end/2,y,z,end,.11,.14,rail)
    box(x+dir*end,y,z,.08,.13,.16,cap)
    for(const a of [.79,end-.22])box(x+dir*a,y-.135,z,.074,.26,.085,rail)
  }
  function display(n:number,x:number,z:number,dir:number){
    const y=7.97
    arm(x,z,dir,3.55,y+1)
    box(x+dir*2.08,y,z,3.02,1.49,.31,ink)
    box(x+dir*2.08,y+.75,z,3.02,.044,.36,cap)
    for(const d of [-1,1]){
      const u=x+dir*3.056,v=z+d*.162
      face(u,y,v,d,.965,1.416,n-1,0,0,128)
      face(x+dir*1.56,y,v,d,1.93,1.416,n-1,136,0,256)
      dials.push([u,y-.362,v+d*.012,d])
    }
  }
  function repeat(n:number,x:number,z:number,dir:number){
    arm(x,z,dir,2.1,8.35)
    box(x+dir*1.39,7.56,z,1.37,1.12,.19,ink)
    for(const d of [-1,1])face(x+dir*1.39,7.56,z+d*.102,d,1.29,1.04,n-1,0,0,128,100)
  }
  function guide(x:number,z:number,dir:number,i:number){
    arm(x,z,dir,3.48,8.83)
    box(x+dir*2,7.94,z,2.86,1.39,.24,ink)
    face(x+dir*2,7.94,z+.127,1,2.8,1.34,i)
    face(x+dir*2,7.94,z-.127,-1,2.8,1.34,21)
  }
  if(data.pads.some(p=>p.track<=2)){
    posts.push([.46,-270,.29])
    box(.46,6.57,-270,.18,4.96,.21,rail)
    box(.46,4.36,-270,.42,.52,.42,ink)
    box(.46,9.08,-270,.23,.09,.26,cap)
  }
  for(const {track:n,side} of data.pads){
    const k=Math.floor((n-1)/2),dir=-side
    if(n<=2)display(n,.46,-270,dir)
    else if(n===3)display(n,portal[k],-247,dir)
    else if(n<=11)display(n,hall[k-1],-81,dir)
    else if(n===12)display(n,hall[4],-209,dir)
    else display(n,portal[k],-226,dir)
    if(n>=4&&n<=11){
      for(const z of [-129,-193])repeat(n,hall[k-1],z,dir)
    }
    for(const z of [-300,-400])repeat(n,portal[k],z,dir)
  }
  guide(-15.6,-65,1,19)
  guide(-79.6,-65,-1,20)
  guide(-31.6,-65,-1,22)
  guide(-63.6,-65,1,22)
  // Cross-concourse approaches see these first. Walking west leads to
  // higher numbers, east to lower numbers.
  for(const x of [-63.6,-31.6]){
    box(x,8.83,-66.74,.14,.11,3.48,rail)
    for(const z of [-65.8,-68.26])box(x,8.695,z,.085,.26,.074,rail)
    box(x,7.94,-67,.24,1.39,2.86,ink)
    for(const d of [-1,1])face(x+d*.127,7.94,-67,d,2.8,1.34,d===1?20:19,0,0,392,188,true)
  }
  guide(-15.6,-177,1,19)
  guide(-79.6,-177,-1,20)
  const frames=metal.finish()
  const panels=signs.finish()
  // All clock hands share one small dynamic buffer. The atlas changes only when a sign does.
  const geometry=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(dials.length*36),3)
  geometry.setAttribute('position',pos.setUsage(T.DynamicDrawUsage))
  const hands=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x101524,side:T.DoubleSide}))
  group.add(hands)
  let last:number|undefined
  function update({hour=12,night=0}:{hour?:number,night?:number}){
    light.color.setScalar(1-.27*night)
    const minute=Math.floor(hour*60)
    if(last===minute)return
    last=minute
    let j=0
    for(const [period,w,length] of [[720,.021,.159],[60,.013,.235]]){
      const a=minute*2*Math.PI/period,c=Math.cos(a),s=Math.sin(a)
      for(const [x,y,z,d] of dials){
        for(const [u,v] of [[-w,-.035],[w,-.035],[w,length],[w,length],[-w,length],[-w,-.035]])
          pos.setXYZ(j++,x+d*(u*c+v*s),y+v*c-u*s,z)
      }
    }
    pos.needsUpdate=true
  }
  update({})
  /** Put the next trains on the signs. The picture changes only when a sign does. */
  function show(signs:TrackSigns){
    const now=JSON.stringify([...signs])
    if(now===text)return
    text=now
    shown=signs
    map.needsUpdate=true
  }
  function dispose(){
    group.removeFromParent()
    map.dispose()
    for(const mesh of [frames,panels,hands]){
      if(mesh.parent!==group)continue
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    group.clear()
  }
  return {group,update,show,dispose,posts}
}
