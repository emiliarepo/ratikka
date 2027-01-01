import {bandRed,bandWhite} from './symbols.js'
import {interior as lauttasaari} from '../../metro/lauttasaari/platform.js'
import {interior as hakaniemi} from '../../metro/hakaniemi/platform.js'
import {interior as university} from '../../metro/university/platform.js'
import {interior as koivusaari} from '../../metro/koivusaari/platform.js'
import {interior as ruoholahti} from '../../metro/ruoholahti/platform.js'
import {interior as kamppi} from '../../metro/kamppi/platform.js'
import {platformLightSteps} from './illumination.js'
import {lightIsland} from '../../metro/central/rautatientori-finishes.js'
import {interior as rautatientori} from '../../metro/central/rautatientori.js'
import {createTapiola} from '../../metro/tapiola/index.js'
import {H_HALL_Y,H_POINT,isTapiolaH} from '../../metro/tapiola/h-route.js'
import {createKeilaniemiPlatform} from '../../metro/keilaniemi/platform.js'
import {KEILANIEMI} from '../../metro/keilaniemi/geometry.js'
import {aaltoPaving,aaltoSeating} from '../../metro/aalto/furniture.js'
import {endSigns} from '../../metro/aalto/guide.js'
import {aaltoCrown,aaltoEnd,aaltoFasciaInset,aaltoThreshold} from '../../metro/aalto/platform.js'
import {AALTO,AALTO_CAMPUS,AALTO_TIETOTIE} from '../../metro/aalto/layout.js'
import {centralPlatform,centralThreshold} from '../../metro/central/platform.js'
import {harbourPlatform} from '../../metro/ruoholahti/harbour.js'
import {hakaniemiSeating,kurviAbutment,kurviEnds,kurviLanding} from '../../metro/east/platforms.js'
import {isSornainenNorthApron,type SornainenNorthApron} from '../../metro/sornainen/north-apron.js'
import {MeshBasicMaterial,type Material,type Plane,type Texture,Group,Mesh} from 'three'
import {initialLevel,onScreen} from '../../../render/levels.js'
import {dress,ink,painted} from '../../../render/dress.js'
import {adverts} from '../adverts/index.js'
import {curvedSeats,drinksMachine} from './belongings.js'
import {dressLast,enamelled,rawConcrete,trodden} from './surfaces.js'
import {cutOpening,outside} from '../../../render/gpu/openings.js'
import {followHall} from './traced-hall.js'
import {Batch,finishEach,followLight,kamppiWestEnd,stationRoom,type Station,type Obstacle,type Point} from './frame.js'
import {opening as espoonlahtiOpening} from '../../metro/espoonlahti/plan.js'
import {opening as kivenlahtiOpening} from '../../metro/kivenlahti/plan.js'
import {soukkaOpenings} from '../../metro/soukka/plan.js'
import {alaHall} from './ala.js'
import {opening as kaitaaOpening} from '../../metro/kaitaa/plan.js'
import {pesHall} from './finnoo-kaitaa.js'
import {espooHall} from './espoo.js'
import {islandCeiling} from './islands.js'
import {finishes,signs} from './finishes.js'
import {complete,NEED,Room,works,type Steps} from '../../../core/works.js'
import {getStationProfile,type StationProfile} from './profiles.js'

export type {Station,Obstacle} from './frame.js'
export {getStationProfile,stationProfiles,type StationProfile} from './profiles.js'

type Quality='light'|'high'
const mappedInteriors=new Map([
  ['1000119',koivusaari],
  ['1000118',lauttasaari],
  ['1000101',ruoholahti],
  ['1000102',kamppi],
  ['1000103',rautatientori],
  ['1000104',university],
  ['1000105',hakaniemi],
])
const sides=[-1,1]
const compiledRooms=new WeakMap<object,ReadonlyMap<Station,Group>>()
export function exactCompiledIsland(source:object,station:Station){
  const room=compiledRooms.get(source)?.get(station)
  return room?.children.length?room:undefined
}

// Metres from a platform up to a street that cannot look down on it.
const DEEP=8
const ultra=initialLevel.passes===3
const steel=0x9ca3a6,black=0x282d33,white=0xfff7e6

