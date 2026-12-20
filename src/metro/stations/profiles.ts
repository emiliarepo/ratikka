import type {AlaHall} from './ala.js'
import type {PesHall} from './finnoo-kaitaa.js'
import type {EspooHall} from './espoo.js'
import type {Island} from './islands.js'

export type VaultStyle='island'|'narrow-barrel'|'twin-bore-rock'|'twin-bore-smooth'
export type CeilingStyle='island'|'narrow-batten'|'kurvi-ribbed'|'harbour-vault'|'grid'|'flat-baffle'
export type PierStyle='island-kiosk'|'narrow-bench'|'harbour-drum'|'kurvi-enamel'|'wall-arch'|'grid-pier'|'blue-pier'
export type ConcourseStyle='slatted-taupe'|'birch-retail'|'kompassi'|'modern-glass'
export type FareZone='A'|'AB'|'B'|'C'

export interface RockRibSpec {
  spacing:number
  depth:number
  color:number
  uplight:number
}

export interface ConcourseSpec {
  zone:FareZone
  style:ConcourseStyle
  halfWidth:number
  ceiling:number
  hasLift:boolean
  floorTint:number
  wallTint:number
  ceilingTint:number
  exitAlcoves:boolean
  hasShops:boolean
  hasCompass:boolean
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
  island?:Island|EspooHall|PesHall|AlaHall
  rockRibs?:RockRibSpec
  signageBand:{color:number;accentStripe?:number}
  concourse:ConcourseSpec
}

const defaultConcourse:ConcourseSpec={
  zone:'A',
  style:'modern-glass',
  halfWidth:4.4,
  ceiling:3.72,
  hasLift:true,
  floorTint:0xdedbd3,
  wallTint:0xd8d5ce,
  ceilingTint:0xe2e0da,
  exitAlcoves:false,
  hasShops:true,
  hasCompass:false,
}

function espoo(id:string,island:EspooHall|PesHall|AlaHall,tile:number,accent:number,zone:FareZone='B'):StationProfile{
  return {id,island,tile,accent,vault:0x212025,lining:0xe6e5e2,seat:0x37383b,ceiling:0x232327,trackPanel:0x17181b,
    vaultStyle:'island',ceilingStyle:'island',pierStyle:'island-kiosk',signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,zone,wallTint:accent}}
}

