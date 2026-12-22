import {aaltoAThreshold} from '../../metro/aalto/a-approach.js'
import {keilaGThreshold} from '../../metro/keilaniemi/g-approach.js'
import {keilaFThreshold} from '../../metro/keilaniemi/f-approach.js'
import {keilaAThreshold} from '../../metro/keilaniemi/a-approach.js'
import {KEILANIEMI,KEILA_A,KEILA_F,KEILA_G,keilaShells} from '../../metro/keilaniemi/geometry.js'
import {AALTO,AALTO_CAMPUS,aaltoBearing} from '../../metro/aalto/layout.js'
import type {Station} from '../platforms/frame.js'

interface Approach {
  dx:number
  dz:number
  dy:number
  bearing:number
}

// Street offsets from the packed entrance node. Wall normals use the same
// clockwise-from-north convention as the player, even on parallel walks.
const approaches:Record<string,Approach>={
  n4050038154:{dx:0,dz:0,dy:0,bearing:0},
  n4104851062:{dx:0,dz:0,dy:0,bearing:0},
  n4107592801:{dx:-1,dz:1,dy:0,bearing:-2.8207},
  n4169114696:{dx:0,dz:0,dy:0,bearing:.36},
  n4709018766:{dx:-.25,dz:0,dy:-.05,bearing:-1.55},
  // Kulosaari A looks straight from the west threshold to its paired belts.
  n733672112:{dx:0,dz:0,dy:0,bearing:0},
  // REDI owns both bilingual signs. Walk away from the adjacent A door.
  n1110673069:{dx:0,dz:0,dy:0,bearing:.32},
  n1721173720:{dx:0,dz:0,dy:0,bearing:3.14},
  n12045265830:{dx:0,dz:0,dy:0,bearing:-1.55},
  n12045265841:{dx:0,dz:0,dy:0,bearing:2.18},
  n269301672:{dx:0,dz:0,dy:0,bearing:-2},
  n249348929:{dx:0,dz:0,dy:0,bearing:2.97},
  n249348934:{dx:0,dz:0,dy:0,bearing:1.14},
  n2399857026:{dx:0,dz:0,dy:0,bearing:-1.17},
  // The Ruoholahti B node lies in the grass strip beside Itämerenkuja.
  n4734044267:{dx:-4.45,dz:0,dy:-.079,bearing:-2.89},
  n189412266:{dx:0,dz:0,dy:0,bearing:-.94},
  n189415882:{dx:0,dz:0,dy:0,bearing:3.08},
  n14258325022:{dx:-1,dz:-1,dy:-.02,bearing:1.08},
  n256267084:{dx:1,dz:0,dy:-.06,bearing:.97},
  n189437356:{dx:0,dz:0,dy:0,bearing:-.064},
  n1369465775:{dx:1.6,dz:0,dy:-.016,bearing:1.53},
  // The Vuorikatu landmark owns both its cube and its bilingual lintel.
  n4435014124:{dx:.5,dz:0,dy:.06,bearing:.05},
  n2246154380:{dx:-.4,dz:1,dy:-.01,bearing:-1.54}
}

export function accessPoints(stations:readonly Station[],fitKeilaA=false,fitAaltoA=false,fitKeilaG=false,fitKeilaF=false){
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
    if(!approaches[id])throw Error('Missing metro street approach for '+id)
    const {dx,dy,dz,bearing}=approaches[id]
    const outward=station.id===AALTO?aaltoBearing(id,x+dx,z+dz):id==='n733672112'?Math.atan2(x-landing[0],landing[2]-z):bearing
    return {station:station.id,entrance:id,label,x:x+dx,y:y+dy,z:z+dz,key:'12-0',bearing:outward}
  }))
}
