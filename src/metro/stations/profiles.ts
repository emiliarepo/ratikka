import type {Island} from './islands.js'

export type VaultStyle='island'|'narrow-barrel'|'twin-bore-rock'|'twin-bore-smooth'
export type CeilingStyle='island'|'narrow-batten'|'kurvi-ribbed'|'harbour-vault'|'grid'|'flat-baffle'
export type PierStyle='island-kiosk'|'narrow-bench'|'harbour-drum'|'kurvi-enamel'|'wall-arch'|'grid-pier'|'blue-pier'
export type FareZone='A'|'AB'

export interface RockRibSpec {
  spacing:number
  depth:number
  color:number
  uplight:number
}

export interface ConcourseSpec {
  zone:FareZone
  halfWidth:number
  ceiling:number
  hasLift:boolean
  floorTint:number
  wallTint:number
  ceilingTint:number
  exitAlcoves:boolean
}

export interface StationProfile {
  id:string
  vault:number
  tile:number
  lining:number
  seat:number
  ceiling:number
  accent:number
  trackPanel:number
  vaultStyle:VaultStyle
  ceilingStyle:CeilingStyle
  pierStyle:PierStyle
  island?:Island
  rockRibs?:RockRibSpec
  signageBand:{color:number;accentStripe?:number}
  concourse:ConcourseSpec
}

const defaultConcourse:ConcourseSpec={
  zone:'A',
  halfWidth:4.3,
  ceiling:3.82,
  hasLift:true,
  floorTint:0xcac6bc,
  wallTint:0xebe5d9,
  ceilingTint:0x4b535b,
  exitAlcoves:false,
}

export const stationProfiles:Readonly<Record<string,StationProfile>>={
  // Koivusaari
  '1000119':{
    id:'1000119',
    vault:0xb6d5e4,tile:0xf4f6f7,lining:0xa6bac4,seat:0x384651,ceiling:0x222530,
    accent:0x367787,trackPanel:0x353b41,
    vaultStyle:'island',ceilingStyle:'island',pierStyle:'island-kiosk',island:'sea',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,halfWidth:4.5,ceiling:3.86,floorTint:0xd8dfe2,wallTint:0xe8eff2,ceilingTint:0x2d3a44},
  },
  // Lauttasaari
  '1000118':{
    id:'1000118',
    vault:0xe4eaff,tile:0xf6f5f2,lining:0xbfc4ce,seat:0x424148,ceiling:0x272832,
    accent:0x678fac,trackPanel:0x353b41,
    vaultStyle:'island',ceilingStyle:'island',pierStyle:'island-kiosk',island:'ice',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,halfWidth:4.6,ceiling:3.86,floorTint:0xdfe2e6,wallTint:0xf0f2f6,ceilingTint:0x333845},
  },
  // Ruoholahti
  '1000101':{
    id:'1000101',
    vault:0xbdb9af,tile:0xf2e5d3,lining:0xe6e5df,seat:0x37678c,ceiling:0xbeb9ad,
    accent:0x3172a1,trackPanel:0x46647d,
    vaultStyle:'twin-bore-smooth',ceilingStyle:'harbour-vault',pierStyle:'harbour-drum',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,halfWidth:4.5,ceiling:3.84,floorTint:0xd8d1c4,wallTint:0xeee9df,ceilingTint:0x59626c},
  },
  // Kamppi
  '1000102':{
    id:'1000102',
    vault:0xe6d9cd,tile:0xe9e1d6,lining:0xae8057,seat:0xd9a373,ceiling:0xbcb7ae,
    accent:0xa45b36,trackPanel:0x72685b,
    vaultStyle:'twin-bore-smooth',ceilingStyle:'flat-baffle',pierStyle:'wall-arch',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,halfWidth:4.8,ceiling:3.86,floorTint:0xd4cbbd,wallTint:0xefe7dc,ceilingTint:0x4f4a46},
  },
  // Rautatientori
  '1000103':{
    id:'1000103',
    vault:0xc2b7ad,tile:0xddd8cd,lining:0xaaa090,seat:0xc64b34,ceiling:0x908a82,
    accent:0xb24733,trackPanel:0x72685b,
    vaultStyle:'twin-bore-smooth',ceilingStyle:'grid',pierStyle:'grid-pier',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,halfWidth:5.0,ceiling:3.88,floorTint:0xd0cac0,wallTint:0xebe5da,ceilingTint:0x4a4743},
  },
  // Helsingin yliopisto
  '1000104':{
    id:'1000104',
    vault:0x435f83,tile:0xe2e1dc,lining:0x556774,seat:0x426582,ceiling:0xb5b6b5,
    accent:0x345484,trackPanel:0x394252,
    vaultStyle:'twin-bore-smooth',ceilingStyle:'flat-baffle',pierStyle:'blue-pier',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,halfWidth:4.6,ceiling:3.84,floorTint:0xd2d4d5,wallTint:0xe8ecf0,ceilingTint:0x38495c},
  },
  // Hakaniemi
  '1000105':{
    id:'1000105',
    vault:0x96939a,tile:0xd9d8d2,lining:0x8881a9,seat:0xd09451,ceiling:0xd5cdbf,
    accent:0x8173a3,trackPanel:0x605775,
    vaultStyle:'narrow-barrel',ceilingStyle:'narrow-batten',pierStyle:'narrow-bench',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,halfWidth:4.5,ceiling:3.84,floorTint:0xd0cec8,wallTint:0xeae7ee,ceilingTint:0x494554},
  },
  // Sörnäinen (Kurvi) — 1984 deep-rock twin-bore cavern, warm yellow-amber enamel & black steel grid
  '1000106':{
    id:'1000106',
    vault:0x4b4743,tile:0xe9e6db,lining:0xf6b41a,seat:0xb46138,ceiling:0x2c2f34,
    accent:0xe79c18,trackPanel:0x5d564e,
    vaultStyle:'twin-bore-rock',ceilingStyle:'kurvi-ribbed',pierStyle:'kurvi-enamel',
    rockRibs:{spacing:4,depth:.22,color:0x393632,uplight:0xffe2a8},
    signageBand:{color:0xc93320,accentStripe:0xf6b41a},
    concourse:{
      zone:'AB',
      halfWidth:5.4,
      ceiling:3.88,
      hasLift:true,
      floorTint:0xd8d3c5,
      wallTint:0xf2ead9,
      ceilingTint:0x2d3238,
      exitAlcoves:true,
    },
  },
}

export function getStationProfile(stationId:string):StationProfile|undefined{
  return stationProfiles[stationId]
}

export function concourseFor(stationId:string):{accent:number;concourse:ConcourseSpec}{
  const profile=stationProfiles[stationId]
  if(profile)return {accent:profile.accent,concourse:profile.concourse}
  return {accent:0x277f78,concourse:defaultConcourse}
}
