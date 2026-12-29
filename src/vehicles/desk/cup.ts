import {initialLevel} from '../../render/levels.js'
import {CLOTH,ENAMEL,RUBBER,SMOOTH,type CabKit,type Point} from './kit.js'
import {SEAL} from './fittings.js'
import {DEEP} from './loose.js'

type Kit=CabKit
/** Where a cup stands, in metres from the tip of the vehicle, how far its ground rises ahead of it and how far it is turned to the left, both in radians. */
export interface Spot {at:Point;slope?:number;turn?:number}
/** A cup on the ground of the frame, up along y: how wide its foot is, how high the coffee is in it and how wide, and how it is drawn. */
export interface Vessel {foot:number;full:number;wide:number;draw(kit:Kit):void}

/** Coffee from the kiosk, in a paper cup with a sleeve. */
export const paperCup:Vessel={foot:.0298,full:.0885,wide:.0328,draw(kit){
  kit.use(0xb9b2a4,CLOTH)
  kit.turned([[.0262,0,.4],[.0268,.002,.7],[.0298,.032]])
  kit.use(0x6d4a30,CLOTH)
  kit.turned([[.0306,.031,.6],[.0308,.033],[.0341,.071],[.0338,.073]])
  kit.use(0xb9b2a4,CLOTH)
  kit.turned([[.0332,.072,.7],[.0356,.1],[.0368,.1008],[.0374,.1028],[.0366,.1046],[.0352,.1042],[.0344,.1,.75],[.0334,.086,.5],[.029,.0885-DEEP-.004,.2]])
}}
/** The enamel mug of somebody who has driven for a long time, with its handle to the right. */
export const mug:Vessel={foot:.0352,full:.063,wide:.033,draw(kit){
  kit.use(0xa9a99c,ENAMEL,.14)
  kit.turned([[.032,0,.5],[.0348,.003,.8],[.0352,.074]])
  kit.use(0x1c2f55,ENAMEL,.3)
  kit.turned([[.0352,.0735],[.0364,.0755],[.0366,.0775],[.0357,.079],[.0343,.0785],[.0337,.076,.8]])
  kit.use(0xa9a99c,ENAMEL)
  kit.turned([[.0337,.0762,.8],[.0334,.05,.4],[.03,.063-DEEP,.2]])
  kit.tube([[.033,0,.068],[.047,0,.069],[.057,0,.06],[.057,0,.047],[.049,0,.037],[.033,0,.034]],.0038,9)
}}

/** What lies beside a cup that was spilt: to which side and from how much of a cup on, where, in metres to the right and ahead, and how wide.
 * The cup hides what is ahead of it, so those drops lie more to the sides. */
const drops:readonly (readonly [side:number,after:number,x:number,y:number,r:number])[]=[
  [0,0,-.055,.031,.0125],[0,.018,.06,.034,.0055],[0,.06,.086,.05,.0042],[0,.06,-.085,.046,.0048],[0,.12,.068,.058,.0135],[0,.2,-.1,.026,.003],[0,.3,.104,.03,.0034],
  [1,0,.066,.002,.011],[1,.04,.09,-.014,.0045],[1,.12,.108,.01,.0075],[2,0,.014,-.063,.012],[2,.04,-.02,-.08,.005],[2,.12,.036,-.09,.0075],
  [3,0,-.067,-.006,.011],[3,.04,-.093,.008,.0045],[3,.12,-.11,-.018,.0075]
]
/** Coffee lies over the running sheet too, which is this thick. */
const OVER=.0028
function spills(kit:Kit,wide:number,room:number){
  const n=14
  kit.use(0x2c1a0e,SMOOTH,.35)
  const at=(x:number,y:number,draw:()=>void,side?:number,after=0)=>kit.on([x,y*room,OVER],0,()=>kit.stain(draw,side,after))
  // It runs down the holder and round its foot, but not all the way.
  at(0,0,()=>kit.sheet(n*2+3,3,(i,j)=>{
    const a=.7+i/(n*2+2)*5.35,thin=Math.min(1,i/4,(n*2+2-i)/3),r=wide+[-.002,.0014,.0034][j]*thin*(1+.5*Math.sin(a*3+1))
    return [r*Math.cos(a),r*Math.sin(a),0,[.8,.9,1.3][j]]
  }))
  // Its edge is where most of the coffee dries.
  for(const [side,after,x,y,r] of drops)at(x,y,()=>kit.sheet(n,3,(i,j)=>{
    const a=i*2*Math.PI/n,far=r*[1,.8,.02][j]*(1+.11*Math.sin(a*2+x*90)+.05*Math.sin(a*3+y*70))
    return [far*Math.cos(a),far*Math.sin(a),0,[1.35,.85,.95][j]]
  },true),side,after)
}
/** The driver's cup in its holder, full of coffee that tilts, spills and stains the desk around it. It stands at `tall` in a picture taller than wide.
 * `room` below 1 brings the drops nearer on a narrow ledge. */
export function coffee(kit:Kit,{foot,full,wide,draw}:Vessel,spot:Spot,tall?:Spot,room=1){
  const flat=({at,slope=0,turn=0}:Spot)=>[at,slope-Math.PI/2,turn] as const,upright=({at,turn=0}:Spot)=>[at,0,turn] as const,pot=foot+.0045
  const [ground,tilt,turn]=flat(spot)
  kit.fit('cup')
  // A phone does without the drops, for they would be there in every cab from the start.
  if(!initialLevel.compact)kit.on(ground,tilt,()=>kit.shift(tall&&kit.frame(...flat(tall)),()=>spills(kit,pot+.003,room)),turn)
  kit.on(ground,0,()=>kit.shift(tall&&kit.frame(...upright(tall)),()=>kit.on([0,0,0],-Math.PI/2,()=>{
    // The holder goes down into the desk, however much that slopes.
    kit.use(SEAL,RUBBER,.3)
    kit.turned(initialLevel.compact?[[pot,-.026,.5],[pot,.021],[pot-.0025,.0255],[pot-.0045,.012,.3]]:
      [[pot,-.026,.5],[pot,.021],[pot-.0008,.0245],[pot-.0025,.0255],[pot-.004,.024,.7],[pot-.0045,.008,.3]])
    kit.on([0,0,.007],0,()=>{
      draw(kit)
      const rings=initialLevel.compact?[.9,.5,.006]:[.9,.78,.64,.5,.36,.23,.11,.006]
      kit.on([0,0,full],0,()=>kit.loose('coffee',()=>{
        // It is paler at the edge, and mirrors less of the sky than glass, or it would look like ink.
        kit.use(0x1d0d05,SMOOTH)
        kit.turned([[wide*1.04,0,2.6],[wide,0,2.1],...rings.map((part):[number,number]=>[wide*part,0])],initialLevel.compact?14:24)
      }))
    })
  })),turn)
}