const insideOf=(station:Station,opening?:Plane[][])=>opening?mappedInteriors.get(station.id):undefined
function* build(station:Station,profile:StationProfile,line:readonly Station[],quality:Quality,maps:ReturnType<typeof finishes>,obstacles:Obstacle[],opening?:Plane[][],nativeAaltoA=false,nativeAaltoB=false,sornNorthApron?:SornainenNorthApron){
  const mappedBank=opening!==undefined
  const group=new Group()
  group.name=station.fi
  group.userData.stationId=station.id
  const {frame}=stationRoom(station)
  const {world,half,length,local,centre}=frame
  // The light of Kamppi is traced on Ultra. The others have it painted on.
  const followed=ultra&&insideOf(station,opening)===kamppi
  if(followed)followLight(world)
  const hall=profile,island=profile.island,corten=island==='corten'
  const grid=profile.ceilingStyle==='grid',blue=profile.pierStyle==='blue-pier'
  const harbour=profile.ceilingStyle==='harbour-vault',narrow=profile.vaultStyle==='narrow-barrel'
  const kurvi=profile.pierStyle==='kurvi-enamel'
  const sornNorth=kurvi&&isSornainenNorthApron(sornNorthApron,station)?sornNorthApron:undefined
  const high=quality==='high'
  const boards=signs(station,line)
  const {face:sign,left,right,eastbound,westbound,diagram,ribbon,combined}=boards
  const roof=island||narrow||harbour?undefined:{height:4.15,half:(x:number)=>half(x)-7}
  const solid=new Batch(world,undefined,{floor:0,roof})
  const rock=new Batch(world,maps.stone).ofRoom(),tiles=kurvi?Batch.platformFloor(world,maps.stone,undefined,{tiles:[8,8],polish:.62}):Batch.platformFloor(world,maps.floor)
  const dots=new Batch(world,maps.tactile).ofRoom(),enamel=ultra&&kurvi?new Batch(world,maps.stone):undefined,panes=ultra&&kurvi?new Batch(world):undefined,papers=ultra&&kurvi?adverts(world,station.id):undefined
  const aaltoGlass=corten&&(nativeAaltoA||nativeAaltoB)?new Batch(world):undefined
  const aaltoBoards=aaltoGlass?endSigns(station):undefined
  const box=solid.box.bind(solid)
  const period=length/Math.round(length/4)
  const landings=station.entrances.map(e=>local(e.landing))
  const shared=landings.length>1&&landings.every(([x,,z])=>Math.hypot(landings[0][0]-x,landings[0][2]-z)<2)
  function block(x:number,z:number,radius:number){
    const [wx,,wz]=world([x,0,z])
    obstacles.push({stationId:station.id,x:wx,z:wz,radius})
  }
  function strip(x:number,end:number,side:number,inset:number,y:number):Point[]{
    return [[x,y,side*(half(x)-inset)],[end,y,side*(half(end)-inset)]]
  }
  function lamp(a:Point,b:Point,c:Point,d:Point){
    solid.quad(a,b,c,d,white,[1.9,1.9,1.9,1.9])
  }

  const interior=insideOf(station,opening)
  if(interior)return yield* finish(yield* interior({
    station,line,frame,maps,boards,high,group,solid,rock,dots,tiles,landings,sign,block,bench,opening,
  }))
  if(island==='finnoo'||island==='kaitaa'){
    return yield* finish(yield* pesHall(island,{openFinnooWest:mappedBank,group,frame,solid,tiles,dots,boards,block,bench},hall.tile,
      mappedBank&&island==='kaitaa'?kaitaaOpening:undefined))
  }
  if(island==='soukka'||island==='espoonlahti'||island==='kivenlahti'){
    const access={soukka:soukkaOpenings,espoonlahti:espoonlahtiOpening,kivenlahti:kivenlahtiOpening}
    yield* alaHall(island,{frame,solid,tiles,dots,high,boards,block,bench},hall.tile,mappedBank?access[island]:undefined)
    return yield* finish()
  }
  if(island==='rings'||island==='meadow'||island==='clouds'){
    yield* espooHall(island,{frame,solid,tiles,dots,high,boards,block,bench},hall.tile,mappedBank,
      mappedBank&&island==='clouds'&&station.entrances.some(e=>e.id==='n4104714522'))
    return yield* finish()
  }
  const roofDispose=corten?yield* aaltoCrown(frame,solid,rock,high,group):undefined
  if(island&&island!=='corten')yield* islandCeiling(island,frame,solid,rock,high)
  for(const s of sides){
    yield
    const edge=(x:number,y:number,inset:number):Point=>[x,y,s*(half(x)-inset)]
    // A single barrel spans the narrow island. Its spring line meets both bore portals.
    const radius=harbour?5.85:5.95
    const arc=(x:number,t:number):Point=>narrow
      ?[x,4.18+1.66*Math.sin(t/2),s*(half(x)+4.7)*Math.cos(t/2)]
      :edge(x,4.18+3.1*Math.sin(t),radius*(1-Math.cos(t))-4.7)
    const segments=island?0:narrow?(high?100:64):high?24:14
    for(let i=0;i<segments;i++){
      yield
      const t=i*Math.PI/segments,next=(i+1)*Math.PI/segments
      const light=(v:number)=>.37+.88*Math.sin(v)**2+.29*Math.cos(v)
      const l=light(t),r=light(next)
      if(narrow){
        // Share one chord between each acoustic batten and its exposed backing.
        function joint(x:number):Point{
          const a=arc(x,t),b=arc(x,next)
          return [x,a[1]+.76*(b[1]-a[1]),a[2]+.76*(b[2]-a[2])]
        }
        solid.quad(arc(0,t),arc(length,t),joint(length),joint(0),hall.ceiling)
        const pitch=.22*(high?24:14)/segments
        rock.quad(joint(0),joint(length),arc(length,next),arc(0,next),hall.vault,[l,l,r,r],length/5,pitch*.24,(i+.76)*pitch)
      }else{
        rock.quad(arc(0,t),arc(length,t),arc(length,next),arc(0,next),harbour?0x807970:hall.vault,[l,l,r,r],length/5,.22,i*.22)
      }
      for(const x of [0,length]){
        const a=arc(x,t),b=arc(x,next)
        solid.quad(a,b,[x,4.18,b[2]],[x,4.18,a[2]],0x484848,[.45,.45,.9,.9])
      }
    }
    function wall(inset:number,y:number,h:number,color:number,light=1){
      solid.quad(edge(0,y,inset),edge(length,y,inset),edge(length,y+h,inset),edge(0,y+h,inset),color,[light*.62,light*.62,light,light])
    }
    wall(-4.7,-1.7,island?5.9:4.73,island?0x171a20:0x454549)
    const face=corten?aaltoFasciaInset:island?-4.42:-4.6
    const boardH=corten?.48:.67,base=2.93-boardH
    wall(face-.02,base-.05,boardH+.1,0x21252a)
    for(const [y,ink] of [[base,bandWhite],[base+boardH/2,bandRed]])
      solid.quad(edge(0,y,face),edge(length,y,face),edge(length,y+boardH/2,face),edge(0,y+boardH/2,face),ink)
    if(!island){
      wall(-4.64,.35,.08,steel)
      wall(-4.63,-.52,.11,0xc59339)
    }
    wall(0,-1.5,1.5,0x777579)
    wall(-.003,-.2,.19,0xb7b4ab)
    if(harbour)wall(7,4.15,.03,0x535359)
    else if(!narrow&&!island)wall(7.18,3.61,.62,black)
    if(!island)rock.quad(edge(0,3.03,-4.7),edge(length,3.03,-4.7),arc(length,0),arc(0,0),harbour?0x807970:hall.vault,[.66,.66,.68,.68],length/5,.22,-.22)
    if(profile.rockRibs){
      // Articulated twin-bore shotcrete rock ribs and warm track-vault uplight cove (Sörnäinen).
      const {spacing,depth,color:ribColor,uplight}=profile.rockRibs
      const ribCount=Math.max(2,Math.round(length/spacing))
      const ribSteps=high?16:10
      for(let r=1;r<ribCount;r++){
        const rx=length*r/ribCount
        for(let i=0;i<ribSteps;i++){
          const t0=i*Math.PI/ribSteps,t1=(i+1)*Math.PI/ribSteps
          const a0=arc(rx,t0),a1=arc(rx,t1)
          const b0:Point=[rx,a0[1]-depth*Math.sin(t0),a0[2]+s*depth*Math.cos(t0)]
          const b1:Point=[rx,a1[1]-depth*Math.sin(t1),a1[2]+s*depth*Math.cos(t1)]
          const w=.14
          solid.quad([b0[0]-w,b0[1],b0[2]],[b0[0]+w,b0[1],b0[2]],[b1[0]+w,b1[1],b1[2]],[b1[0]-w,b1[1],b1[2]],ribColor,[.52,.52,.92,.92])
          for(const k of sides){
            solid.quad([a0[0]+k*w,a0[1],a0[2]],[b0[0]+k*w,b0[1],b0[2]],[b1[0]+k*w,b1[1],b1[2]],[a1[0]+k*w,a1[1],a1[2]],ribColor,[.45,.75,.75,.45])
          }
        }
      }
      // Continuous warm uplight grazing the blasted bedrock above the outer track wall.
      solid.quad(edge(0,3.06,-4.6),edge(length,3.06,-4.6),edge(length,3.14,-4.6),edge(0,3.14,-4.6),uplight,[1.7,1.7,1.7,1.7])
    }
    const names=Math.round(length/13)
    for(let i=0;i<names;i++){
      yield
      const m=(i+.5)*length/names
      const w=corten?2.4:blue?3.48:3.02
      const row=ribbon(s,m,landings[0]?.[0]??0)
      sign(edge(m+s*w,base,face+.012),edge(m-s*w,base,face+.012),boardH,row)
      if(island&&!corten)box(m,3.015,s*(half(m)+4.47),w*2-.55,.09,.21,black)
    }
    for(let i=0;i<Math.round(length/period);i++){
      yield
      const x=i*period,end=x+period,m=x+period/2
      const p=(u:number,y:number,z:number)=>edge(u,y,z)
      if(!island&&!blue){
        const color=harbour?0x273342:profile.trackPanel
        solid.quad(p(x+.03,.46,-4.65),p(end-.03,.46,-4.65),p(end-.03,2.21,-4.65),p(x+.03,2.21,-4.65),color,[.49,.49,.95,.95])
        if(i%2)papers?.frame(p(m+s*1.28,.52,-4.62),p(m-s*1.28,.52,-4.62),1.66)
      }
      if(narrow){
        const z=s*(half(m)-1.04)
        box(m,3.54,z,period-.015,.57,1.98,hall.lining)
        box(m,3.5,z,period,.05,2.04,steel)
        for(const k of sides){
          box(m,4.1,z+k*.84,.046,1.7,.046,black)
          const dz=z+k*.48
          lamp([x+.06,3.49,dz-.32],[end-.06,3.49,dz-.32],[end-.06,3.49,dz+.32],[x+.06,3.49,dz+.32])
        }
      }
      if(harbour){
        if(i%6===0&&m>12&&m<length-12){
          const z=s*(half(m)-2.51)
          box(m,2.77,z,.14,.53,2.72,black)
          for(const d of sides)box(m,3.3,z+d*.86,.04,.606,.04,steel)
          for(const k of sides){
            const row=k*(landings[0][0]-m)>0?combined:s>0?eastbound:westbound
            sign([m-k*.08,2.8,z-1.3*k],[m-k*.08,2.8,z+1.3*k],.47,row)
          }
        }
        continue
      }
      for(const inset of narrow||island||kurvi?[]:[1.5,5.75]){
        const z=s*(half(m)-inset)
        box(m,3.65,z,period+.01,.16,.48,steel)
        lamp(p(x+.09,3.636,inset-.19),p(end-.09,3.636,inset-.19),p(end-.09,3.636,inset+.19),p(x+.09,3.636,inset+.19))
        box(m,3.8,z,.055,inset<2?3.49:2.51,.055,black)
      }
      if(!island&&i%8===4&&m>12&&m<length-12){
        const z=s*(half(m)-(narrow?2.45:3.5))
        box(m,2.77,z,.14,.53,3.15,black)
        for(const k of sides){
          box(m,3.3,z+k*1.25,.04,narrow?2.54:.55,.04,steel)
          const exit=landings.findIndex(([u],j)=>(!narrow||j===0)&&k*(u-m)>0)
          const row=exit<0?s>0?eastbound:westbound:shared||narrow?combined:exit+1
          sign([m-k*.08,2.8,z-1.51*k],[m-k*.08,2.8,z+1.51*k],.47,row)
        }
      }
      if(narrow||island)continue
      if(kurvi){
        // Sörnäinen: dark exposed steel open-grid ceiling directly over each platform aisle,
        // with recessed rectangular fluorescent light panels (matching real Sörnäinen platform).
        const zInner=half(m)-6.65,zOuter=half(m)-1.15
        const zMid=(zInner+zOuter)/2,zSpan=zOuter-zInner
        solid.quad(p(x,3.96,1.15),p(end,3.96,1.15),p(end,3.96,6.65),p(x,3.96,6.65),0x1d2024,[.7,.7,.7,.7])
        // Longitudinal & transverse dark steel grid beams.
        for(const inset of [1.25,2.6,3.95,5.3,6.6]){
          box(m,3.72,s*(half(m)-inset),period+.02,.18,.08,black)
        }
        for(let j=0;j<2;j++){
          const gx=x+j*period/2
          box(gx,3.72,s*zMid,.08,.18,zSpan,black)
        }
        // Recessed rectangular white LED troffers over the aisle and platform edge.
        for(const inset of [1.9,4.6]){
          const lx=m+(inset>3?.91:0),lz=s*(half(m)-inset)
          box(lx,3.73,lz,1.7,.07,.44,0xd0d4d8)
          lamp([lx-.78,3.72,lz-.17],[lx+.78,3.72,lz-.17],[lx+.78,3.72,lz+.17],[lx-.78,3.72,lz+.17])
        }
        continue
      }
      const span=grid?12:high?4:2
      for(let j=0;j<span;j++){
        const a=x+j*period/span,b=a+period/span-(grid?.058:.022)
        solid.quad(p(a,3.82,1.24),p(b,3.82,1.24),p(b,3.82,7.23),p(a,3.82,7.23),hall.ceiling,[1.1,1.1,.65,.65])
      }
      box(m,3.92,s*(half(m)-4.21),period+.025,.15,6.03,black)
      for(const inset of [1.23,1.78,5.48,6.02])box(m,3.61,s*(half(m)-inset),period+.02,.11,.047,0x736f6a)
      if(!blue&&i%7===1&&m>18&&m<length-19){
        const z=s*(half(m)-5.65)
        box(m,2.64,z,4.44,.72,.16,black)
        for(const k of sides){
          sign([m-2.15*k,2.67,z+.085*k],[m+2.15*k,2.67,z+.085*k],.66,0)
          box(m+1.63*k,3.36,z,.052,.51,.052,steel)
        }
      }
    }

    if(corten){aaltoPaving(frame,tiles,s);continue}
    // Distance from the platform edge, then the light received from each fluorescent row.
    const bands=[[0,.52],[.42,.72],[.67,.81],[.98,.93],[1.32,1],[1.53,1.32],[1.78,1],[2.5,.83],[4,.59],[5.75,1.02],[7.2,.63],[8.45,.4],[9.6,.59]]
    // At Sörnäinen pale tiles run up to a painted line, and dark stone lies behind it.
    const pale=onScreen(kurvi,false)
    if(pale)bands.splice(0,5,[0,.62],[.3,.78],[.62,.93],[.95,1.1],[1.07,1.05])
    if(island)bands.splice(8,5,[3.64,.86],[4,.97],[5.75,.91],[7.2,.69])
    if(narrow)bands.splice(9)
    const count=Math.round(length/period)*2
    for(let i=0;i<count;i++){
      yield
      const x=length*i/count,end=length*(i+1)/count
      const l=i%2?1:.89,r=i%2?.89:1
      for(let j=0;j<bands.length;j++){
        const [u,a]=bands[j],[v,b]=bands[j+1]??[half(x),.72]
        const [p,q]=strip(x,end,s,u,0)
        const [d,c]:Point[]=j===bands.length-1?[[x,0,0],[end,0,0]]:strip(x,end,s,v,0)
        const batch=j===2&&!island&&!pale?dots:tiles
        const tint=pale?(j===3?0xf9cd3a:j<3?0xf2eee3:0xaaa395):kurvi?(j===1?0xf9cd3a:j===2?0xf2eee3:0xd9d3c7):island?(j===1?0xeed465:j===2?0xeee9cf:hall.tile):j===1?0xebe0c3:j===2?0xffffed:hall.tile
        batch.quad(p,q,c,d,tint,[l*a,r*a,r*b,l*b],(end-x)/(batch===dots?.62:4),(v-u)/(batch===dots?.31:4),u/4)
      }
    }
  }

  const aaltoA=station.id===AALTO&&nativeAaltoA?station.entrances.find(e=>e.id===AALTO_CAMPUS):undefined
  const aaltoB=station.id===AALTO&&nativeAaltoB?station.entrances.find(e=>e.id===AALTO_TIETOTIE):undefined
  const landingsAtEnds=[aaltoA&&local(aaltoA.landing),aaltoB&&local(aaltoB.landing)]
  for(const x of [0,length]){
    yield
    const z=half(x)
    const at=landingsAtEnds.find(e=>e&&x===(e[0]<length/2?0:length))
    if(at&&aaltoGlass&&aaltoBoards){aaltoEnd(solid,aaltoGlass,aaltoBoards,block,x,z);continue}
    const northMouth=x===length?sornNorth:undefined
    const open=!!at||!!northMouth,centre=at?at[2]:0
    const clearHalf=northMouth?.wallHalf??1.95
    const abutments=open?[[-z,centre-clearHalf],[centre+clearHalf,z]]:[[-z,z]]
    if(northMouth){
      for(const [a,b] of abutments)kurviAbutment(solid,sign,x,a,b,hall.lining,b<0?right:left)
      solid.quad([x,northMouth.headroom+.035,-clearHalf],[x,northMouth.headroom+.035,clearHalf],
        [x,4.18,clearHalf],[x,4.18,-clearHalf],black)
      continue
    }
    const inner=x===0?.12:length-.12
    for(const [a,b] of abutments){
      yield
      solid.quad([x,0,a],[x,0,b],[x,3.06,b],[x,3.06,a],hall.lining,[.23,.23,.55,.55])
      box(x,2.48,(a+b)*.5,.1,.38,b-a,bandRed,true)
      box(inner,0,(a+b)*.5,.12,.32,b-a,black)
    }
    // The actual A opening joins its platform apron. The two unrelated
    // bore walls, rim, old B entrance and all collision stay unchanged.
    function lintel(a:number,b:number,y:number,base=3.06){
      solid.quad([x,base,a],[x,base,b],[x,y,b],[x,y,a],black)
    }
    if(harbour){
      lintel(-z,7-z,4.18)
      lintel(7-z,z-7,4.15)
      lintel(z-7,z,4.18)
    }else if(open){
      for(const [a,b] of abutments)lintel(a,b,4.18)
      lintel(centre-clearHalf,centre+clearHalf,4.18,3.66)
    }else lintel(-z,z,4.18)
    for(let dz=-z+.55;dz<z;dz+=.77){
      yield
      if(!open||Math.abs(dz-centre)>clearHalf+.045)box(inner,.32,dz,.04,2.14,.025,black)
    }
    for(const s of sides){
      yield
      const offset=s*(z-2.7)
      box(inner,.08,offset,.12,2.25,1.54,black)
      box(inner,.08,offset,.16,2.18,1.41,steel)
      box(inner,1.01,offset,.2,.08,1.37,black)
      box(inner,1.43,offset,.19,.52,.52,0x354752)
    }
  }
  const bays=Math.round(length/6)
  for(let i=0;!narrow&&!island&&i<bays;i++){
    yield
    const a=length*i/bays,b=length*(i+1)/bays,m=(a+b)/2
    const u=half(a)-7,v=half(b)-7
    if(kurvi){
      // Black exposed grid over the central passage, with short inset fluorescent trays.
      solid.quad([a,4.15,-u],[b,4.15,-v],[b,4.15,v],[a,4.15,u],hall.ceiling)
      box(m,3.54,0,.14,.56,u+v,black)
      for(let j=-6;j<=6;j++){
        const z=2*j
        box(m,3.72,z,b-a,.43,.13,black)
        if(j%2===0)continue
        for(const k of sides){
          const x=m+k*1.5
          box(x,3.61,z,2.4,.15,.4,steel)
          lamp([x-1.16,3.6,z-.16],[x+1.16,3.6,z-.16],[x+1.16,3.6,z+.16],[x-1.16,3.6,z+.16])
        }
      }
      continue
    }
    if(harbour){
      const vault=(x:number,t:number):Point=>[x,4.15+1.25*Math.sin(t*Math.PI)*(1+.12*Math.cos(x*1.3)),(half(x)-7)*(2*t-1)]
      for(let j=0;j<12;j++){
        const l=j/12,r=(j+1)/12
        const glow=.87+.24*Math.cos(3*j+i)
        rock.quad(vault(a,l),vault(b,l),vault(b,r),vault(a,r),0x6a7074,[glow,1.2,1.2,glow],1,.24,.24*j)
        for(const x of [0,length])if(a===x||b===x){
          const p=vault(x,l),q=vault(x,r)
          solid.quad(p,q,[x,4.15,q[2]],[x,4.15,p[2]],hall.lining)
        }
      }
      continue
    }
    solid.quad([a,4.15,-u],[b,4.15,-v],[b,4.15,v],[a,4.15,u],hall.ceiling,[.56,.75,.75,.56])
    box(m,3.86,0,.22,.29,2*Math.min(half(m-.11)-7,half(m+.11)-7),grid?black:steel)
    for(let z=0;z<Math.min(u,v)-.6;z+=3.8){
      yield
      lamp([a+.2,4.13,z-.14],[b-.2,4.13,z-.14],[b-.2,4.13,z+.14],[a+.2,4.13,z+.14])
      if(z!==0)lamp([a+.2,4.13,-z-.14],[b-.2,4.13,-z-.14],[b-.2,4.13,-z+.14],[a+.2,4.13,-z+.14])
    }
  }

  function bench(x:number,z:number,s:number){
    for(const dx of [-1,0,1])block(x+dx,z,.64)
    // Sörnäinen has the seats of Hakaniemi. Phones keep the plain ones.
    if(kurvi&&initialLevel.reflections)return curvedSeats(solid,x,z-s*.3,[s],high)
    for(const dx of [-1.12,1.12]){
      box(x+dx,0,z,.12,.43,.48,steel)
      box(x+dx,.38,z,.08,.28,.055,steel)
      box(x+dx,.65,z,.08,.055,.48,steel)
    }
    box(x,.34,z,3,.08,.33,black)
    for(let i=0;i<5;i++){
      const u=x+(i-2)*.6
      box(u,.42,z,.565,.078,.54,hall.seat)
      box(u,.48,z-s*.245,.565,.42,.074,hall.seat)
      box(u,.88,z-s*.245,.565,.042,.08,steel)
    }
    for(const side of sides){
      solid.quad([x-1.6,.009,z],[x+1.6,.009,z],[x+1.6,.009,z+side*.49],[x-1.6,.009,z+side*.49],0x8e887e,[.38,.38,.98,.98])
    }
  }

  let seats:(()=>void)|undefined
  if(corten)seats=aaltoSeating(frame,solid,group,station,line,block)
  else if(island){
    for(const x of [16,32,64,80]){
      for(let j=-2;j<=2;j++)block(x+j*.76,0,.92)
      box(x,0,0,3.62,2.7,1.34,0x41454b)
      box(x,2.7,0,3.72,.1,1.42,steel)
      for(const s of sides){
        bench(x,s*1.05,s)
        box(x,1,s*.68,3.5,1.6,.04,hall.lining)
        sign([x-s*1.68,1.07,s*.71],[x+s*1.68,1.07,s*.71],.92,diagram)
        sign([x-s*1.68,2.03,s*.71],[x+s*1.68,2.03,s*.71],.52,0)
        box(x,2.59,s*.74,3.55,.055,.15,white)
        for(let j=0;j<(high?28:14);j++){
          box(x+s*1.82,.15+j*(high?.09:.18),0,.05,.058,1.28,steel)
        }
      }
    }
  }
  if(narrow){
    for(let x=16;x<length-9;x+=12){
      if(landings.some(([u])=>Math.abs(u-x)<12))continue
      hakaniemiSeating(solid,x,high,block,sign,diagram)
    }
  }
  if(harbour)yield* harbourPlatform(frame,landings[0],solid,rock,block,sign,high)
  if(kurvi){
    const coreSpans:[number,number][]=[[4,24],[30,56],[62,88],[94,Math.min(106,length-14)]]
    for(const [x0,x1] of coreSpans){
      if(x1-x0<4)continue
      const cx=(x0+x1)/2,cw=x1-x0
      const faceHalf=Math.max(1.2,half(cx)-6.6)
      // Solid central rock/concrete dividing mass closing off the middle between both platforms.
      box(cx,0,0,cw,4.15,faceHalf*2,0x23262a)
      kurviEnds(solid,x0,x1,faceHalf,hall.lining,block,enamel)
      if(shared&&x1===coreSpans.at(-1)![1])kurviLanding(solid,sign,diagram,x1,faceHalf,sornNorth?[length+2.2,0,0]:landings[0])
      // Register collision along the solid core perimeter while leaving cross-passages open.
      for(let bx=x0+.6;bx<=x1-.6;bx+=1.6){
        for(const s of sides)block(bx,s*(faceHalf-.35),.72)
      }
      for(const s of sides){
        const faceZ=s*faceHalf
        // Dark granite plinth at the base of the central dividing wall.
        box(cx,0,faceZ+s*.03,cw+.04,.22,.08,0x3d4045)
        // Signature glossy bright yellow enamel square cassette panels (y = 0.22..2.22).
        const cols=Math.max(4,Math.round(cw/1.15))
        const colW=cw/cols
        for(let col=0;col<cols;col++){
          for(let row=0;row<3;row++){
            const a=x0+col*colW+.02,b=a+colW-.04
            const y=.22+row*.66,d=faceZ+s*.055
            ;(enamel??solid).quad([a,y,d],[b,y,d],[b,y+.635,d],[a,y+.635,d],hall.lining,[.92,.92,1.16,1.16],col+.9999,.9999,row,col)
          }
        }
        // Continuous white info stripe (Ulos A–E) + bright orange-red Sörnäinen · Sörnäs band.
        box(cx,2.22,faceZ+s*.065,cw+.04,.25,.08,bandWhite,true)
        box(cx,2.47,faceZ+s*.07,cw+.04,.40,.08,bandRed,true)
        // Bilingual station name along the orange-red band.
        const nameSpan=Math.min(4.2,cw*.4)
        const dSign=faceZ+s*.115
        sign([cx-s*nameSpan/2,2.49,dSign],[cx+s*nameSpan/2,2.49,dSign],.36,0)
        // Dark charcoal vertically ribbed upper wall rising to the open-grid ceiling.
        box(cx,2.87,faceZ+s*.05,cw+.04,1.28,.08,0x25282c)
        if(high){
          for(let rx=x0+.2;rx<x1-.1;rx+=.35){
            box(rx,2.87,faceZ+s*.095,.04,1.25,.025,0x191b1e)
          }
        }
        // Warm wooden slatted benches, red vending machine, and backlit station map frames.
        const benchZ=faceZ+s*.68
        if(cw>=14){
          bench(cx-cw*.26,benchZ,s)
          bench(cx+cw*.24,benchZ,s)
          // Iconic red vending/snack kiosk recessed beside the yellow wall.
          const vx=cx-cw*.02,vz=faceZ+s*.42
          if(panes)drinksMachine(solid,panes,vx,vz,[0,s])
          else{
            box(vx,0,vz,1.12,1.98,.72,0x45494e)
            box(vx,.08,vz+s*.35,.96,1.82,.04,0xb82222)
            box(vx,.82,vz+s*.38,.72,.82,.03,0xd8e2ea)
          }
          block(vx,vz,.62)
          // Backlit HSL station map frame on the yellow wall.
          const mx=cx+cw*.02+3.2
          if(mx<x1-2.5){
            box(mx,.98,faceZ+s*.09,2.2,1.16,.07,steel)
            sign([mx+s*1.04,1.04,faceZ+s*.13],[mx-s*1.04,1.04,faceZ+s*.13],1.04,diagram)
          }
        }else{
          bench(cx,benchZ,s)
        }
      }
    }
    for(const s of sides){
      // From the tracks, turn across the apron towards the single off-centre landing.
      const turn=s*(half(length)-4.5)
      if(!sornNorth)sign([length-.24,2.4,turn-2.2],[length-.24,2.4,turn+2.2],.69,s>0?left:right)
      // Speckled granite with pairs of dark bands across the way. Phones keep the plainer bands along it as well.
      for(const inset of onScreen<number[]>([],[3.4,6.15])){
        const [a,b]=strip(0,length,s,inset,.004),[d,c]=strip(0,length,s,inset+.34,.004)
        solid.quad(a,b,c,d,0x55585c)
      }
      const wide=onScreen(.24,.42)
      for(let tx=6;tx<length-4;tx+=8)for(const x of onScreen([tx,tx+.62],[tx])){
        const [a,b]=strip(x,x+wide,s,1.1,.004),[d,c]=strip(x,x+wide,s,6.2,.004)
        solid.quad(a,b,c,d,onScreen(0x46464a,0x55585c))
      }
    }
  }
  const central=yield* centralPlatform({station,mappedBank,frame,solid,landings,block,bench,sign,diagram,high})
  if(station.id==='1000104'&&shared){
    // Coming back along either boarding strip, turn inwards at the
    // west end. From there the reverse face leads to the A/B bank.
    for(const s of sides){
      const offset=s*(half(0)-5.9)
      box(.21,2.38,offset,.12,.76,4.76,black)
      sign([.282,2.42,offset+2.32],[.282,2.42,offset-2.32],.68,s<0?left:right)
      const z=landings[0][2]+s*2.08
      sign([8.658,2.563,z+1.91],[8.658,2.563,z-1.91],.59,combined)
    }
  }
  // Several street doors can share a single escalator bank.
  for(const [index,[u,,v]] of landings.entries()){
    yield
    if(mappedBank||sornNorth||index&&shared)continue
    const s=u<length/2?-1:1
    const front=u+(blue?1.35:2)*s,run=Math.min(6,s<0?front:length-front)-.12
    const z=narrow?0:Math.max(5.75-half(u),Math.min(half(u)-5.75,v))
    // Keep boarding aisles and collision extents while fitting the western three-bank mouths.
    const triple=island||harbour
    const scale=narrow?.64:1
    function stairBox(x:number,y:number,d:number,w:number,h:number,depth:number,color:number){
      box(x,y,z+(d-z)*scale,w,h,depth*scale,color)
    }
    const x=front+s*run/2
    const steps=Math.ceil(run/.72)
    for(let i=0;i<steps;i++)for(let j=-3;j<=3;j++)block(front+s*run*(i+.5)/steps,z+j*.69*scale,.58)
    if(corten){
      const campus=station.id===AALTO&&station.entrances[index].id===AALTO_CAMPUS
      // Only the real route owns A's stairs in the shared-depth pilot.
      // Keep the existing island contact, obstacle layout, and B artwork.
      if(!(nativeAaltoA&&campus)&&!(nativeAaltoB&&station.id===AALTO&&station.entrances[index].id===AALTO_TIETOTIE))aaltoThreshold(solid,sign,index,front,s,run,z,campus?3:2)
      continue
    }
    if(central){
      centralThreshold(station,solid,sign,index,shared,front,s,run,z)
      continue
    }
    stairBox(front+s*run,0,z,.14,3.8,4.68,black)
    for(const k of sides){
      yield
      stairBox(x,.001,z+k*2.15,run,3.8,.46,hall.lining)
      stairBox(x,0,z+k*2.15,run+.02,.25,.5,steel)
      stairBox(x,2.55,z+k*2.15,run+.02,.32,.5,bandRed)
    }
    const lane=triple?1.19:1.8
    for(const k of triple?[-1,0,1]:[-.5,.5]){
      yield
      stairBox(x,0,z+k*lane,run,.055,lane-.15,black)
      const n=Math.floor(run/.3)
      for(let j=0;j<n;j++){
        const d=(j+.5)*run/n
        stairBox(front+s*d,0,z+k*lane,run/n,.16*(j+1),lane-.27,steel)
        stairBox(front+s*d,.16*(j+1),z+k*lane,.048,.014,lane-.26,0xcac39c)
      }
    }
    for(const dz of triple?[-1.785,-.595,.595,1.785]:[-1.78*scale,0,1.78*scale]){
      yield
      const end=front+s*run,rise=.16*Math.floor(run/.3),seam=.83
      for(const k of sides){
        const a=z+dz+k*.095*scale
        solid.quad([front,0,a],[end,0,a],[end,rise+seam,a],[front,seam,a],steel,[.49,.42,.94,1])
        solid.quad([front,seam,a],[end,rise+seam,a],[end,rise+.94,a],[front,.94,a],black)
      }
      solid.quad([front,.94,z+dz-.1*scale],[end,rise+.94,z+dz-.1*scale],[end,rise+.94,z+dz+.1*scale],[front,.94,z+dz+.1*scale],black)
      box(front,0,z+dz,.1,.94,.2*scale,steel)
    }
    stairBox(x,3.06,z,run,narrow?2.84:harbour?2.53:1.09,4.77,black)
    if(narrow){
      stairBox(front,3.55,z,.15,2.33,4.76,hall.lining)
      for(let j=-9;j<=9;j++)stairBox(front,3.55,z+j*.24,.18,2.33,.034,steel)
    }
    if(island){
      stairBox(front,3.59,z,.19,1.79,4.77,hall.lining)
      for(let j=-12;j<=12;j++)stairBox(front,3.59,z+j*.19,.22,1.79,.042,steel)
      stairBox(front,5.38,z,.28,.08,4.85,white)
      stairBox(front,5.46,z,.18,.34,4.77,black)
      for(let j=0;j<7;j++){
        stairBox(front+s*(run-.09),1.04+j*.24,z,.045,.045,3.84,0x535b62)
      }
    }
    stairBox(front,2.74,z,.22,.85,4.8,black)
    if(kurvi&&shared&&landings.length>2){
      // Illuminated yellow-amber surround framing Sörnäinen's shared A–E escalator bank.
      stairBox(front,3.59,z,.22,.56,4.82,hall.lining)
      for(const k of sides)stairBox(front,0,z+k*2.38,.24,3.59,.1,hall.lining)
    }
    const face=front-s*.12
    if(harbour){
      sign([face,3.1,z+2.28],[face,3.1,z-2.28],.47,0)
      sign([face,2.77,z+1.58],[face,2.77,z-1.58],.32,combined)
    }else if(shared&&landings.length>2){
      sign([face,2.8,z-s*2.3],[face,2.8,z+s*2.3],.72,combined)
    }else if(shared){
      for(const k of sides)sign([face,2.91,z+s*k*1.16-s*1.12],[face,2.91,z+s*k*1.16+s*1.12],.49,k<0?1:2)
    }else sign([face,2.8,z-s*2.3*scale],[face,2.8,z+s*2.3*scale],.72,index+1)
    lamp([front,2.73,z-1.9*scale],[front+s*.25,2.73,z-1.9*scale],[front+s*.25,2.73,z+1.9*scale],[front,2.73,z+1.9*scale])
  }

  return yield* finish(()=>{seats?.();roofDispose?.()})
  function* finish(release?:void|(()=>void)):Steps<Platform>{
    const dispose=yield* finishEach([solid,rock,tiles,dots],group)
    if(aaltoGlass&&aaltoBoards)dispose.push(yield* aaltoGlass.finishing(group,.22),yield* aaltoBoards.finishing(group,world))
    dispose.push(yield* boards.finishing(group,world))
    const central=interior===rautatientori
    if(central)lightIsland(group,frame,maps.stone)
    if(ultra&&profile.worn)wear(group,maps.stone,kurvi)
    if(papers)dispose.push(yield* papers.finishing(group))
    if(panes)dispose.push(yield* panes.finishing(group,.2))
    if(enamel){dispose.push(yield* enamel.finishing(group));dressLast(group,enamelled)}
    const bright=island&&island!=='sea'&&island!=='ice'
    const lamps=yield* platformLightSteps(group,frame,maps.stone,central?'central':bright?'island':'vault',maps.tactile,!harbour&&profile.pierStyle!=='blue-pier'&&(!island||bright)&&{half:half(length/2)})
    if(lamps)dispose.push(lamps)
    if(followed)dispose.push(followHall(group,frame,kamppiWestEnd))
    if(opening?.length){
      const materials=new Set<Material>(),keep=outside(opening)
      for(const item of group.children)if(item instanceof Mesh&&!Array.isArray(item.material))materials.add(item.material)
      for(const m of materials)cutOpening(m,keep)
    }
    return {mappedBank,group,centre,dispose(){for(const free of dispose)free();release?.()}}
  }
}

