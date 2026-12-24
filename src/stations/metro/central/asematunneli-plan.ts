import type {ShopRoom} from '../../parts/passage/shops.js'

/** The existing floor of Asematunneli in units of .096 m, see `asemaPlanWorld`.
 *
 * City plan ak13011, printed p. 97 (K2S, 30 September 2025, "nykytilanne"). The drawing is
 * placed by what is known in the world: the wells of Q and R on Kaivokatu, the doors and the
 * stairs of the railway hall, and the galleries to A and B. All of them agree within a metre.
 * The compass well lies some 5 m further east here than in the drawing, so the west side
 * of the room is narrower by that much. */
export type XY=readonly [number,number]

const curve=(cx:number,cz:number,r:number,from:number,to:number,n:number):XY[]=>
  Array.from({length:n+1},(_,i)=>{const a=(from+(to-from)*i/n)*Math.PI/180;return [cx+r*Math.cos(a),cz+r*Math.sin(a)]})

const west=463,east=592,north=212,middle=(west+east)/2,round=(east-west)/2,bend=596-round
const endWest=curve(middle,bend,round,180,38,8),endEast=curve(middle,bend,round,38,0,2)
const blockNorth=curve(703,238,21,270,180,4),blockSouth=curve(703,442,21,180,90,4)
const cornerSouth=curve(701,536,22,270,180,4),cornerWest=curve(350,619,20,270,360,4)

/** Rooms behind glass. The names are invented; the plan gives only the numbers of the rooms. */
const island:ShopRoom[]=[
  {name:'Kylmä Kuppi',trade:'cafe',tone:0x23322c,front:[[west,313],[west,216],[467,north],[522,north]],back:[[522,313]]},
  {name:'Toinen Sukka',trade:'clothes',tone:0x9a3b34,front:[[west,351],[west,313]],back:[[522,313],[522,351]]},
  {name:'Hapan Naama',trade:'juice',tone:0xd9a521,front:[[west,401],[west,351]],back:[[522,351],[522,401]]},
  {name:'Myöhäinen Kukka',trade:'flowers',tone:0x35513b,front:[[west,471],[west,401]],back:[[522,401],[522,471]]},
  {name:'Pikkupulla',trade:'bakery',tone:0x2c2623,front:[...endWest.slice().reverse(),[west,471]],back:[[middle,471],[middle,bend]]},
  {name:'Luuri Korvaan',trade:'phones',tone:0x20262c,front:[[east,471],...endEast.slice().reverse()],back:[[middle,bend],[middle,471]]},
  {name:'Apteekki',trade:'pharmacy',tone:0x1f6a4b,front:[[522,north],[588,north],[east,216],[east,266]],back:[[522,266]]},
  {name:'Kiiltävä Nenä',trade:'beauty',tone:0x6d4a63,front:[[east,266],[east,351]],back:[[536,351],[536,266]]},
  {name:'Avain ja Kanta',trade:'cobbler',tone:0x5a3a22,front:[[east,351],[east,401]],back:[[536,401],[536,351]]},
  {name:'Kortti ja Paketti',trade:'kiosk',tone:0x7b2f45,front:[[east,401],[east,471]],back:[[536,471],[536,401]]},
]
const sides:ShopRoom[]=[
  {name:'Raidekioski',trade:'kiosk',tone:0x1d4f86,front:[[288,216],[288,166]],back:[[262,166],[262,216]]},
  {name:'Huomisen Lehti',trade:'grocer',tone:0x2b2b2e,front:[[288,283],[288,216]],back:[[262,216],[262,283]]},
  {name:'Vaihtorahat',trade:'kiosk',tone:0x7a5b1d,front:[[761,176],[761,217]],back:[[790,217],[790,176]]},
  {name:'Lähikori',trade:'grocer',tone:0x7f2d25,front:[[761,217],...blockNorth,[682,320]],back:[[732,320],[761,262]]},
  {name:'Neule & Nauha',trade:'clothes',tone:0x2a2d3a,front:[[682,320],[682,405]],back:[[732,405],[732,320]]},
  {name:'Nori ja Riisi',trade:'sushi',tone:0x1d1d1f,front:[[682,405],...blockSouth,[790,463]],back:[[790,428],[732,428],[732,405]]},
  {name:'Kampaamo Otsatukka',trade:'beauty',tone:0x3f5560,front:[[800,514],...cornerSouth,[679,592]],back:[[732,592],[732,550],[800,550]]},
  {name:'Sateenvarjo & Poika',trade:'clothes',tone:0x27465c,front:[[679,592],[679,641]],back:[[732,641],[732,592]]},
  {name:'Kahvi Jäähtyy',trade:'cafe',tone:0x4c2f22,front:[[297,599],...cornerWest,[370,641]],back:[[297,636]]},
]
const beyond:ShopRoom[]=[
  {name:'Pullopalautus',trade:'grocer',tone:0x31543a,front:[[440,729],[590,729]],back:[[590,768],[440,768]]},
  {name:'Vanhat Laturit',trade:'phones',tone:0x33302c,front:[[590,729],[740,729]],back:[[740,768],[590,768]]},
  {name:'Hukka & Löytö',trade:'clothes',tone:0x5a2f3f,front:[[740,729],[900,729]],back:[[900,768],[740,768]]},
  {name:'Viides Raide',trade:'beauty',tone:0x263a55,front:[[370,676],[370,700]],back:[[330,700],[330,676]]},
  {name:'Pikavippa',trade:'cobbler',tone:0x40342b,front:[[679,700],[679,676]],back:[[730,676],[730,700]]},
]
export const islandOutline:readonly XY[]=[
  [467,north],[588,north],[east,216],...endEast.slice().reverse(),...endWest.slice().reverse().slice(1),[west,216]]
