import {Vector3,type PerspectiveCamera} from 'three'
import {castId} from '../life/encounters/company.js'
import type {Routes} from '../core/route.js'
import type {MetroJourney} from '../travel/metro/journey.js'
import {scenes} from '../life/sketches/scenes.js'
import {labels,portrait} from './rolling.js'
import {commuter,metro} from './notebook-art.js'
import {head} from './head.js'

const sections=['Vehicles','Street scenes','Stations'] as const
export type Section=typeof sections[number]
type Entry={id:string;hint:string;title:string;line:string;draw:()=>string}

function drawing(parts:string){
  return `<svg viewBox="0 0 96 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M5 42H91" stroke="var(--off)"/>${parts}</svg>`
}
function scene(id:string,hint:string,title:string,line:string,path:string,accent:string):Entry{
  return {id,hint,title,line,draw:()=>drawing(`<path d="${accent}" fill="#f3c371" stroke="none"/><path d="${path}"/>`)}
}
function station(title:string,hint:string,line:string,outline:string,glazing:string,detail:string):Entry{
  return {id:title,hint,title,line,draw:()=>drawing(`<path fill="#d2e1da" d="${outline}"/>
    <path fill="#346266" stroke="none" d="${glazing}"/><path fill="#edb65f" d="${detail}"/>`)}
}
const pages:Record<Section,Entry[]>={
  Vehicles:[
    {id:'x54',hint:'Across the islands',title:labels.x54,line:'A cab at each end. Neither driver has to reverse.',draw:()=>portrait('x54')},
    {id:'x34',hint:'In the city centre',title:labels.x34,line:'Three sections. One opinion about parked cars.',draw:()=>portrait('x34')},
    {id:'valmet',hint:'On the older tracks',title:labels.valmet,line:'The low floor arrived considerably later than the tram.',draw:()=>portrait('valmet')},
    {id:'sm5',hint:'On the ring',title:'Sm5',line:'Goes to the airport. Comes back without flying.',draw:()=>commuter('sm5')},
    {id:'sm4',hint:'North of Pasila',title:'Sm4',line:'Two cars have agreed to travel together.',draw:()=>commuter('sm4')},
    {id:'sm2',hint:'The morning rush',title:'Sm2',line:'Please mind the step. And the next one.',draw:()=>commuter('sm2')},
    {id:'sm7',hint:'On the main line',title:'Sm7',line:'Still has that new timetable smell.',draw:()=>commuter('sm7')},
    {id:'M100',hint:'East of the centre',title:'M100',line:'The original orange. Still in season.',draw:()=>metro('M100')},
    {id:'M200',hint:'On the longer Metro line',title:'M200',line:'The middle child also wears orange.',draw:()=>metro('M200')},
    {id:'M300',hint:'Beneath the centre',title:'M300',line:'You can walk to the other end. It gets there at the same time.',draw:()=>metro('M300')},
  ],
  'Street scenes':[
    scene('H0342','City centre · daytime','Local advice','Three directions. One suitcase.','M27 17h36v21H27zM39 17V8h12v9M34 38v3m22-3v3M35 21v13m20-13v13','M27 17h36v21H27z'),
    scene('H0872','By the zoo · daytime','A small delegation','The bell is expected to reply.','M37 39l-9-17q0-5 5-2l5 4-3-15q2-4 5 0l4 12V5q3-4 5 1l1 14 4-12q5-3 5 2l-3 14 6-7q5-1 4 4L55 39Z','M36 39L32 27L58 29L55 39Z'),
    scene('H0889','Laajasalo · afternoon','Scale model','No room for a pushchair on this one.','M13 33L17 21Q19 17 26 17H71Q78 17 82 33ZM39 17l-8-7 11-5h10M19 21h57v6H17ZM31 21v12m12-12v6m11-6v6m12-6v12M26 37h10m22 0h10','M14 33L20 17H76L82 33Z'),
    scene('vali','Tikkurila · daytime','Personal space','Five strangers. Four perfectly equal gaps.','M10 14a4 4 0 1 1 .1 0m-5 14V19q5-4 10 0v9m-8 0v12m6-12v12M29 14a4 4 0 1 1 .1 0m-5 14V19q5-4 10 0v9m-8 0v12m6-12v12M48 14a4 4 0 1 1 .1 0m-5 14V19q5-4 10 0v9m-8 0v12m6-12v12M67 14a4 4 0 1 1 .1 0m-5 14V19q5-4 10 0v9m-8 0v12m6-12v12M86 14a4 4 0 1 1 .1 0m-5 14V19q5-4 10 0v9m-8 0v12m6-12v12','M5 19h10v10h-10zM24 19h10v10h-10zM43 19h10v10h-10zM62 19h10v10h-10zM81 19h10v10h-10z'),
    scene('lumiukko','Myyrmäki · winter','Office hours','He has until April to finish the paperwork.','M41 19a7 7 0 1 1 1 0m-1 0a11 11 0 1 1-1 0M44 11h.3M47 13l8 2-8 1M41 25h.3M41 31h.3M34 7h15M37 7V2h9v5M30 28l-9-6m31 6 13-6m-6 7h17v11H59zM64 29v-4h7v4','M59 29h17v11H59z'),
    scene('ampari','Kivistö · daytime','Free buckets','The queue is free too.','M32 17h32l-4 23H36zM32 17a16 13 0 0 1 32 0M29 17h38M35 23h26','M32 17h32l-4 23H36Z'),
    scene('avanto','Rastila · daytime','A quick dip','The bathrobe is for the walk back.','M40 11a6 6 0 1 1 1 0M14 28l16-10 15 3 19-7M9 31q9-6 18 0t18 0t18 0t18 0M14 38q9-6 18 0t18 0t18 0','M14 30q9-6 18 0t18 0t18 0t18 0v7H14Z'),
    scene('kokko','Rastila · summer night','Safety distance','The safest flame is the one still in the box.','M24 39l43-8m-38 0 43 8M35 28q-8-6 7-16l3 7 9-15q16 18 4 24','M35 28q-8-6 7-16l3 7 9-15q16 18 4 24Z'),
    scene('lakitus','Kontula · spring','Graduation day','The monument has finally passed.','M30 40v-8h36v8M40 32V21m16 0v11M29 16Q20 5 48 5t19 11v5H29ZM29 16h38m-21 2h4','M29 16h38v5H29Z'),
    scene('marja','Mellunmäki · autumn','An empty basket','A very good year for leaving mushrooms in the woods.','M27 21h42l-6 18H33ZM34 21a14 15 0 0 1 28 0M31 28h34m-32 6h30M40 21v17m8-17v17m8-17v17','M27 21h42l-6 18H33Z'),
    scene('tuomarit','Aviapolis · daytime','Landing marks','The pigeon has lodged an appeal.','M20 31q22 1 26-11q2-9 10-5l7 4-7 1q-3 23-36 11ZM40 34v7m7-8v8M29 29l-8-12 21 9M68 8h15v14H68zM75 22v13M73 12h5l-4 6','M68 8h15v14H68Z'),
    scene('leikkuri','Leinelä · summer','Off the lead','It knows the way home. The owner hopes.','M23 34l7-10h30l8 10zm26-10V5l16 5-16 5M30 38h8m15 0h8M9 39l-2-7m2 7 4-6m67 6-4-7m4 7 3-10','M23 34l7-10h30l8 10Z'),
    scene('lokki','Vuosaari · summer','Next in line','The gull has exact change for nothing.','M57 21h18L66 41zM57 21a9 9 0 0 1 18 0M8 15q10-6 19 6 6-15 18-12M13 31q7-4 13 4 5-9 13-8','M57 21h18L66 41Z'),
    scene('tango','Pukinmäki · evening','Silent tango','Two sets of headphones. Presumably the same song.','M32 13a5 5 0 1 1 1 0M58 13a5 5 0 1 1 1 0M32 15l7 13-14 13m14-13 8 13m11-26-6 13 14 13m-14-13-4 13M19 13l16 6 19 1 16-8','M39 28l-8 9h15Z'),
    scene('kanootti','Soukka · daytime','Portage','Only the water is missing.','M9 17Q48-4 87 17L76 23H20ZM31 23v10l-6 7m6-7 7 7m24-17v10l-6 7m6-7 7 7','M9 17Q48-4 87 17L76 23H20Z'),
    scene('rasti','Malminkartano · morning','Moving target','The last control has caught a train.','M31 40V7h34v23H31L65 7M31 7l34 23M21 40h21','M31 7h34L31 30Z'),
  ],
  Stations:[
    station('Rautatientori','City centre','The square has more departures than corners.',
      'M10 41V18H28V9H37V18Q48 6 59 18V9H68V18H86V41Z','M14 23H24V37H14ZM72 23H82V37H72ZM36 41V28Q48 11 60 28V41Z','M28 9L32 4 37 9ZM59 9L64 4 68 9ZM48 22V41M36 30H60'),
    station('Hakaniemi (M)','By the market','The trams get the upstairs platform.',
      'M8 41V20L18 11H78L88 20V41ZM8 20H88','M13 24H30V36H13ZM66 24H83V36H66ZM36 25H60V41H36Z','M40 8H56V22H40ZM44 18V12L48 16 52 12V18'),
    station('Nihti','By the water','The island has acquired a timetable.',
      'M6 24L71 11 87 17 20 29ZM20 29V41M72 21V41','M25 29L45 25V35H25ZM49 24L66 21V35H49Z','M78 40V8H87V17H78M13 35H20M8 39H17'),
    station('Korkeasaari','Along the archipelago','Passengers with tails need a different entrance.',
      'M9 24Q48-7 87 24H9ZM17 24V41M79 24V41','M23 27H43V37H23ZM53 27H73V37H53Z','M27 24Q48 1 69 24M34 38H62M38 38V41M58 38V41'),
    station('Yliskylän keskusta','Laajasalo','End of the line. Also the beginning.',
      'M7 16H89V22H7ZM14 22V41M82 22V41','M19 25H42V35H19ZM46 25H68V35H46Z','M13 12H38V20H13ZM74 41V8H85V16H74M24 39H56'),
    station('Pasila','North of the centre','Every train seems to have an appointment here.',
      'M5 41V14H25V7H44V17H52V9H84V22H91V41Z','M9 19H22V27H9ZM29 11H40V27H29ZM56 13H80V27H56ZM8 32H88V39H8Z','M19 33V41M37 33V41M58 33V41M77 33V41M46 23H51V28H46Z'),
    station('Malmi','Northeast Helsinki','The shopping trip starts above the tracks.',
      'M6 12H90V27H6ZM15 27V41M80 27V41M26 27L17 41H26L35 27','M10 16H30V23H10ZM33 16H53V23H33ZM56 16H86V23H56Z','M41 41V36Q41 29 48 29H58Q65 29 65 36V41ZM46 35H60'),
    station('Lentoasema','Vantaa','Arrivals below arrivals.',
      'M7 42V23L26 8H69L89 23V42M7 23H89','M18 38L37 25H45L26 38ZM52 25H60L79 38H71Z','M36 14L45 15 54 9H58L53 15 65 16 52 18 55 21H51L45 18H36Z'),
    station('Tapiola','Western Metro','Even the garden city has a basement.',
      'M7 41V18L23 10 34 18 51 9 63 18 78 9 89 18V41ZM7 18H89','M12 22H30V38H12ZM66 22H84V38H66ZM34 26H62V41H34Z','M40 16H56V29H40ZM44 26V20L48 24 52 20V26'),
  ],
}
const performers=new Map([[castId('H0342',3),'H0342'],[castId('H0872',1),'H0872'],[castId('H0889',0),'H0889']])
const entries=Object.values(pages).flat()
type Position={x:number;y:number;z:number}
interface StreetView {
  camera:PerspectiveCamera
  game:{walking:boolean;stock:string;pose:Position}
  fleet:{visible:readonly {pos:Position;stock:string}[]}
  hetki:{cast:readonly (Position&{id:number})[]}
  scenes:{playing:{id:string;t:number}|undefined}
}
const point=new Vector3()
export class Notebook{
  readonly found=new Set<string>()
  private readonly since=new Map<string,number>()
  private last=-Infinity
  private readonly stops:(Position&{name:string})[]=[]
  constructor(saved:unknown,routes:Routes){
    if(Array.isArray(saved))for(const e of entries)if(saved.includes(e.id))this.found.add(e.id)
    const names=new Set(pages.Stations.map(e=>e.id))
    for(const route of Object.values(routes))for(const {name,s,edge} of route.stops){
      if(name&&!edge&&names.has(name))this.stops.push({name,...route.pose(s)})
    }
  }
  /** Sample only during play. A gap in observation starts a new look. */
  observe(now:number,{camera,game,fleet,hetki,scenes:street}:StreetView,metro?:MetroJourney){
    if(now-this.last<150)return 0
    if(now-this.last>600)this.since.clear()
    this.last=now
    const here=new Set<string>()
    const visible=({x,y,z}:Position,range:number)=>{
      point.set(x,y+1.5,z)
      if(point.distanceToSquared(camera.position)>range*range)return false
      point.project(camera)
      return Math.abs(point.x)<1&&Math.abs(point.y)<1&&Math.abs(point.z)<=1
    }
    if(metro){
      if(metro.train)here.add(metro.stockFor(metro.train))
      if(metro.walking||metro.train?.stop!==undefined)here.add(metro.station.fi)
    }else{
      if(!game.walking)here.add(game.stock)
      for(const car of fleet.visible)if(visible(car.pos,55))here.add(car.stock)
      for(const actor of hetki.cast){
        const id=performers.get(actor.id)
        if(id&&visible(actor,32))here.add(id)
      }
      const playing=street.playing
      const scene=playing&&playing.t>0&&scenes.find(s=>s.id===playing.id)
      if(scene&&visible(scene,32))here.add(scene.id)
      const aboard=game.walking?null:game.pose
      for(const stop of this.stops){
        if(this.found.has(stop.name))continue
        if(visible(stop,38)||aboard&&point.set(stop.x,stop.y,stop.z).distanceToSquared(aboard)<18**2)here.add(stop.name)
      }
    }
    let added=0
    for(const {id} of entries){
      if(this.found.has(id))continue
      if(!here.has(id)){this.since.delete(id);continue}
      const start=this.since.get(id)??now
      this.since.set(id,start)
      if(now-start>=750){this.found.add(id);added++}
    }
    return added
  }
  page(back:boolean,toggle:string,section:Section='Vehicles'){
    const tabs=sections.map(name=>`<button data-do="leaf" aria-pressed="${name===section}">${name}</button>`).join('')
    const rows=pages[section].map(({id,hint,title,line,draw},i)=>{
      const known=this.found.has(id)
      return `<li><div>${known?draw():String(i+1).padStart(2,'0')}</div><p>${known?`<b>${title}</b>${line}`:hint}</p></li>`
    }).join('')
    return head('Spotter’s notebook',{back,over:`${this.found.size} of ${entries.length} seen · On this device`})+
      `<nav class="tabs">${tabs}</nav><div class="scroll" tabindex="0"><ol class="sightings">${rows}</ol></div><footer>${toggle}</footer>`
  }
}
export const isSection=(s:string):s is Section=>sections.some(name=>name===s)
