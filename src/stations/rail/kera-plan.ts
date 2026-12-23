import {placing} from './coast-frame.js'
import type {CoastStation,Spot,Walk} from './coast-plan.js'

// A temporary steel footbridge joins both sides of the tracks and the platform. The bridge, the stairs, the
// lifts and the towers follow OpenStreetMap, and their looks a photograph.
/** The floor of the bridge, the platform below it, and the ground north and south. */
const TOP=35.2,DECK=27.7,NORTH=26.35,SOUTH=26.05
/** From the middle of the bridge: to the west along the platform, and to the north along the bridge. */
const {at,spot,block,letters}=placing([-10467.5,-5241.7],[-.9313,.36425])
type Pair=readonly [west:number,north:number]

/** The flights in a tower. */
const WIDTH=1.4,RUN=.3
/** Stairs that wind around a lift. Each leg has one flight between two landings. The lift opens on the first
 * leg and on the last, so those flights keep to the far end. */
function winding(id:string,corners:readonly Pair[],steps:readonly number[],low:number){
  const rise=(TOP-low)/steps.reduce((a,b)=>a+b),walks:Walk[]=[]
  let y=low
  steps.forEach((count,i)=>{
    const a=corners[i],b=corners[i+1],l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=(b[0]-a[0])/l,v=(b[1]-a[1])/l
    const place=(s:number,r=0):Pair=>[a[0]+u*s-v*r,a[1]+v*s+u*r],run=count*RUN,half=WIDTH/2
    const from=i===0?l-half-run:i===steps.length-1?half:(l-run)/2,up=y+count*rise
    walks.push({id,line:[spot(...place(i?-half:0),y),spot(...place(from),y)],width:WIDTH,...i>0&&{rail:'round' as const}},
      {id,line:[spot(...place(from),y),spot(...place(from+run),up)],width:WIDTH,steps:count},
      {id,line:[spot(...place(from+run),up),spot(...place(i<steps.length-1?l+half:l),up)],width:WIDTH,rail:'round'})
    y=up
  })
  return walks
}
const flights=[8,8,8,8,8,8,9] as const
/** From the ground up, around the lifts at the ends of the bridge. */
const north=winding('w1419898051',[[-2.75,50],[-9.7,50],[-9.7,43.9],[-2.75,43.9],[-2.75,50],[-9.7,50],[-9.7,43.9],[-3.3,43.9]],flights,NORTH)
const south=winding('w1419898049',[[2.7,-35.9],[-2.3,-35.9],[-2.3,-30.4],[4.05,-30.4],[4.05,-35.9],[-2.3,-35.9],[-2.3,-30.4],[2.4,-30.4]],flights,SOUTH)
const lifts={north:[-4.65,47],south:[2.2,-33.1],platform:[-3.1,-.2]} as const

const tracks={text:'Raiteet 3–4',sv:'Spår 3–4'} as const
const karapellontie={text:'Karapellontie',sv:'Karaåkersvägen'} as const,kutojantie={text:'Kutojantie',sv:'Vävarsvägen'} as const

