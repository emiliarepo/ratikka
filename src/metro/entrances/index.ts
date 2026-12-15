import {CanvasTexture,Group,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import {Batch,type Station} from '../stations/frame.js'

interface Approach {
  dx:number
  dz:number
  dy:number
  bearing:number
  wall?:{normal:number;distance:number;bottom:number;along:number;posts?:{offset:number;base:number}}
}

// Street offsets from the packed entrance node. Wall normals use the same
// clockwise-from-north convention as the player, even on parallel walks.
const approaches:Record<string,Approach>={
  // Kulosaari A opens onto the narrow granite path across the railway.
  n733672112:{dx:0,dz:0,dy:0,bearing:3.1,wall:{normal:2.96,distance:.6,bottom:2.63,along:1.55,posts:{offset:1.97,base:-.35}}},
  // REDI owns both bilingual signs. Walk away from the adjacent A door.
  n1110673069:{dx:0,dz:0,dy:0,bearing:.32},
  n1721173720:{dx:0,dz:0,dy:0,bearing:3.14},
  n12045265830:{dx:0,dz:0,dy:0,bearing:-1.55,wall:{normal:-1.66,distance:1.28,bottom:2.55,along:0}},
  n12045265841:{dx:0,dz:0,dy:0,bearing:2.18,wall:{normal:1.48,distance:.85,bottom:2.55,along:0}},
  n269301672:{dx:0,dz:0,dy:0,bearing:-2,wall:{normal:3.05,distance:1,bottom:2.6,along:0}},
  n249348929:{dx:0,dz:0,dy:0,bearing:2.97,wall:{normal:2.97,distance:.5,bottom:2.55,along:0,posts:{offset:1.88,base:-.12}}},
  n249348934:{dx:0,dz:0,dy:0,bearing:1.14,wall:{normal:1.14,distance:0,bottom:2.55,along:.375,posts:{offset:1.25,base:-.12}}},
  n2399857026:{dx:0,dz:0,dy:0,bearing:-1.17,wall:{normal:-1.639,distance:4.73,bottom:3.65,along:0}},
  // The Ruoholahti B node lies in the grass strip beside Itämerenkuja.
  n4734044267:{dx:-4.45,dz:0,dy:-.079,bearing:-2.89,wall:{normal:-1.639,distance:5.65,bottom:3.61,along:0}},
  n189412266:{dx:0,dz:0,dy:0,bearing:-.94,wall:{normal:-2.485,distance:1.79,bottom:2.16,along:0}},
  n189415882:{dx:0,dz:0,dy:0,bearing:3.08,wall:{normal:3.08,distance:1.5,bottom:2.65,along:0,posts:{offset:1.88,base:.29}}},
  n14258325022:{dx:-1,dz:-1,dy:-.02,bearing:1.08,wall:{normal:-.312,distance:2.23,bottom:3.69,along:0}},
  n256267084:{dx:1,dz:0,dy:-.06,bearing:.97,wall:{normal:.976,distance:1.86,bottom:2.85,along:-2.45}},
  n189437356:{dx:0,dz:0,dy:0,bearing:-.064,wall:{normal:-.064,distance:1.41,bottom:2.64,along:0}},
  n1369465775:{dx:1.6,dz:0,dy:-.016,bearing:1.53,wall:{normal:1.53,distance:2.06,bottom:3.28,along:0}},
  // The Vuorikatu landmark owns both its cube and its bilingual lintel.
  n4435014124:{dx:.5,dz:0,dy:.06,bearing:.05},
  n2246154380:{dx:-.4,dz:1,dy:-.01,bearing:-1.54,wall:{normal:3.087,distance:2.44,bottom:4.08,along:.85}}
}

export function accessPoints(stations:readonly Station[]){
  return stations.flatMap(station=>station.entrances.map(({id,label,x,y,z})=>{
    if(!approaches[id])throw Error('Missing metro street approach for '+id)
    const {dx,dy,dz,bearing}=approaches[id]
    return {station:station.id,entrance:id,label,x:x+dx,y:y+dy,z:z+dz,key:'12-0',bearing}
  }))
}

function artwork(station:Station,label:string,quality:'light'|'high'){
  const canvas=document.createElement('canvas')
  canvas.width=quality==='light'?256:512
  canvas.height=canvas.width*1.25
  const c=canvas.getContext('2d')!
  c.scale(canvas.width/1024,canvas.width/1024)
  c.fillStyle='#ed351a'
  c.fillRect(0,0,1024,1280)
  c.fillStyle='#fff'
  c.beginPath()
  c.moveTo(117,890)
  for(const [x,y] of [[117,134],[329,134],[512,564],[695,134],[907,134],[907,890],
    [735,890],[735,444],[569,826],[455,826],[289,444],[289,890]])c.lineTo(x,y)
  c.fill()
  c.fillStyle='#143952'
  c.fillRect(822,1024,202,256)
  c.fillStyle='#fff'
  c.font='bold 142px sans-serif'
  c.textAlign='center'
  c.fillText(label,923,1201,162)
  c.textAlign='left'
  c.font='bold 98px sans-serif'
  c.fillText(station.fi,34,1133,752)
  c.font='82px sans-serif'
  c.fillText(station.sv,34,1237,752)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}

export function createEntrances(stations:readonly Station[],quality:'light'|'high'){
  const group=new Group()
  const signs=accessPoints(stations).flatMap(({station,entrance,label,x,y,z})=>{
    const wall=approaches[entrance].wall
    if(!wall)return []
    const {normal,distance,bottom,along}=wall
    const site=new Group()
    site.name=entrance
    site.position.set(x-distance*Math.sin(normal)+along*Math.cos(normal),y+bottom,
      z+distance*Math.cos(normal)+along*Math.sin(normal))
    site.rotation.y=-normal
    group.add(site)
    const map=artwork(stations.find(s=>s.id===station)!,label,quality)
    const frame=new Batch(p=>p),faces=new Batch(p=>p,map)
    if(wall.posts){
      // Freestanding signs face both directions on the transfer islands.
      const {offset,base}=wall.posts
      for(const side of [-1,1])frame.box(side*offset,base-bottom,0,.12,bottom-base,.12,0x29353e)
      faces.quad([-1.2,0,.08],[2,0,.08],[2,.8,.08],[-1.2,.8,.08],0xffffff,undefined,1,.2)
      logo(-2,.08,-1.2,.08)
    }
    frame.box(0,-.035,-.065,4.07,.87,.27,0x29353e)
    frame.box(1.6,-.035,-.51,.87,.87,.81,0xa61d0b)
    faces.quad([1.2,0,-.21],[-2,0,-.21],[-2,.8,-.21],[1.2,.8,-.21],0xffffff,undefined,1,.2)
    function logo(a:number,b:number,c:number,d:number){
      faces.quad([a,0,b],[c,0,d],[c,.8,d],[a,.8,b],0xffffff,undefined,1,.8,.2)
    }
    logo(2,-.92,1.2,-.92)
    logo(2.04,-.11,2.04,-.91)
    logo(1.16,-.91,1.16,-.11)
    const body=frame.finish(site),panels=faces.finish(site)
    return [{site,dispose(){body();panels();map.dispose()}}]
  })
  return {group,update(eye:{x:number;y:number;z:number},night:number){
    for(const {site} of signs){
      const p=site.position
      site.visible=Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z)<180
      if(site.visible)for(const mesh of site.children){
        if(mesh instanceof Mesh && mesh.material instanceof MeshBasicMaterial){
          mesh.material.color.setScalar(mesh.material.map?1+night*.22:1-night*.72)
        }
      }
    }
  },dispose(){
    for(const sign of signs)sign.dispose()
    group.removeFromParent()
    group.clear()
  }}
}