export const stationProfiles:Readonly<Record<string,StationProfile>>={
  '2000109':espoo('2000109','soukka',0xc7c5c3,0x76504a,'C'),
  '2000110':espoo('2000110','espoonlahti',0xe8e5de,0x2257a0,'C'),
  '2000111':espoo('2000111','kivenlahti',0xe1e1dc,0xdfdeda,'C'),
  '2000107':espoo('2000107','finnoo',0xc6beb0,0x71bacc,'C'),
  '2000108':espoo('2000108','kaitaa',0xc7c5c3,0x743875,'C'),
  '2000104':espoo('2000104','rings',0xb7b6b5,0x413782),
  '2000105':espoo('2000105','meadow',0xe8e5de,0x78ae50),
  '2000106':espoo('2000106','clouds',0xf3f2ee,0xdee0e1),
  '2000101':{
    id:'2000101',vault:0x444d54,tile:0xa2a8a6,lining:0x255591,seat:0x737e85,ceiling:0x292d32,
    accent:0x265687,trackPanel:0x22292c,vaultStyle:'twin-bore-smooth',ceilingStyle:'flat-baffle',
    pierStyle:'blue-pier',signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,zone:'AB',halfWidth:5.45,ceiling:3.26,hasShops:false,
      floorTint:0x858d92,wallTint:0x103f89,ceilingTint:0x879296},
  },
  // Aalto-yliopisto (2017 — wide grey island, folded weathering-steel canopy).
  '2000102':{
    id:'2000102',
    vault:0xb77854,tile:0xd9d8d0,lining:0xd4d3cb,seat:0x434744,ceiling:0x835337,
    accent:0xdc472a,trackPanel:0xcecbc3,
    vaultStyle:'island',ceilingStyle:'island',pierStyle:'island-kiosk',island:'corten',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,zone:'B',halfWidth:4.85,ceiling:4.21,floorTint:0xc4c5c0,wallTint:0xd8d6cf,ceilingTint:0x945334,hasShops:false},
  },
  // Koivusaari (2017 Länsimetro — underwater sea motif, white whale-baleen fins & black cylinder lights)
  '1000119':{
    id:'1000119',
    vault:0xb6d5e4,tile:0xf4f6f7,lining:0xa6bac4,seat:0x384651,ceiling:0x1b1e26,
    accent:0x367787,trackPanel:0x2b3036,
    vaultStyle:'island',ceilingStyle:'island',pierStyle:'island-kiosk',island:'sea',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,style:'modern-glass',halfWidth:4.5,ceiling:3.76,floorTint:0xdce1e4,wallTint:0xd4dce0,ceilingTint:0xe4eaed,hasShops:false},
  },
  // Lauttasaari (2017 Länsimetro — frozen water/ice, 700 hanging pendant lamps & ice-blue upper wall)
  '1000118':{
    id:'1000118',
    vault:0xe4eaff,tile:0xf6f5f2,lining:0xbfc4ce,seat:0x424148,ceiling:0x1d1f28,
    accent:0x678fac,trackPanel:0x2b3036,
    vaultStyle:'island',ceilingStyle:'island',pierStyle:'island-kiosk',island:'ice',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,style:'modern-glass',halfWidth:4.6,ceiling:3.76,floorTint:0xe0e3e7,wallTint:0xd6dce2,ceilingTint:0xe9ecf0,hasShops:true},
  },
  // Ruoholahti (1993 — dark slate-blue blasted rock cavern, circular ceramic-mosaic rotunda, slatted canopy)
  '1000101':{
    id:'1000101',
    vault:0x3b4859,tile:0xeeeae2,lining:0xe4e3dd,seat:0x37678c,ceiling:0xc9c6be,
    accent:0x3172a1,trackPanel:0x46647d,
    vaultStyle:'twin-bore-smooth',ceilingStyle:'harbour-vault',pierStyle:'harbour-drum',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,style:'modern-glass',halfWidth:4.5,ceiling:3.74,floorTint:0xdedad0,wallTint:0xd5d2cb,ceilingTint:0xe5e3dc,hasShops:true},
  },
  // Kamppi (1983 — pale shotcrete rock cavern, twin overhead ducts, light acoustic ceiling & slatted wood/glass cores)
  '1000102':{
    id:'1000102',
    vault:0xc8c2b9,tile:0xebe7df,lining:0xb48a62,seat:0xd9a373,ceiling:0xcfcac2,
    accent:0xa45b36,trackPanel:0x6e685f,
    vaultStyle:'twin-bore-smooth',ceilingStyle:'flat-baffle',pierStyle:'wall-arch',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,style:'birch-retail',halfWidth:4.8,ceiling:3.76,floorTint:0xe1ddd4,wallTint:0xcfc8be,ceilingTint:0xd6c6ae,hasShops:true},
  },
  // Rautatientori (1982 — pale shotcrete cavern, louvered ceiling, rounded beige-tiled cores, Kompassitaso hall)
  '1000103':{
    id:'1000103',
    vault:0xbab3a8,tile:0xeae6dd,lining:0xb3aa99,seat:0xc64b34,ceiling:0xc8c4bc,
    accent:0xc83e26,trackPanel:0x6b655d,
    vaultStyle:'twin-bore-smooth',ceilingStyle:'grid',pierStyle:'grid-pier',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,style:'kompassi',halfWidth:5.1,ceiling:3.78,floorTint:0xe0dcd2,wallTint:0xd4cfc5,ceilingTint:0xe6e3dc,hasShops:true,hasCompass:true},
  },
  // Helsingin yliopisto (1995 — twin-tube divided platform, deep midnight-blue rock vault, white square tiles)
  '1000104':{
    id:'1000104',
    vault:0x1e385c,tile:0xf0efea,lining:0x8a9198,seat:0x426582,ceiling:0xc4c7ca,
    accent:0x2a4a78,trackPanel:0xe4e5e7,
    vaultStyle:'twin-bore-smooth',ceilingStyle:'flat-baffle',pierStyle:'blue-pier',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,style:'modern-glass',halfWidth:4.6,ceiling:3.74,floorTint:0xe3e4e2,wallTint:0xc8cdd2,ceilingTint:0xe4e7ea,hasShops:true},
  },
  // Hakaniemi (1982 — single-vault light-grey corrugated barrel arch, birch-wood & glazed-retail ticket hall)
  '1000105':{
    id:'1000105',
    vault:0x8e8d92,tile:0xdfded8,lining:0x8881a9,seat:0xd09451,ceiling:0xdad5c9,
    accent:0xc93320,trackPanel:0x5e5b64,
    vaultStyle:'narrow-barrel',ceilingStyle:'narrow-batten',pierStyle:'narrow-bench',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,style:'birch-retail',halfWidth:4.7,ceiling:3.68,floorTint:0xe2dfd8,wallTint:0xcac6be,ceilingTint:0xcbb595,hasShops:true},
  },
  // Sörnäinen / Kurvi (1984 — twin-tube divided platform, glossy yellow enamel central wall, dark steel grid, raw shotcrete outer rock)
  '1000106':{
    id:'1000106',
    vault:0x686158,tile:0xc8c8c4,lining:0xf2b705,seat:0xd4ad6a,ceiling:0x272a2f,
    accent:0xe59d14,trackPanel:0x5b554e,
    vaultStyle:'twin-bore-rock',ceilingStyle:'kurvi-ribbed',pierStyle:'kurvi-enamel',
    signageBand:{color:0xc93320},
    concourse:{
      zone:'AB',
      style:'slatted-taupe',
      halfWidth:5.0,
      ceiling:3.68,
      hasLift:true,
      floorTint:0xe0ddd4,
      wallTint:0x77726b,
      ceilingTint:0xd4d1c9,
      exitAlcoves:true,
      hasShops:true,
      hasCompass:false,
    },
  },
  // Kalasatama (2007 — elevated REDI side-platform concourse)
  '1000107':{
    id:'1000107',
    vault:0xc8cfd6,tile:0xdcdcd8,lining:0xb5bcc2,seat:0xd4ad6a,ceiling:0xd8dde2,
    accent:0xc93320,trackPanel:0x58626b,
    vaultStyle:'twin-bore-smooth',ceilingStyle:'flat-baffle',pierStyle:'wall-arch',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,style:'modern-glass',halfWidth:4.5,ceiling:3.72,floorTint:0xdddedb,wallTint:0xc8cfd4,ceilingTint:0xe4e8ec,hasShops:true},
  },
  // Kulosaari (1982 — surface island station underpass & glazed ticket hall)
  '1000108':{
    id:'1000108',
    vault:0xc4cbd0,tile:0xd8d8d4,lining:0xb8bebf,seat:0xd4ad6a,ceiling:0xd6dbdf,
    accent:0xc93320,trackPanel:0x565e66,
    vaultStyle:'twin-bore-smooth',ceilingStyle:'flat-baffle',pierStyle:'wall-arch',
    signageBand:{color:0xc93320},
    concourse:{...defaultConcourse,style:'modern-glass',halfWidth:4.3,ceiling:3.68,floorTint:0xdcdbd6,wallTint:0xcbc8c2,ceilingTint:0xe2e4e6,hasShops:false},
  },
}

export function getStationProfile(stationId:string):StationProfile|undefined{
  return stationProfiles[stationId]
}

export function concourseFor(stationId:string):{accent:number;concourse:ConcourseSpec}{
  const profile=stationProfiles[stationId]
  if(profile)return {accent:profile.accent,concourse:profile.concourse}
  return {accent:0xc93320,concourse:defaultConcourse}
}
