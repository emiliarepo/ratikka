import type {ShopRoom} from '../../parts/passage/shops.js'

/** The existing floor of Asematunneli in units of .096 m, see `asemaPlanWorld`.
 *
 * City plan ak13011, printed p. 97 (K2S, 30 September 2025, "nykytilanne"). The drawing is
 * placed by what is known in the world: the wells of Q and R on Kaivokatu, the doors and the
 * stairs of the railway hall, and the galleries to A and B. All of them agree within a metre.
 * The compass well lies some 5 m further east here than in the drawing, so the galleries
 * to A and B begin where the drawing has one more row of columns.
 *
 * The north side lies higher: a broad flight of steps and two ramps lead up to it. The drawing
 * shows them with seven risers. No source gives the height, so .15 m for each is an estimate. */
export type XY=readonly [number,number]

const reach=Math.hypot(11.75,.53)
/** Where the plan lies on the map: a place on the map and in the plan, metres for one unit, the way east and the lower floor. */
export const planFrame={at:[-259.71,-61.89],from:[363,457],scale:.096,east:[11.75/reach,-.53/reach],level:-.8} as const

const curve=(cx:number,cz:number,r:number,from:number,to:number,n:number):XY[]=>
  Array.from({length:n+1},(_,i)=>{const a=(from+(to-from)*i/n)*Math.PI/180;return [cx+r*Math.cos(a),cz+r*Math.sin(a)]})

const west=463,east=587,north=212,middle=(west+east)/2,round=(east-west)/2,bend=596-round
const endWest=curve(middle,bend,round,180,38,8),endEast=curve(middle,bend,round,38,0,2)
const blockNorth=curve(703,238,21,270,180,4),blockSouth=curve(703,442,21,180,90,4)
const cornerSouth=curve(701,536,22,270,180,4),cornerWest=curve(350,622,20,270,360,4)

/** Metres from the floor of the room to that of its north side, on which J, K and L arrive. */
export const UPPER=1.05
const RISERS=7
/** Where the room opens to the galleries round the compass well, and the rows of the steps and ramps. */
export const edgeWest=229.3
export const steps={north:217,south:217+2.98*(RISERS-1),tread:2.98,risers:RISERS,rise:UPPER/RISERS,
  flights:[[edgeWest,437],[611,703]]} as const satisfies Record<string,number|readonly XY[]>
/** The ramps beside the shops. Four metres long as drawn, so too steep for a wheelchair. */
export const ramps={south:258.4,lanes:[[446.5,west],[east,601.5]]} as const satisfies Record<string,number|readonly XY[]>
/** The brass walls between the steps and the ramps. */
export const piers={north:210,south:243,sides:[[437,446.5],[601.5,611]]} as const satisfies Record<string,number|readonly XY[]>

/** Whether the steps or the ramps are here. */
export const onAscent=(x:number,z:number)=>z>=steps.north&&(
  z<=ramps.south&&ramps.lanes.some(([a,b])=>x>=a&&x<=b)||
  z<=steps.south&&(x>=steps.flights[0][0]&&x<=steps.flights[0][1]||
    x>=steps.flights[1][0]&&x<=703-Math.sqrt(Math.max(0,21**2-(238-z)**2))))
/** Metres of the floor above the lower part of the room. */
export function asemaLevel(x:number,z:number){
  if(z<steps.north)return UPPER
  if(!onAscent(x,z))return 0
  if(ramps.lanes.some(([a,b])=>x>=a&&x<=b))return UPPER*(ramps.south-z)/(ramps.south-steps.north)
  return Math.max(0,UPPER-steps.rise*(1+Math.floor((z-steps.north)/steps.tread)))
}

