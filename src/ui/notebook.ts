import {Vector3,type PerspectiveCamera} from 'three'
import {castId} from '../life/encounters/company.js'
import type {Routes} from '../core/route.js'
import type {MetroJourney} from '../travel/metro/journey.js'
import {scenes} from '../life/sketches/scenes.js'
import {labels,portrait} from './rolling.js'
import {head} from './head.js'

const sections=['Vehicles','Street scenes','Stations'] as const
export type Section=typeof sections[number]
type Entry={id:string;hint:string;title:string;line:string;draw:()=>string}

function drawing(parts:string){
  return `<svg viewBox="0 0 96 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M5 42H91" stroke="var(--off)"/>${parts}</svg>`
}
function train(paint:string,front:number){
  return drawing(`<path fill="${paint}" stroke="var(--petrol)" d="M4 35V23L${front} 14H92V35Z"/>
    <path fill="var(--petrol)" d="M${front} 18H89V26H8Z"/><path d="M24 18V32M34 18V32M61 18V32M71 18V32" stroke="var(--ivory)"/>
    <path d="M38 13l9-7h12M15 38h9m45 0h9" stroke-width="3"/>`)
}
function scene(id:string,hint:string,title:string,line:string,path:string):Entry{
  return {id,hint,title,line,draw:()=>drawing(`<path d="${path}"/>`)}
}
function station(title:string,hint:string,line:string,roof:string):Entry{
  return {id:title,hint,title,line,draw:()=>drawing(`<path fill="var(--tint)" d="${roof}"/><path d="M23 23v18m50-18v18M31 34h17m-14 0v7m11-7v7"/>
    <rect x="53" y="26" width="14" height="9" rx="1" fill="var(--jade)"/><path stroke="var(--paper)" d="M56 30h8"/>`)}
}
const pages:Record<Section,Entry[]>={
  Vehicles:[
    {id:'x54',hint:'Across the islands',title:labels.x54,line:'A cab at each end. Neither driver has to reverse.',draw:()=>portrait('x54')},
    {id:'x34',hint:'In the city centre',title:labels.x34,line:'Three sections. One opinion about parked cars.',draw:()=>portrait('x34')},
    {id:'valmet',hint:'On the older tracks',title:labels.valmet,line:'The low floor arrived considerably later than the tram.',draw:()=>portrait('valmet')},
    {id:'sm5',hint:'On the ring',title:'Sm5',line:'Goes to the airport. Comes back without flying.',draw:()=>train('#805597',14)},
    {id:'sm4',hint:'North of Pasila',title:'Sm4',line:'Two cars have agreed to travel together.',draw:()=>train('#83ad51',10)},
    {id:'sm2',hint:'The morning rush',title:'Sm2',line:'Please mind the step. And the next one.',draw:()=>train('#bb493b',6)},
    {id:'sm7',hint:'On the main line',title:'Sm7',line:'Still has that new timetable smell.',draw:()=>train('#53a456',17)},
    {id:'M100',hint:'East of the centre',title:'M100',line:'The original orange. Still in season.',draw:()=>train('#dc541c',5)},
    {id:'M200',hint:'On the longer Metro line',title:'M200',line:'The middle child also wears orange.',draw:()=>train('#e56118',8)},
    {id:'M300',hint:'Beneath the centre',title:'M300',line:'You can walk to the other end. It gets there at the same time.',draw:()=>train('#ef691e',12)},
  ],
  'Street scenes':[
    scene('H0342','City centre · daytime','Local advice','Three directions. One suitcase.','M27 17h36v21H27zM39 17V8h12v9M34 38v3m22-3v3M35 21v13m20-13v13'),
    scene('H0872','By the zoo · daytime','A small delegation','The bell is expected to reply.','M37 39l-9-17q0-5 5-2l5 4-3-15q2-4 5 0l4 12V5q3-4 5 1l1 14 4-12q5-3 5 2l-3 14 6-7q5-1 4 4L55 39Z'),
    scene('H0889','Laajasalo · afternoon','Scale model','No room for a pushchair on this one.','M16 33V17H80v16ZM39 17l-8-7 11-5h10M21 21h54v6H21ZM31 21v6m12-6v6m11-6v6m12-6v6M26 37h10m22 0h10'),
    scene('vali','Tikkurila · daytime','Personal space','Five strangers. Four perfectly equal gaps.','M13 21h6m-3 0v19m16-19h6m-3 0v19m16-19h6m-3 0v19m16-19h6m-3 0v19M12 12h8m11 0h8m11 0h8m11 0h8'),
    scene('lumiukko','Myyrmäki · winter','Office hours','He has until April to finish the paperwork.','M41 19a7 7 0 1 1 1 0m-1 0a11 11 0 1 1-1 0M47 13l8 2-8 1M30 28l-9-6m31 6 13-6m-6 7h17v11H59zM64 29v-4h7v4'),
    scene('ampari','Kivistö · daytime','Free buckets','The queue is free too.','M32 17h32l-4 23H36zM32 17a16 13 0 0 1 32 0M29 17h38M35 23h26'),
    scene('avanto','Rastila · daytime','A quick dip','The bathrobe is for the walk back.','M40 11a6 6 0 1 1 1 0M14 28l16-10 15 3 19-7M9 31q9-6 18 0t18 0t18 0t18 0M14 38q9-6 18 0t18 0t18 0'),
    scene('kokko','Rastila · summer night','Safety distance','The safest flame is the one still in the box.','M24 39l43-8m-38 0 43 8M35 28q-8-6 7-16l3 7 9-15q16 18 4 24'),
    scene('lakitus','Kontula · spring','Graduation day','The monument has finally passed.','M30 40v-8h36v8M40 32V21m16 0v11M29 16Q20 5 48 5t19 11v5H29ZM29 16h38m-21 2h4'),
    scene('marja','Mellunmäki · autumn','An empty basket','A very good year for leaving mushrooms in the woods.','M27 21h42l-6 18H33ZM34 21a14 15 0 0 1 28 0M31 28h34m-32 6h30M40 21v17m8-17v17m8-17v17'),
    scene('tuomarit','Aviapolis · daytime','Landing marks','The pigeon has lodged an appeal.','M20 31q22 1 26-11q2-9 10-5l7 4-7 1q-3 23-36 11ZM40 34v7m7-8v8M29 29l-8-12 21 9M68 8h15v14H68zM75 22v13M73 12h5l-4 6'),
    scene('leikkuri','Leinelä · summer','Off the lead','It knows the way home. The owner hopes.','M23 34l7-10h30l8 10zm26-10V5l16 5-16 5M30 38h8m15 0h8M9 39l-2-7m2 7 4-6m67 6-4-7m4 7 3-10'),
    scene('lokki','Vuosaari · summer','Next in line','The gull has exact change for nothing.','M57 21h18L66 41zM57 21a9 9 0 0 1 18 0M8 15q10-6 19 6 6-15 18-12M13 31q7-4 13 4 5-9 13-8'),
    scene('tango','Pukinmäki · evening','Silent tango','Two sets of headphones. Presumably the same song.','M32 13a5 5 0 1 1 1 0M58 13a5 5 0 1 1 1 0M32 15l7 13-14 13m14-13 8 13m11-26-6 13 14 13m-14-13-4 13M19 13l16 6 19 1 16-8'),
    scene('kanootti','Soukka · daytime','Portage','Only the water is missing.','M9 17Q48-4 87 17L76 23H20ZM31 23v10l-6 7m6-7 7 7m24-17v10l-6 7m6-7 7 7'),
    scene('rasti','Malminkartano · morning','Moving target','The last control has caught a train.','M31 40V7h34v23H31L65 7M31 7l34 23M21 40h21'),
  ],
  Stations:[
    station('Rautatientori','City centre','The square has more departures than corners.','M9 22V12h20V6h9v6h21V6h9v6h19v10Z'),
    station('Hakaniemi (M)','By the market','The trams get the upstairs platform.','M12 22l14-10h44l14 10Z'),
    station('Nihti','By the water','The island has acquired a timetable.','M10 22l66-9 10 9Z'),
    station('Korkeasaari','Along the archipelago','Passengers with tails need a different entrance.','M13 22Q48-5 83 22Z'),
    station('Yliskylän keskusta','Laajasalo','End of the line. Also the beginning.','M12 22v-7h72v7Z'),
    station('Pasila','North of the centre','Every train seems to have an appointment here.','M9 22V9h28v6h16V6h32v16Z'),
    station('Malmi','Northeast Helsinki','The shopping trip starts above the tracks.','M9 22V11h78v11ZM19 16h58'),
    station('Lentoasema','Vantaa','Arrivals below arrivals.','M7 22L37 8l17 9 35-7-8 12Z'),
    station('Tapiola','Western Metro','Even the garden city has a basement.','M9 22l16-11 13 8 17-11 15 11 15-7v10Z'),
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