export const kera:CoastStation={name:'Kera',sv:'Kera',decks:['w36842337'],tracks:['3–4'],ownRoofs:true,edges:['both'],
  walks:[{id:'w1296442817',line:[spot(-3.15,42.4,TOP),spot(0,0,TOP),spot(2.35,-29.4,TOP)],width:3},
    // Its ends, in the towers.
    {id:'w1296442817',line:[spot(-3.15,42.3,TOP),spot(-3.2,44.6,TOP)],width:3,rail:'round'},
    {id:'w1296442817',line:[spot(2.35,-29.3,TOP),spot(2.35,-31.1,TOP)],width:3,rail:'round'},
    {id:'w1296442818',line:[at(27.3,1.9),spot(1.5,.1,TOP)],width:2.2,steps:54},
    // From the bridge and the ground to the lifts.
    {id:'w1546889093',line:[spot(-1.4,0,TOP),spot(-1.95,0,TOP)],width:3.6},
    // The floor of the tower beside the platform lift.
    ...[-1.55,1.35].map(n=>({id:'w1546889093',line:[spot(-1.9,n,TOP),spot(-4.8,n,TOP)],width:.7})),
    {id:'w1545456508',line:[spot(-4.65,44.5,TOP),spot(-4.65,45.75,TOP)],width:2,rail:true},
    {id:'w1545456509',line:[spot(2.2,-31,TOP),spot(2.2,-31.85,TOP)],width:2,rail:true},
    {id:'w1545456512',line:[spot(-4.65,49.4,NORTH),spot(-4.65,48.25,NORTH)],width:1.6},
    {id:'w1304130329',line:[spot(2.2,-35.3,SOUTH),spot(2.2,-34.35,SOUTH)],width:1.6},
    {id:'w1545456512',line:[spot(-.6,50,NORTH),spot(-2.8,50,NORTH)],width:2},
    {id:'w1304130329',line:[spot(2.8,-39,SOUTH),spot(2.8,-35.3,SOUTH)],width:2},
    ...north,...south],
  // Between the trusses of the bridge and the stairs from the platform.
  rails:[1.55,-1.55].map(n=>[spot(1.5,n-.35,TOP),spot(1.5,n+.35,TOP)] as const),
  shafts:[{id:'n12013032340',at:at(...lifts.platform),upper:TOP,door:at(0,-.2),to:['Silta','Raiteet 3–4']},
    {id:'n13098171511',at:at(...lifts.north),upper:TOP,lower:NORTH,door:at(-4.65,45),to:['Silta','Karapellontie']},
    {id:'n13098171514',at:at(...lifts.south),upper:TOP,lower:SOUTH,door:at(2.2,-31),to:['Silta','Kutojantie']}],
  trusses:[{line:[spot(-3.15,42.4,TOP),spot(-.15,1.9,TOP)],width:3},{line:[spot(.15,-1.9,TOP),spot(2.35,-29.4,TOP)],width:3},
    {line:[at(27.3,1.9),spot(1.9,.15,TOP)],width:2.2}],
  towers:[
    {line:[at(-6.3,51.1),at(-6.3,42.4)],width:8.9,levels:[NORTH,30.7,TOP,40.9],
      doors:[spot(-1.9,50,NORTH),spot(-3.15,42.4,TOP)]},
    {line:[at(.1,-37.7),at(.1,-29.4)],width:9.5,bay:4.5,levels:[SOUTH,30.6,TOP,40.9],
      doors:[spot(2.8,-37.7,SOUTH),spot(2.35,-29.4,TOP)]},
    // The lift in the middle, and the landing above it where the stairs meet the bridge.
    {line:[at(-4.7,-.1),at(-1.8,-.1)],width:3.2,levels:[DECK,31.4,TOP-.2],doors:[spot(-4.7,-.1,DECK)],open:true},
    {line:[at(-4.9,0),at(1.8,0)],width:3.7,levels:[TOP-.1,39.3],doors:[spot(-.1,1.85,TOP),spot(.1,-1.85,TOP),spot(1.8,0,TOP)]}],
  walls:[
    // The floors of the towers.
    block([-6.3,51.1],[-6.3,42.4],NORTH-.5,NORTH-.012,8.9,0xb2aaa0),block([.1,-37.7],[.1,-29.4],SOUTH-.5,SOUTH-.012,9.5,0xb2aaa0),
    // The legs of the bridge north of the tracks and beside the platform lift.
    ...[-1.3,1.3].map(e=>block([-2-e-.15,25],[-2-e+.15,25],25.4,TOP-.5,.3,0x363c42)),block([-3.6,25],[-.4,25],TOP-.95,TOP-.6,.35,0x363c42),
    block([-4.9,0],[1.8,0],TOP-.6,TOP-.36,3.7,0x2b3035)],
  // Where the platform ends above the ground.
  fences:[[[-10433.11,-5245.98],[-10436,-5255.8]],[[-10652.5,-5171.23],[-10647.48,-5162.2]]],
  signs:[
    {at:spot(27.5,1.9,DECK+2.65),towards:at(60,2),width:2.4,...karapellontie,arrow:'up',flat:true},
    {at:spot(-1.75,50,NORTH+2.75),towards:at(20,50),width:2.4,...tracks,arrow:'up',flat:true},
    {at:spot(2.8,-37.85,SOUTH+2.75),towards:at(3,-60),width:2.4,...tracks,arrow:'up',flat:true},
    {at:spot(-.25,2.1,TOP+2.6),towards:at(-3,40),width:2.2,...tracks,arrow:'right',flat:true},
    {at:spot(.25,-2.1,TOP+2.6),towards:at(3,-30),width:2.2,...tracks,arrow:'left',flat:true},
    {at:spot(-3.1,42.1,TOP+2.6),towards:at(0,0),width:2.2,...karapellontie,arrow:'down',flat:true},
    {at:spot(2.3,-29.1,TOP+2.6),towards:at(0,0),width:2.2,...kutojantie,arrow:'down',flat:true},
    ...letters([['A',-26,-1.6,DECK+2.5,DECK-.2],['B',44,2.4,DECK+2.6,DECK-.2],['C',98,3.2,DECK+2.6,DECK-.2],['D',150,1,DECK+2.7,DECK]])],
  houses:['w1422422083','w1419898048','w1419898050','w1555922920','w1555922924']}