/** A room behind glass, on the lower floor or the `upper` one. */
export interface AsemaShop extends ShopRoom {upper?:true}
/** Rooms behind glass. The names are invented; the plan gives only the numbers of the rooms. */
const island:AsemaShop[]=[
  {name:'Kylmä Kuppi',trade:'cafe',tone:0x23322c,upper:true,front:[[467,north],[522,north]],back:[[522,255],[467,255]]},
  {name:'Viimeinen Sivu',trade:'kiosk',tone:0x34506b,front:[[west,313],[west,ramps.south]],back:[[522,ramps.south],[522,313]]},
  {name:'Toinen Sukka',trade:'clothes',tone:0x9a3b34,front:[[west,351],[west,313]],back:[[522,313],[522,351]]},
  {name:'Hapan Naama',trade:'juice',tone:0xd9a521,front:[[west,401],[west,351]],back:[[522,351],[522,401]]},
  {name:'Myöhäinen Kukka',trade:'flowers',tone:0x35513b,front:[[west,471],[west,401]],back:[[522,401],[522,471]]},
  {name:'Pikkupulla',trade:'bakery',tone:0x2c2623,front:[...endWest.slice().reverse(),[west,471]],back:[[middle,471],[middle,bend]]},
  {name:'Luuri Korvaan',trade:'phones',tone:0x20262c,front:[[east,471],...endEast.slice().reverse()],back:[[middle,bend],[middle,471]]},
  {name:'Apteekki',trade:'pharmacy',tone:0x1f6a4b,upper:true,front:[[522,north],[583,north]],back:[[583,255],[522,255]]},
  {name:'Kiiltävä Nenä',trade:'beauty',tone:0x6d4a63,front:[[east,ramps.south],[east,351]],back:[[536,351],[536,ramps.south]]},
  {name:'Avain ja Kanta',trade:'cobbler',tone:0x5a3a22,front:[[east,351],[east,401]],back:[[536,401],[536,351]]},
  {name:'Kortti ja Paketti',trade:'kiosk',tone:0x7b2f45,front:[[east,401],[east,471]],back:[[536,471],[536,401]]},
]
const sides:AsemaShop[]=[
  {name:'Raidekioski',trade:'kiosk',tone:0x1d4f86,upper:true,front:[[edgeWest,steps.north],[edgeWest,167]],back:[[203,167],[203,steps.north]]},
  {name:'Huomisen Lehti',trade:'grocer',tone:0x2b2b2e,front:[[edgeWest,273],[edgeWest,steps.south]],back:[[203,steps.south],[203,273]]},
  {name:'Vaihtorahat',trade:'kiosk',tone:0x7a5b1d,upper:true,front:[[761,176],[761,217]],back:[[790,217],[790,176]]},
  {name:'Lähikori',trade:'grocer',tone:0x7f2d25,upper:true,front:[[761,217],[703,217]],back:[[703,248],[761,248]]},
  {name:'Akku Loppu',trade:'phones',tone:0x2f3f36,front:[[682,262],[682,320]],back:[[732,320],[732,262]]},
  {name:'Neule & Nauha',trade:'clothes',tone:0x2a2d3a,front:[[682,320],[682,405]],back:[[732,405],[732,320]]},
  {name:'Nori ja Riisi',trade:'sushi',tone:0x1d1d1f,front:[[682,405],...blockSouth,[790,463]],back:[[790,428],[732,428],[732,405]]},
  {name:'Kampaamo Otsatukka',trade:'beauty',tone:0x3f5560,front:[[800,514],...cornerSouth,[679,592]],back:[[732,592],[732,550],[800,550]]},
  {name:'Sateenvarjo & Poika',trade:'clothes',tone:0x27465c,front:[[679,592],[679,641]],back:[[732,641],[732,592]]},
  {name:'Kahvi Jäähtyy',trade:'cafe',tone:0x4c2f22,front:[[297,602],...cornerWest,[370,641]],back:[[297,636]]},
  {name:'Kadonnut Hansikas',trade:'clothes',tone:0x584a6b,front:[[edgeWest,602],[297,602]],back:[[297,636],[edgeWest,636]]},
]
const beyond:AsemaShop[]=[
  {name:'Pullopalautus',trade:'grocer',tone:0x31543a,front:[[440,729],[590,729]],back:[[590,768],[440,768]]},
  {name:'Vanhat Laturit',trade:'phones',tone:0x33302c,front:[[590,729],[740,729]],back:[[740,768],[590,768]]},
  {name:'Hukka & Löytö',trade:'clothes',tone:0x5a2f3f,front:[[740,729],[900,729]],back:[[900,768],[740,768]]},
  {name:'Viides Raide',trade:'beauty',tone:0x263a55,front:[[370,676],[370,700]],back:[[330,700],[330,676]]},
  {name:'Pikavippa',trade:'cobbler',tone:0x40342b,front:[[679,700],[679,676]],back:[[730,676],[730,700]]},
]
export const islandOutline:readonly XY[]=[
  [467,north],[583,north],[east,216],...endEast.slice().reverse(),...endWest.slice().reverse().slice(1),[west,216]]
