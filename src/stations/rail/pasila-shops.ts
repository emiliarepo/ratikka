import type {ShopRoom,Trade} from '../parts/passage/shops.js'
import {pasilaBacks,pasilaIslands,pasilaSides,pasilaStreet,sideRoom} from './pasila-plan.js'

// Trades, names and colours are ours. The real shops change, and their names are trademarks.
const sides:readonly [string,Trade,number][]=[
  ['Lehti ja Lakritsi','kiosk',0x2f74b5],['Eväs Ensin','grocer',0x3f7d3a],
  ['Kahvila Raide 12','cafe',0x7d4a2c],['Akku Loppu','phones',0x22252b],
  ['Tuuletukka','beauty',0x8a4a63],['Laituriapteekki','pharmacy',0x2f7d56]
],islands:readonly [string,Trade,number][]=[
  ['Unohtuiko jotain?','kiosk',0xc7362f],['Anteeksi-kukat','flowers',0x3f7a45],['Viiden minuutin pulla','bakery',0xb0702f],
  ['Vaihtoaika','cafe',0x5a4032],['Mehupysäkki','juice',0xd07a1e],['Tuulinen laituri','clothes',0x34506b]
],backs:readonly [string,Trade,number][]=[
  ['Sushi Seisake','sushi',0x2b2d33],['Kanta ja Avain','cobbler',0x7a4a2c],['Pitkä lounas','cafe',0xa8442f],['Raidekirjat','kiosk',0x3c6488]
],street:readonly [string,Trade,number][]=[
  ['Myöhäinen nakki','sushi',0xa8442f],['Odotushuone','cafe',0x3b3f38],['Kolmas raide','cafe',0x2f4f6d],['Tee vai juna','juice',0x5d7a3c],
  ['Purilainen perillä','bakery',0xb5562a],['Kukkia anopille','flowers',0x7a4468],['Kenttä katosi','phones',0x3b3b86]
]
/** Clear of the pillars of the towers. */
const WALL=.4
/** The shops in the hall of Pasila, in metres across the tracks and along them. */
export const pasilaShops:readonly ShopRoom[]=[
  ...pasilaSides.map((shop,i):ShopRoom=>{
    const [u0,u1,v0,v1]=sideRoom(shop),[name,trade,tone]=sides[i],wall=shop.side<0?u0+WALL:u1-WALL,front=shop.side<0?u1:u0
    // The shop at the way to the outer platforms has glass round its corner.
    return v0< -104?{name,trade,tone,front:[[wall,v0],[front,v0],[front,v1]],back:[[wall,v1]]}:
      {name,trade,tone,front:[[front,v0],[front,v1]],back:[[wall,v1],[wall,v0]]}
  }),
  // A closed wall stands beside the glass box of the stairs.
  ...pasilaIslands.map(([u0,u1,v0,v1],i):ShopRoom=>{
    const [name,trade,tone]=islands[i],[a,b]=i%2?[u0,u1]:[u1,u0]
    return {name,trade,tone,front:[[a,v0],[b,v0],[b,v1],[a,v1]],back:[]}
  }),
  ...pasilaBacks.map(([u0,u1,v0,v1],i):ShopRoom=>{
    const [name,trade,tone]=backs[i],r=Math.min(u1,59.2)
    return {name,trade,tone,front:[[u0,v0+.2],[u0,v1],[r,v1],[r,v0+.2]],back:[]}
  }),
  // Their fronts look into the hall.
  ...pasilaStreet.map(([u0,u1,v0],i):ShopRoom=>{
    const [name,trade,tone]=street[i]
    return {name,trade,tone,front:[[u0,v0],[u1,v0]],back:[[u1,v0+4.2],[u0,v0+4.2]],simple:true}
  })
]