/** `city` opens Q, R and the way through Citycenter to P. */
export const shopRoomsOf=(city:boolean)=>[...island,...sides,...city?beyond:[]]

export const compassMouth={north:[293,413.1],south:[293,488.1]} satisfies Record<string,XY>
export const galleryA={south:[288,322],north:[288,283]} satisfies Record<string,XY>
export const galleryB={north:[297,560],south:[297,599]} satisfies Record<string,XY>
export const mouthP={north:[938,690],south:[938,729]} satisfies Record<string,XY>
/** Citycenter's doors in the south wall. */
export const citycenterDoors:readonly [XY,XY]=[[584,700],[466,700]]

/** The walls and shop fronts from the north-east corner round to the north-west one. */
export function sidesOutline(city:boolean,openA:boolean,openCompass:boolean):XY[]{
  return [
    [761,157],[761,176],[761,217],...blockNorth,[682,320],[682,405],...blockSouth,[790,463],[834,463],[834,514],[800,514],...cornerSouth,[679,592],
    [679,641],...city?([[800,641],[800,676],[679,676],[679,700],citycenterDoors[0],[584,704],[820,704],[820,690],
      mouthP.north,mouthP.south,[900,729],[740,729],[590,729],[440,729],[440,704],[466,704],citycenterDoors[1]] as const):[[679,700]] as const,
    [370,700],...city?([[370,676],[246,676],[246,641]] as const):[],[370,641],...cornerWest.slice().reverse(),galleryB.south,galleryB.north,[297,519],[293,519],
    ...openCompass?[compassMouth.south,compassMouth.north]:[],[293,376],[288,376],...openA?[galleryA.south]:[],galleryA.north,
    [288,216],[288,166],[288,164],
  ]
}

/** Columns with a wide disc under the ceiling, and the plain ones in the north. */
export const discColumns:readonly XY[]=[[350,349],[441,349],[612,349],[350,439],[441,439],[612,439],[350,533],[441,533],[612,533],[441,624],[527,624],[612,624]]
export const plainColumns:readonly XY[]=[[351,239],[351,258],[442,239],[442,258],[613,239],[613,258]]
/** Rows of lamps, from north to south. */
export const lampRows:readonly number[]=[305,381,410,480,511,543,574,652]
/** The passage keeps its older pale tiles before the compass. */
export const paleTiles={x:405,north:330,south:600} as const

export const asemaK1Walks={
  west:[[418,190],[415,303],[412,397],[415,520],[455,590],[485,640]],
  east:[[478,184],[600,184],[640,300],[640,375],[640,500],[640,590],[570,640],[485,640]],
} as const satisfies Record<'west'|'east',readonly XY[]>