/** Forty years of feet on the floor, and concrete that shows its age. */
function wear(group:Group,stone:Texture,kurvi:boolean){
  for(const mesh of group.children)if(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial&&!mesh.material.colorNode){
    const m=mesh.material
    if(m.userData.platformFloor)dress(m,{colorNode:kurvi?trodden(ink.mul(.5).add(painted.mul(.32)),8,.05):trodden(painted,8,.17)})
    else if(m.map===stone)dress(m,{colorNode:rawConcrete(kurvi?2.5:1.05)})
  }
}

interface Platform {
  mappedBank?:boolean
  group:Group
  centre:Point
  dispose():void
}

export interface DeferredPlatform {
  fixtures?:Obstacle[]
  /** Nothing while its doors are still to come. */
  ensure():Obstacle[]|undefined
}

/** What a station's own doors and rooms change on its platform. */
export interface PlatformFittings {
  readonly aaltoA?:boolean
  readonly aaltoB?:boolean
  /** The room that the city already draws. */
  readonly tapiola?:ReturnType<typeof createTapiola>
  readonly sornainen?:SornainenNorthApron
  /** Whether the doors of a station are still to come. Its platform waits for them, because they open its ceiling. */
  waits?(station:string):boolean
}

/** Metres around a street door from where its stairs can be seen. */
const DOORWAY=30
/** Whether somebody stands in the street, away from all the doors of a station. */
export const onStreet=(doors:Station['entrances'],x:number,y:number,z:number)=>
  y>Math.min(...doors.map(door=>door.y))-1.5&&doors.every(door=>Math.hypot(door.x-x,door.z-z)>DOORWAY)

