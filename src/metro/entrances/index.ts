import {aaltoBThreshold} from '../aalto/b-approach.js'
import {aaltoAThreshold} from '../aalto/a-approach.js'
import {keilaGThreshold} from '../keilaniemi/g-approach.js'
import {keilaFThreshold} from '../keilaniemi/f-approach.js'
import {keilaAThreshold} from '../keilaniemi/a-approach.js'
import {KEILANIEMI,KEILA_A,KEILA_F,KEILA_G,keilaShells} from '../keilaniemi/geometry.js'
import {keilaPavilion} from '../keilaniemi/pavilion.js'
import {AALTO,AALTO_CAMPUS,AALTO_TIETOTIE,aaltoBearing} from '../aalto/layout.js'
import {aaltoPortal} from '../aalto/entrances.js'
import {centralPortal} from '../central/entrance.js'
import {isWestern} from '../west/layout.js'
import {westernPortal} from '../west/entrances.js'
import {hakaniemiFront,hakaniemiMarketNotice,paintStationStrip} from '../east/hakaniemi-front.js'
import {eastPortal,kulosaariFront} from '../east/portals.js'
import {CanvasTexture,Group,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import {Batch,type Point,type Station} from '../stations/frame.js'

type Front='sotkatie'|'gylden'|'lauttis'|'kurvi-canopy'|'hakaniemi-pavilion'|'city-arcade'|'harbour-portal'
interface Approach {
  dx:number
  dz:number
  dy:number
  bearing:number
  wall?:{normal:number;distance:number;bottom:number;along:number;front?:Front;posts?:{offset:number;base:number}}
}

// Street offsets from the packed entrance node. Wall normals use the same
// clockwise-from-north convention as the player, even on parallel walks.
const approaches:Record<string,Approach>={
  n4050038154:{dx:0,dz:0,dy:0,bearing:0,wall:{normal:0,distance:.48,bottom:0,along:0}},
  n4104851062:{dx:0,dz:0,dy:0,bearing:0,wall:{normal:0,distance:.48,bottom:0,along:0}},
  n4107592801:{dx:-1,dz:1,dy:0,bearing:-2.8207,wall:{normal:-2.8207,distance:2.19,bottom:2.62,along:-.66,front:'sotkatie'}},
  n4169114696:{dx:0,dz:0,dy:0,bearing:.36,wall:{normal:1.7714,distance:1.33,bottom:2.6,along:-2.35,front:'gylden'}},
  n4709018766:{dx:-.25,dz:0,dy:-.05,bearing:-1.55,wall:{normal:-1.7445,distance:1.1,bottom:2.88,along:0,front:'lauttis'}},
  // Kulosaari A looks straight from the west threshold to its paired belts.
  n733672112:{dx:0,dz:0,dy:0,bearing:0,wall:{normal:0,distance:.38,bottom:2.63,along:0,front:'harbour-portal'}},
  // REDI owns both bilingual signs. Walk away from the adjacent A door.
  n1110673069:{dx:0,dz:0,dy:0,bearing:.32},
  n1721173720:{dx:0,dz:0,dy:0,bearing:3.14},
  n12045265830:{dx:0,dz:0,dy:0,bearing:-1.55,wall:{normal:-1.66,distance:1.28,bottom:2.55,along:0,front:'kurvi-canopy'}},
  n12045265841:{dx:0,dz:0,dy:0,bearing:2.18,wall:{normal:1.48,distance:.85,bottom:2.55,along:0,front:'kurvi-canopy'}},
  n269301672:{dx:0,dz:0,dy:0,bearing:-2,wall:{normal:3.05,distance:1,bottom:2.6,along:0,front:'kurvi-canopy'}},
  n249348929:{dx:0,dz:0,dy:0,bearing:2.97,wall:{normal:2.97,distance:.5,bottom:2.55,along:0,front:'kurvi-canopy',posts:{offset:1.88,base:-.12}}},
  n249348934:{dx:0,dz:0,dy:0,bearing:1.14,wall:{normal:1.14,distance:0,bottom:2.55,along:.375,front:'kurvi-canopy',posts:{offset:1.25,base:-.12}}},
  n2399857026:{dx:0,dz:0,dy:0,bearing:-1.17,wall:{normal:-1.639,distance:4.73,bottom:3.65,along:0,front:'harbour-portal'}},
  // The Ruoholahti B node lies in the grass strip beside Itämerenkuja.
  n4734044267:{dx:-4.45,dz:0,dy:-.079,bearing:-2.89,wall:{normal:-3.21,distance:0,bottom:2.66,along:0,front:'harbour-portal'}},
  n189412266:{dx:0,dz:0,dy:0,bearing:-.94,wall:{normal:-2.485,distance:1.55,bottom:2.16,along:0,front:'hakaniemi-pavilion'}},
  n189415882:{dx:0,dz:0,dy:0,bearing:3.08,wall:{normal:3.08,distance:1.5,bottom:2.65,along:0,front:'hakaniemi-pavilion'}},
  n14258325022:{dx:-1,dz:-1,dy:-.02,bearing:1.08,wall:{normal:-.312,distance:2.23,bottom:3.69,along:0,front:'city-arcade'}},
  n256267084:{dx:1,dz:0,dy:-.06,bearing:.97,wall:{normal:.976,distance:1.86,bottom:2.85,along:-2.45,front:'city-arcade'}},
  n189437356:{dx:0,dz:0,dy:0,bearing:-.064,wall:{normal:-.064,distance:1.41,bottom:2.64,along:0,front:'city-arcade'}},
  n1369465775:{dx:1.6,dz:0,dy:-.016,bearing:1.53,wall:{normal:1.53,distance:2.06,bottom:3.28,along:0,front:'city-arcade'}},
  // The Vuorikatu landmark owns both its cube and its bilingual lintel.
  n4435014124:{dx:.5,dz:0,dy:.06,bearing:.05},
  n2246154380:{dx:-.4,dz:1,dy:-.01,bearing:-1.54,wall:{normal:3.087,distance:2.44,bottom:4.08,along:.85,front:'city-arcade'}}
}

export function accessPoints(stations:readonly Station[],fitKeilaA=false,fitAaltoA=false,fitKeilaG=false,fitKeilaF=false,fitAaltoB=false){
  return stations.flatMap(station=>station.entrances.map(({id,label,x,y,z,landing})=>{
    if(station.id==='2000103'&&id==='n6901808975')
      return {station:station.id,entrance:id,label,x,y,z,bearing:Math.atan2(.806,.22),key:'15-0'}
    const shell=station.id===KEILANIEMI?keilaShells[id]:undefined
    if(shell){
      const [a,b,c]=fitKeilaA&&id===KEILA_A?keilaAThreshold.point:fitKeilaG&&id===KEILA_G?keilaGThreshold.point:fitKeilaF&&id===KEILA_F?keilaFThreshold.point:[x,y,z]
      return {station:station.id,entrance:id,label,x:a,y:b,z:c,bearing:fitKeilaG&&id===KEILA_G?keilaGThreshold.outward:fitKeilaF&&id===KEILA_F?keilaFThreshold.outward:shell.outward,key:'15-0'}
    }
    if(fitAaltoA&&station.id===AALTO&&id===AALTO_CAMPUS){
      const [a,b,c]=aaltoAThreshold.point
      return {station:station.id,entrance:id,label,x:a,y:b,z:c,key:'12-0',bearing:aaltoAThreshold.outward}
    }
    if(fitAaltoB&&station.id===AALTO&&id===AALTO_TIETOTIE){
      const [a,b,c]=aaltoBThreshold.point
      return {station:station.id,entrance:id,label,x:a,y:b,z:c,key:'15-0',bearing:aaltoBThreshold.outward}
    }
    if(!approaches[id])throw Error('Missing metro street approach for '+id)
    const {dx,dy,dz,bearing}=approaches[id]
    const outward=station.id===AALTO?aaltoBearing(id,x+dx,z+dz):id==='n733672112'?Math.atan2(x-landing[0],landing[2]-z):bearing
    return {station:station.id,entrance:id,label,x:x+dx,y:y+dy,z:z+dz,key:'12-0',bearing:outward}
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
  c.fillText(station.id==='1000103'&&label==='B'?'B ↑':label,923,1201,162)
  c.textAlign='left'
  c.font='bold 98px sans-serif'
  c.fillText(station.fi,34,1133,752)
  c.font='82px sans-serif'
  c.fillText(station.sv,34,1237,752)
  if(station.id==='1000105'||station.id==='1000108')paintStationStrip(c,label,station.fi,station.sv)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}

// The origin is at street height below the sign. Negative z faces the street.
// Keep the lower frames within the existing wall collision radius.
function storefront(batch:Batch,front:Front){
  const box=batch.box.bind(batch)
  if(front==='city-arcade'||front==='harbour-portal'){
    // Authentic Helsinki street-level metro portals: glazed canopies, granite plinths,
    // double stainless-steel doors, illuminated soffits, and backlit HSL transit maps.
    const steel=0x2c363f,granite=0x7a766e,frameTrim=0xb5bfc4
    const harbour=front==='harbour-portal'
    const top=3.65
    const halfW=2.7
    const doorW=1.08
    // Granite side piers and dark-steel portal mullions framing the double metro doors.
    for(const side of [-1,1]){
      box(side*halfW,-.35,-.06,.34,top+.35,.28,granite)
      box(side*(doorW+.12),-.35,-.04,.1,top+.35,.14,steel)
      // Glazed sidelight panels beside the doors.
      const sx=side*(doorW+(halfW-doorW)/2)
      const sw=Math.max(.55,halfW-doorW-.26)
      batch.quad([sx-sw/2,.22,-.02],[sx+sw/2,.22,-.02],[sx+sw/2,top-.18,-.02],[sx-sw/2,top-.18,-.02],
        harbour?0x507382:0x587886,[.22,.28,.95,.85])
      box(sx,-.35,-.03,sw,.58,.12,granite)
      box(sx,2.44,-.04,sw,.09,.08,steel)
    }
    // Recessed double glazed metro doors with brushed-steel push bars and warm interior glow.
    for(const side of [-1,1]){
      const dx=side*(doorW/2)
      batch.quad([dx-doorW/2+.04,0,.04],[dx+doorW/2-.04,0,.04],[dx+doorW/2-.04,2.42,.04],[dx-doorW/2+.04,2.42,.04],
        0xc8c0ae,[.65,.65,.92,.92])
      box(dx,-.35,-.01,doorW,.42,.08,frameTrim)
      box(dx,1.02,-.06,doorW-.16,.055,.06,0xdde3e6)
      box(dx,2.44,-.02,doorW,.1,.1,steel)
    }
    // Transom glass above the doors.
    batch.quad([-doorW,2.48,-.02],[doorW,2.48,-.02],[doorW,top-.18,-.02],[-doorW,top-.18,-.02],
      0x7497a6,[.35,.42,.92,.82])
    // Cantilevered Helsinki metro canopy roof with illuminated underside soffit and orange-red fascia edge.
    const depth=1.15
    box(0,top-.12,-depth/2,halfW*2+.55,.18,depth,steel)
    box(0,top-.14,-depth-.03,halfW*2+.52,.11,.08,0xe33820)
    batch.quad([-halfW+.2,top-.14,-depth+.15],[halfW-.2,top-.14,-depth+.15],
      [halfW-.2,top-.14,-.12],[-halfW+.2,top-.14,-.12],0xfff3d4,[1.4,1.4,1.4,1.4])
    // Wall-mounted HSL transit map cabinet beside the entrance.
    const mx=halfW-.52
    box(mx,.9,-.12,.76,1.14,.09,steel)
    box(mx,.95,-.17,.68,1.04,.025,0xeae8de)
    box(mx,1.86,-.19,.68,.13,.02,0x007ac9)
    box(mx,1.58,-.19,.6,.038,.02,0xe6552b)
    return
  }
  const island=front==='sotkatie',mall=front==='lauttis'
  const steel=0x343e46,trim=mall?0x171f27:0xaebbc2
  const top=island?6.75:mall?5.8:5.25
  const head=mall?2.8:2.5
  const bay=island?.83:mall?1.26:1.04
  const count=island?2:mall?4:3
  const width=bay*count*2
  function pane(x:number,z:number,w:number,tint:number){
    const l=x-w/2,r=x+w/2,h=top
    batch.quad([l,-.46,z],[r,-.46,z],[r,h,z],[l,h,z],tint,[.19,.25,1.15,.88])
    const horizon=(u:number)=>1.78+.045*u
    batch.quad([l,horizon(l),z-.005],[r,horizon(r),z-.005],[r,h,z-.005],[l,h,z-.005],0x87a5b3,[.22,.31,.89,.76])
    batch.quad([l,.35,z-.008],[l+w*.12,.35,z-.008],[r,h-.4,z-.008],[r-w*.12,h-.4,z-.008],
      0x879daa,[.12,.1,.76,.83])
    box(l,-.46,z-.035,.065,h+.46,.075,steel)
    box(x,.22,z-.025,w,.12,.04,trim)
    box(x,head,z-.025,w,.105,.05,steel)
    box(x,head+1,z-.025,w,.07,.05,steel)
  }
  for(let i=-count;i<count;i++){
    const door=i===-1||i===0
    const x=(i+.5)*bay
    pane(x,0,bay,door?0x9ca6a2:i%2?0x61929c:0x52727d)
    if(door){
      box(x,-.38,-.055,bay,.58,.08,trim)
      box(x,head-.17,-.045,bay*.8,.045,.02,0xffedbd)
      box(x,1.03,-.084,bay,.045,.06,0xe4dbba)
      box(x*.22,.8,-.102,.045,.7,.07,0xd3dadb)
      for(let j=-2;j<=2;j++)box(x+j*bay/5,1.47,-.016,.054,.054,.018,0xf6f1dc)
    }
  }
  box(width/2,-.46,-.035,.065,top+.46,.075,steel)
  box(0,top-.14,-.02,width,.2,.17,steel)
  if(!island){
    const x=mall?-2.5*bay:2.35
    box(x,.84,-.06,.87,1.21,.1,steel)
    box(x,.9,-.12,.78,1.09,.025,0xe6e5d9)
    box(x,1.85,-.14,.78,.14,.02,0x24649b)
    box(x,1.59,-.14,.68,.038,.02,0xe6552b)
    for(let i=0;i<6;i++)box(x+(i-2.5)*.11,1.57,-.155,.044,.08,.015,0xffffff)
    for(let i=0;i<5;i++)box(x,1+i*.1,-.14,.62,.034,.02,0x8698a6)
  }
  if(island){
    // The recess turns out 2.9 m towards the path, then follows the shore.
    for(let i=0;i<4;i++)pane(-2.44-i*1.35,-2.95,1.35,0x569199)
    box(-1.69,-.45,-1.47,.12,top+.45,3.02,0x355561)
    for(let i=0;i<4;i++)box(-1.6,-.45,-i*.975,.08,top+.45,.08,steel)
    box(-4.46,top-.14,-2.96,5.48,.2,.18,steel)
  }else if(mall){
    box(0,3.79,-.08,width,1.98,.17,0x202c37)
    for(let i=-3;i<=3;i++)box(i*bay,3.79,-.18,.03,1.98,.035,0x46515c)
    box(0,3.95,-.84,6.06,.15,1.88,steel)
    box(0,3.88,-1.73,6,.12,.13,0xe33820)
    box(0,3.86,-1.58,5.92,.1,.08,0xffefcf)
  }else{
    for(const side of [-1,1]){
      box(side*1.35,-.4,-.08,.24,top+.4,.19,0xc3c7c9)
      box(side*1.35,-.4,-.09,.25,.93,.2,steel)
      box(side*3,-.4,-.04,.28,top+.4,.2,steel)
    }
    box(-5.32,-.4,.01,4.4,top+.4,.13,0x36434f)
    for(let i=1;i<5;i++)box(-3.12-i*.88,-.4,-.067,.03,top+.4,.03,0x19262f)
    box(0,3.56,-.52,4.6,.08,1.24,0x94b9c9)
    for(const x of [-2,2])box(x,3.54,-.54,.065,.13,1.25,steel)
  }
}

export function createEntrances(stations:readonly Station[],quality:'light'|'high',ownsArtwork?:(station:string,entrance:string)=>boolean,
  marketHallOnly?:(station:string,entrance:string,label:string)=>boolean,fitKeilaA=false,fitAaltoA=false,fitKeilaG=false,fitKeilaF=false,fitAaltoB=false){
  const group=new Group()
  const signs=accessPoints(stations,fitKeilaA,fitAaltoA,fitKeilaG,fitKeilaF,fitAaltoB).flatMap(({station,entrance,label,x,y,z,bearing})=>{
    if(ownsArtwork?.(station,entrance))return []
    // The local CityGML deck model already owns H's facade and sign.
    if(station==='2000103'&&entrance==='n6901808975')return []
    const shell=station===KEILANIEMI?keilaShells[entrance]:undefined
    if(shell){
      const site=new Group(), descriptor=stations.find(s=>s.id===station)!
      const map=artwork(descriptor,label,quality)
      site.name=entrance
      site.position.set(x,y,z)
      group.add(site)
      const openRealSide=fitKeilaG&&entrance===KEILA_G||fitKeilaF&&entrance===KEILA_F
      const release=keilaPavilion(site,openRealSide?{...shell,outward:bearing}:shell,map,quality==='high',openRealSide,fitKeilaF&&entrance===KEILA_F)
      return [{site,map,dispose(){release();map.dispose()}}]
    }
    const wall=approaches[entrance].wall
    if(!wall)return []
    const {distance,bottom,along}=wall
    const normal=station===AALTO||entrance==='n733672112'?bearing:wall.normal
    const site=new Group()
    site.name=entrance
    const openB=fitAaltoB&&station===AALTO&&entrance===AALTO_TIETOTIE
    if(openB)site.position.set(x,y,z)
    else site.position.set(x-distance*Math.sin(normal)+along*Math.cos(normal),y+bottom,
      z+distance*Math.cos(normal)+along*Math.sin(normal))
    site.rotation.y=-normal
    group.add(site)
    const descriptor=stations.find(s=>s.id===station)!
    const map=artwork(descriptor,label,quality)
    if(station===AALTO)return [aaltoPortal(site,map,entrance===AALTO_CAMPUS,quality==='high',fitAaltoA&&entrance===AALTO_CAMPUS,openB)]
    if(isWestern(station))return [westernPortal(site,map,descriptor,label,bottom,quality==='high')]
    const scale=wall.front==='sotkatie'?.8:1
    const fit=([x,y,z]:Point):Point=>[x*scale,y*scale,z]
    const frame=new Batch(fit),faces=new Batch(fit,map)
    if(wall.front==='hakaniemi-pavilion'){
      hakaniemiFront(frame,faces,bottom,label==='A')
      const body=frame.finish(site),panels=faces.finish(site)
      const notice=marketHallOnly?.(station,entrance,label)?hakaniemiMarketNotice(site,bottom):undefined
      return [{site,map,dispose(){body();panels();notice?.();map.dispose()}}]
    }
    if(station==='1000108'){
      const aperture=new Batch(([x,y,z])=>[x,y-bottom,z])
      kulosaariFront(aperture)
      // Sign above the preview aperture survives the transition from
      // generic street glass to the real walkable passage.
      const close=aperture.finish(site), y=3.637-bottom
      faces.quad([2.037,y,-.235],[-2.037,y,-.235],[-2.037,y+.423,-.235],[2.037,y+.423,-.235],
        0xffffff,undefined,1,.195,.003)
      const labelFace=faces.finish(site)
      return [{site,map,dispose(){close();labelFace();map.dispose()}}]
    }
    if(wall.posts){
      // Freestanding signs face both directions on the transfer islands.
      const {offset,base}=wall.posts
      for(const side of [-1,1])frame.box(side*offset,base-bottom,0,.12,bottom-base,.12,0x29353e)
      faces.quad([-1.2,0,.08],[2,0,.08],[2,.8,.08],[-1.2,.8,.08],0xffffff,undefined,1,.2)
      logo(-2,.08,-1.2,.08)
    }
    if(entrance==='n189437356'){
      // Long bilingual wayfinding strip across the Asema-aukio pavilion.
      for(const mid of [-2,2]){
        faces.quad([mid+1.6,0,-.225],[mid-2,0,-.225],[mid-2,.44,-.225],[mid+1.6,.44,-.225],0xffffff,undefined,1,.2)
        faces.quad([mid+2,0,-.225],[mid+1.6,0,-.225],[mid+1.6,.44,-.225],[mid+2,.44,-.225],0xffffff,undefined,1,.8,.2)
      }
      frame.box(-3.85,-.06,-.49,.084,2.64,.084,0x30332e)
      frame.box(-3.85,1.22,-.49,.87,.87,.87,0xb52115)
      for(const k of [-1,1])faces.quad([-3.85+k*.416,1.244,-.49-k*.442],[-3.85-k*.416,1.244,-.49-k*.442],
        [-3.85-k*.416,2.074,-.49-k*.442],[-3.85+k*.416,2.074,-.49-k*.442],0xffffff,undefined,1,.8,.2)
    }else{
      frame.box(0,-.035,-.065,4.07,.87,.27,0x29353e)
      frame.box(1.6,-.035,-.51,.87,.87,.81,0xa61d0b)
      faces.quad([1.2,0,-.21],[-2,0,-.21],[-2,.8,-.21],[1.2,.8,-.21],0xffffff,undefined,1,.2)
      logo(2,-.92,1.2,-.92)
      logo(2.04,-.11,2.04,-.91)
      logo(1.16,-.91,1.16,-.11)
    }
    function logo(a:number,b:number,c:number,d:number){
      faces.quad([a,0,b],[c,0,d],[c,.8,d],[a,.8,b],0xffffff,undefined,1,.8,.2)
    }
    if(wall.front==='sotkatie'){
      // A walker returning along the shore cannot see into the recess.
      frame.box(-5.6,-.035,-3.35,.87,.87,.82,0xa61d0b)
      logo(-5.2,-3.77,-6,-3.77)
      logo(-5.16,-2.96,-5.16,-3.76)
      logo(-6.04,-3.76,-6.04,-2.96)
    }
    const body=frame.finish(site),panels=faces.finish(site)
    let disposeFront:(()=>void)|undefined
    if(wall.front){
      const glass=new Batch(([x,y,z])=>[x,y-bottom,z])
      if(wall.front==='kurvi-canopy')eastPortal(glass)
      else if(!centralPortal(glass,station,label,bottom))storefront(glass,wall.front)
      disposeFront=glass.finish(site)
    }
    return [{site,map,dispose(){body();panels();disposeFront?.();map.dispose()}}]
  })
  return {group,update(eye:{x:number;y:number;z:number},night:number){
    for(const {site,map} of signs){
      const p=site.position
      site.visible=Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z)<180
      if(site.visible)for(const mesh of site.children){
        if(mesh instanceof Mesh && mesh.material instanceof MeshBasicMaterial){
          mesh.material.color.setScalar(mesh.material.map===map?1+night*.22:1-night*.72)
        }
      }
    }
  },dispose(){
    for(const sign of signs)sign.dispose()
    group.removeFromParent()
    group.clear()
  }}
}
