import type {Node} from 'three/webgpu'
import {createKansallinen} from './kansallinen/index.js'
import {createOodi} from './civic/oodi.js'
import {createMusiikkitalo} from './civic/musiikkitalo.js'
import {createKirjasto} from './civic/kirjasto.js'
import {createPaavali} from './civic/paavali.js'
import {createIlmala,createVesilinna} from './civic/vesilinnat.js'
import {createOpera} from './civic/opera.js'
import {anchor as reiheri,createReiheri} from './reiheri/index.js'
import {anchor as messukeskus,createMessukeskus} from './messukeskus/index.js'
import {anchor as saari,createSaari} from './saari/index.js'
import {anchor as laajasalo,createLaajasalo} from './laajasalo/index.js'
import {factory,centre,createArabiaFactory,createArabiaCentre} from './arabianranta/index.js'
import {anchor as kiasmaAnchor,createKiasma,replacedIds as kiasma} from './kiasma/index.js'
import {createKamppi,replacedIds as kamppi} from './kamppi/index.js'
import {createFinlandia,replacedIds as finlandia} from './finlandia/index.js'
import {createEduskunta,replacedIds as parliament} from './eduskunta/index.js'
import {hour} from './hour.js'
import {createLansi,blocks as portBlocks,replacedIds as port} from './lansi/index.js'
import {Mesh,type Camera,type Group} from 'three'
import {packPiece} from '../../render/packed.js'
import type {Ground} from '../ground/spatial.js'
import type {StationParts} from './station-parts.js'
import {createKallio,replacedIds as church} from './kallio/index.js'
import {createTuomiokirkko,replacedIds as cathedral} from './tuomiokirkko/index.js'
import * as churchAt from './kallio/ground.js'
import * as cathedralAt from './tuomiokirkko/ground.js'
import {anchor as aleksanteri,blocks as monumentBlocks,createAleksanteri} from './aleksanteri/index.js'
import {createEira,blocks as hospitalBlocks,replacedIds as hospital} from './eira/index.js'
import {createOlympia,replacedIds as terminal} from './olympia/index.js'
import {blocks as terminalBlocks} from './olympia/site.js'
import {createStocka,replacedIds as departmentStore} from './stocka/index.js'
import {createVanhaHalli,replacedIds as hall} from './vanhahalli/index.js'

export const southIds=['b740067',...church,...cathedral,...hospital,...terminal,...departmentStore,...hall,...port,...parliament,...finlandia,...kamppi,...kiasma,'b793735','b739766','b875020','b746149','b741006','b739675','b740042','b739932']
type Light={clock:number,night:number,mains?:(x:number,z:number)=>number}
type Position=Pick<Camera,'position'>
type Building={group:Group,dispose():void}

// Ground queries remain available independently of visual detail. Retire
// nearby street models beyond their visible radius with a margin for turns.
export function createSouth(root:Group,ground:Ground,quality:number,mobile:boolean,street?:unknown,parts:StationParts=new Set(),sun?:Node<'vec3'>){
  // Only the terminals have level-aware geometry. A separate deck must
  // remain walkable above a ground-only hospital footprint.
  ground.southBlocks=(x,z,y,deck)=>terminalBlocks(x,z,y)||portBlocks(x,z,y)||(!deck&&(hospitalBlocks(x,z)||monumentBlocks(x,z)))
  const pack=({group}:Building)=>{if(mobile)group.traverse(o=>{if(o instanceof Mesh)packPiece(o)})}
  function site<T extends Building>(x:number,z:number,radius:number,build:()=>T,
      update:(b:T,ctx:Light,camera:Position)=>void){
    let model:T|undefined
    const limit=mobile?Math.min(radius,850):radius
    function retire(){
      if(model){
        model.group.removeFromParent()
        model.dispose()
        model=undefined
      }
    }
    function draw(ctx:Light,camera:Position,allowBuild:boolean){
      const p=camera.position,d2=(p.x-x)**2+(p.z-z)**2
      if(d2>limit*limit){
        if(model)model.group.visible=false
        if(d2>(limit+260)**2)retire()
        return
      }
      const fresh=!model
      if(!model){
        if(!allowBuild)return
        model=build()
        pack(model)
        root.add(model.group)
      }
      model.group.visible=true
      update(model,ctx.mains?{...ctx,night:ctx.night*ctx.mains(x,z)}:ctx,camera)
      return fresh
    }
    return {draw,retire}
  }
  // The two churches are also distant skyline features.
  const cathedral=createTuomiokirkko(quality,sun),church=createKallio()
  pack(cathedral)
  pack(church)
  root.add(cathedral.group,church.group)
  const sites=[
    site(-777.3,-561.3,1650,()=>createKansallinen(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(kiasmaAnchor.x,kiasmaAnchor.z,1300,()=>createKiasma(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(reiheri.x,reiheri.z,reiheri.radius,()=>createReiheri(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(messukeskus.x,messukeskus.z,messukeskus.radius,()=>createMessukeskus(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(saari.x,saari.z,saari.radius,()=>createSaari(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(laajasalo.x,laajasalo.z,laajasalo.radius,()=>createLaajasalo(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(factory.x,factory.z,factory.radius,()=>createArabiaFactory(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(centre.x,centre.z,centre.radius,()=>createArabiaCentre(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(-900,-1300,1460,()=>createOpera(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(428,-1532,1150,()=>createKirjasto(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(776,-3073,1760,()=>createPaavali(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(-437,-425,1430,()=>createOodi(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(-1502,-4107,1350,()=>createIlmala(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(-1621,-4134,1350,()=>createVesilinna(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(-608,-432,1320,()=>createMusiikkitalo(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(-728,83,1450,()=>createKamppi(mobile?0:quality,parts.has('kamppi-d')),(b,c)=>b.update(c.night,c.clock)),
    site(-690,-670,1600,()=>createFinlandia(mobile?0:quality),(b,c)=>b.update(c.night)),
    site(-694.53,-308.17,1650,()=>createEduskunta(quality),(b,c)=>b.update(c.night,c.clock)),
    site(-1712.7,2186.3,1720,()=>createLansi(quality),(b,c)=>b.update(c.night,c.clock)),
    site(aleksanteri.x,aleksanteri.z,aleksanteri.radius,()=>createAleksanteri(mobile?0:quality),()=>{}),
    site(-222,160,1350,createStocka,(b,c)=>b.update(c.night,c.clock)),
    site(-248,1347,1150,createEira,(b,c)=>b.update(c.night)),
    site(378,414,1450,()=>createVanhaHalli({mobile,street}),(b,c,a)=>b.update(c,a)),
    site(698,1026,2100,()=>createOlympia(quality,ground),(b,c,a)=>b.update(c,a,quality)),
  ]
  return {
    update(ctx:Light,camera:Position,sealed=false){
      hour.value=ctx.night
      cathedral.update(ctx.night*(ctx.mains?.(cathedralAt.east,cathedralAt.south)??1))
      church.update(ctx.night*(ctx.mains?.(churchAt.east,churchAt.south)??1))
      // One new landmark per underground update. Always retire distant ones.
      let allowBuild=true
      for(const entry of sites)if(entry.draw(ctx,camera,allowBuild)&&sealed)allowBuild=false
    },
    dispose(){
      for(const entry of sites)entry.retire()
      cathedral.dispose()
      church.dispose()
      ground.southBlocks=undefined
    }
  }
}
