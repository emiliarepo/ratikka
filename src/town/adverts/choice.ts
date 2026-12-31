import {random} from '../../core/random.js'

/** Posters by companies that exist only in this game. Each name is a picture in web/adverts. */
export const posters=['kuvatesti','evasteet','ehdot','paivitys','kotiovi','kaatunut','sateenvarjo','loyly',
  'kokeilu','tallennustila','salasana','arvio','yhteys','portaat','myotailija','aanetta','ranta','lapanen','kvanttibussi',
  'hissimusiikki','penkkivirasto','lokkineuvosto','digipaasto','vuoronumero','varattu','jossittelu','nelio','huomissali',
  'mykkakoulu','kadonnut','eikauppa','marraskuu','valiaika','vitriinimuseo','haalea','piip','ruuvi','palaveri',
  'ennakkoheratys','eilissaa','laukunpaikka','linkousvuoro','valikeli','vierasliina','eteissepeli','lampoarvio',
  'neljannesmetri','pussipussi','heippalappumo','viimeinenlista','ulkokierre','soittoharjoitus','putkikalenteri'] as const
export type Poster=(typeof posters)[number]
/** Dark or strongly coloured posters. Lamps that shine on a case outdoors wash the print off white paper at night. */
export const strong:readonly Poster[]=['paivitys','kotiovi','huomissali','lokkineuvosto','portaat','ranta','valiaika','ennakkoheratys','lampoarvio','neljannesmetri']
/** What one station shows at a time, and the cells of its sheet. */
export const SHOWN=6
/** The people with the ladder come every second week. */
const CAMPAIGN=14*86400e3

type Place=readonly [number,number,number]

/** The posters of a station in this campaign. The next station starts where this one stops,
 * so no poster hangs everywhere. A place without a number, such as a tunnel, takes its turn by the letters of its name. */
export function hanging(station:string,now:number,all:readonly Poster[]=posters):Poster[]{
  const rand=random(Math.floor(now/CAMPAIGN)*7919+17),order=[...all]
  for(let i=order.length-1;i>0;i--){
    const j=Math.floor(rand()*(i+1))
    ;[order[i],order[j]]=[order[j],order[i]]
  }
  const first=(Number(station)||[...station].reduce((sum,letter)=>sum+letter.charCodeAt(0),0))*SHOWN
  return Array.from({length:Math.min(SHOWN,order.length-1)},(_,i)=>order[(first+i)%order.length])
}

/** Which of `count` posters hangs in each place: the one whose nearest copy is farthest away. */
export function arrange(places:readonly Place[],count:number):number[]{
  const chosen:number[]=[]
  for(const p of places){
    const near=new Array<number>(count).fill(Infinity)
    places.slice(0,chosen.length).forEach((q,i)=>{
      near[chosen[i]]=Math.min(near[chosen[i]],Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]))
    })
    chosen.push(near.indexOf(Math.max(...near)))
  }
  return chosen
}
