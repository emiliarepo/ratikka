import {placing} from './coast-frame.js'
import type {CoastStation} from './coast-plan.js'
import type {Finish} from './passages.js'

// The island crosses Bredanportti on a bridge. The platforms, the stairs, the lift and the outline of the roof
// follow OpenStreetMap, and their looks photographs. Heights come from the height survey.
/** The hall under the bridge, the paving by the stairs, and the underside of the bridge. */
const FLOOR=19.6,DECK=25.4,CEILING=23.7
/** From the foot of the stairs: to the west along the platform, and to the north. */
const {at,spot,corner,block,letters}=placing([-13544.5,-4172.9],[-.97131,-.23781])

const finish:Finish={floor:{size:[.6,.3],joint:'#8b877f',rows:['#b3aea4'],grain:12},ceiling:0xc6c4bd,
  wall:{size:[2.4,1.35],joint:'#7f7b74',rows:['#a9a59c'],grain:9},lamp:'line'}

/** The hall, from its south wall to its north wall, and where it meets the street. */
const SOUTH=-3.5,NORTH=2.3,STREET=11.6,MOUTH=19.35
/** The middle row of posts. */
const ROW=.35
const bredanportti=['Bredanportti','Bredaporten'] as const,tracks={text:'Raiteet 3–4',sv:'Spår 3–4',width:2.7} as const

export const koivuhovi:CoastStation={name:'Koivuhovi',sv:'Björkgård',decks:['w132925890'],tracks:['3–4'],ownRoofs:true,edges:['both'],
  ways:[{id:'w1545260379',top:at(-15.4,.1),foot:spot(0,.1,FLOOR),width:3,steps:39,to:bredanportti}],
  shafts:[{id:'n14055109841',at:at(3.5,.4),lower:FLOOR,door:at(1.4,.4),to:['Raiteet 3–4','Bredanportti']}],
  roofs:[{id:'w1545260381',width:8.45,from:at(-50.5,ROW),to:at(49.7,ROW),wood:{post:'round',panes:true}}],
  rooms:[
    {id:'w1545260380',height:CEILING-FLOOR,finish,
      rim:[corner(STREET,SOUTH,MOUTH),corner(STREET,NORTH,MOUTH),corner(5.5,NORTH,FLOOR),corner(0,NORTH,FLOOR),corner(0,1.7,FLOOR),corner(0,-1.5,FLOOR),corner(0,SOUTH,FLOOR),corner(5.5,SOUTH,FLOOR)],
      open:{0:true,4:DECK-.1},lamps:[[at(10.6,-2.2),at(1,-2.2)]]},
    {id:'street',height:{walls:21.8},finish,
      rim:[corner(16.4,SOUTH,19),corner(16.4,NORTH,19),corner(STREET,NORTH,MOUTH),corner(STREET,SOUTH,MOUTH)],open:{0:true,2:true}}],
  walls:[
    // The bridge that carries the platform, open around the lift.
    block([5.8,ROW],[38.7,ROW],CEILING+.05,25.1,11.4),
    block([.3,-3.05],[5.8,-3.05],CEILING+.05,25.1,4.6),block([.3,4.15],[5.8,4.15],CEILING+.05,25.1,3.8)],
  screens:[{room:'w1545260380',side:1,at:3}],
  signs:[
    {at:spot(STREET-1,-1.6,FLOOR+2.75),towards:at(40,-1.6),...tracks,arrow:'up',back:{text:bredanportti[0],sv:bredanportti[1],arrow:'up'}},
    ...letters([['A',-84,-1.2,DECK+2.5,DECK-.2],
      ...([['B',-45],['C',12],['D',44]] as const).flatMap(([letter,a])=>[-1.6,1.6].map(r=>[letter,a,ROW+r,DECK+2.6] as const))])]}