/** `city` opens Q, R and the way through Citycenter to P. */
export const shopRoomsOf=(city:boolean)=>[...island,...sides,...city?beyond:[]]

export const compassMouth={north:[edgeWest,400.7],south:[edgeWest,500.7]} satisfies Record<string,XY>
export const galleryA={south:[edgeWest,311],north:[edgeWest,273]} satisfies Record<string,XY>
export const galleryB={north:[edgeWest,566],south:[edgeWest,602]} satisfies Record<string,XY>
export const mouthP={north:[938,690],south:[938,729]} satisfies Record<string,XY>
/** Citycenter's doors in the south wall. */
export const citycenterDoors:readonly [XY,XY]=[[584,700],[466,700]]

/** The walls and shop fronts of the lower floor, from the eastern steps round to the western ones. */
const lowerSides=(city:boolean):XY[]=>[
  [682,238],[682,262],[682,320],[682,405],...blockSouth,[790,463],[834,463],[834,514],[800,514],...cornerSouth,[679,592],
  [679,641],...city?([[800,641],[800,676],[679,676],[679,700],citycenterDoors[0],[584,704],[820,704],[820,690],
    mouthP.north,mouthP.south,[900,729],[740,729],[590,729],[440,729],[440,704],[466,704],citycenterDoors[1]] as const):[[679,700]] as const,
  [370,700],...city?([[370,676],[246,676],[246,641]] as const):[],[370,641],...cornerWest.slice().reverse(),[297,602],
  galleryB.south,galleryB.north,compassMouth.south,compassMouth.north,galleryA.south,galleryA.north,
]
const upperSides:readonly XY[]=[[761,157],[761,176],[761,217],[703,217]]
const islandSouth=[...endWest,...endEast.slice(1)]
/** The corner of the eastern shops, beside the steps. */
export const stepCorner:readonly XY[]=blockNorth.slice(1)

/** The room from the corner in the north-east round to the one in the north-west. */
export const sidesOutline=(city:boolean):XY[]=>[...upperSides,...stepCorner.slice(0,-1),...lowerSides(city),[edgeWest,steps.north]]
const [[pierA,pierB],[pierC,pierD]]=piers.sides
/** The floor below the steps, round the shops in the middle. */
export const lowerFloor=(city:boolean):XY[]=>[
  [edgeWest,steps.south],[pierA,steps.south],[pierA,piers.south],[pierB,piers.south],[pierB,ramps.south],[west,ramps.south],[west,313],...islandSouth,
  [east,ramps.south],[pierC,ramps.south],[pierC,piers.south],[pierD,piers.south],[pierD,steps.south],[682.6,steps.south],...lowerSides(city),
]
/** The same with the steps and ramps, for the ceiling over them. */
export const lowerCeiling=(city:boolean):XY[]=>[
  [edgeWest,steps.north],[west,steps.north],...islandSouth,[east,steps.north],[703,steps.north],...stepCorner.slice(0,-1),...lowerSides(city),
]
/** The south edge of the higher floor. Its north edge follows the stairs that are open. */
export const upperFloor=(north:readonly XY[]):XY[]=>[
  ...north,...upperSides,[pierD,steps.north],[pierD,piers.north],[pierC,piers.north],[pierC,steps.north],[east,steps.north],[east,216],[583,212],
  [522,212],[467,212],[west,216],[west,steps.north],[pierB,steps.north],[pierB,piers.north],[pierA,piers.north],[pierA,steps.north],[edgeWest,steps.north],[edgeWest,167],
]

/** Columns with a wide disc under the ceiling, and the plain ones in the north. */
export const discColumns:readonly XY[]=[[266,349],[266,439],[266,533],[350,349],[441,349],[612,349],[350,439],[441,439],[612,439],[350,533],[441,533],[612,533],[441,624],[527,624],[612,624]]
export const plainColumns:readonly XY[]=[[266,239],[266,258],[351,239],[351,258],[442,258],[613,258]]
/** Rows of lamps, from north to south. */
export const lampRows:readonly number[]=[245,305,381,410,480,511,543,574,652]
/** The passage keeps its older pale tiles before the compass. */
export const paleTiles={x:405,north:330,south:600} as const

export const asemaK1Walks={
  west:[[418,190],[415,303],[412,397],[415,520],[455,590],[485,640]],
  east:[[478,184],[600,184],[642,192],[642,300],[640,375],[640,500],[640,590],[570,640],[485,640]],
} as const satisfies Record<'west'|'east',readonly XY[]>