export function createStations(stations:readonly Station[],quality:Quality,privateTapiola=false,line=stations,openings:ReadonlyMap<string,Plane[][]>=new Map(),fittings:PlatformFittings={},defer=false,builder=works){
  const externalTapiola=fittings.tapiola
  const group=new Group(),maps=finishes(),obstacles:Obstacle[]=[]
  const sources=new Map<Station,Group>()
  const deferred=new Map<string,DeferredPlatform>()
  const rooms=stations.flatMap(station=>{
    if(station.id!==KEILANIEMI&&(station.platforms||station.id==='1000108'))return []
    const profile=getStationProfile(station.id)
    const draw=station.id===KEILANIEMI?
      (fixtures:Obstacle[])=>createKeilaniemiPlatform(station,line,quality,maps,fixtures):
      profile&&((fixtures:Obstacle[])=>build(station,profile,line,quality,maps,fixtures,openings.get(station.id),fittings.aaltoA,fittings.aaltoB,fittings.sornainen))
    if(!draw)return []
    const centre=stationRoom(station).frame.centre
    const range=Math.max(14,...station.entrances.map(e=>Math.abs(e.y-centre[1])+3))
    if(!defer){
      const live=complete(draw(obstacles)),host=live.group
      host.name=station.fi
      host.userData.stationId=station.id
      sources.set(station,host)
      return [{group:host,dispose(){live.dispose()},update(x:number,y:number,z:number,_aboard:boolean){
        host.visible=Math.abs(y-centre[1])<range&&Math.hypot(x-centre[0],z-centre[2])<NEED
      }}]
    }
    const host=new Group()
    host.name=station.fi
    host.userData.stationId=station.id
    sources.set(station,host)
    // A restore can check footing before the first camera update. Keep the
    // small fixture list across evictions and never append it on re-entry.
    const room=new Room(host,function*(){
      const fixtures:Obstacle[]=[],live=yield* draw(fixtures)
      host.add(live.group)
      entry.fixtures??=fixtures
      return live
    },builder,()=>{host.visible=false})
    const entry:DeferredPlatform={ensure(){
      if(fittings.waits?.(station.id))return
      if(!entry.fixtures)room.finish()
      return entry.fixtures??[]
    }}
    deferred.set(station.id,entry)
    return [{group:host,dispose(){room.drop()},update(x:number,y:number,z:number,aboard:boolean){
      if(fittings.waits?.(station.id))return
      const distance=Math.hypot(x-centre[0],z-centre[2])
      const near=Math.abs(y-centre[1])<range&&distance<NEED
      // Nobody sees a deep platform from the street. A walker can reach it, and has the way down for building it.
      const above=y>centre[1]+DEEP
      room.visit(distance,near&&!above,distance<builder.begin&&!(aboard&&above))
      host.visible=near&&!!room.live&&!(above&&onStreet(station.entrances,x,y,z))
    }}]
  })
  for(const room of rooms)group.add(room.group)
  const tap=privateTapiola?stations.find(isTapiolaH):undefined
  const tapiola=tap?externalTapiola??createTapiola(tap,quality,{platform:tap.platform[0][1],hall:H_HALL_Y,westHalf:-9,terminal:1}):undefined
  if(tapiola){if(!externalTapiola)group.add(tapiola.group);obstacles.push(...tapiola.obstacles)}
  const result={group,obstacles,tapiola,deferred,
    /** Moves the stairs and screens that keep the time of the Metro. */
    animate(clock:number){tapiola?.update(clock)},
    update({x,y,z}:{x:number;y:number;z:number},aboard=false){
      for(const room of rooms)room.update(x,y,z,aboard)
      if(tapiola&&!externalTapiola)tapiola.group.visible=Math.hypot(x-H_POINT[0],z-H_POINT[2])<180&&y<16
    },
    dispose(){
      compiledRooms.delete(result)
      group.removeFromParent()
      group.clear()
      for(const room of rooms)room.dispose()
      if(!externalTapiola)tapiola?.dispose()
      for(const map of Object.values(maps))map.dispose()
    }
  }
  compiledRooms.set(result,sources)
  return result
}
