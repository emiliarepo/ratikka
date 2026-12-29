import {clamp} from '../../../core/route.js'
import {dice,draw} from './dice.js'

/** How somebody carries themselves. No two walk alike, and the way stays the same in every coat. */
export interface Manner {
  /** Shares of the usual pace and step. */
  pace:number;step:number
  /** How far the arms swing, as a share, and how much more the elbows bend, in radians. */
  arms:number;elbows:number
  /** How far the back bows forward and the face looks up, in radians. */
  stoop:number;nod:number
  /** How far the toes point out in radians, and each foot is from the middle in metres. */
  toes:number;track:number
  /** Shares: how much the body goes from foot to foot, rises with a step, and lifts its feet. */
  sway:number;bounce:number;lift:number
  /** How sore the right leg is, or below zero the left one. */
  limp:number
  /** Where the hands like to be on the way. */
  hands:'free'|'pockets'|'back'
}
type Row=readonly [pace:number,step:number,arms:number,elbows:number,stoop:number,nod:number,toes:number,track:number,sway:number,bounce:number,lift:number]
const ways={
  brisk:  [1,  1.05,1.15, .2,  .075, .02,.02,.044, .7, 1,  1.05],
  easy:   [.97,1,   .85,  0,   .015, 0,  .1, .054, 1,  1,  1],
  stroll: [.84,.94, .75, -.06,-.045, .02,.25,.066,1.15,.7, .85],
  slouch: [.9, .96, .65,  .08, .11, -.2, .17,.062, .9, .6, .7],
  spring: [1,  1,   1.3,  .16,-.02,  .05,.05,.05,  .9,2.2, 1.25],
  march:  [1,  1.08,1.4, -.08,-.06,  .05,0,  .05,  .5, .8, 1.15],
  swing:  [.94,1,   .85,  .05,-.03,  .03,.03,.024,1.9, .9, 1],
  shuffle:[.86,.74, .5,   .32, .13,  .1, .2, .076,1.1, .35,.35],
} as const satisfies Record<string,Row>

export function mannerOf(id:number,age:number,girth=1,cold=false):Manner{
  const d=dice(id,6),old=clamp((age-64)/18,0,1)
  const way=draw<keyof typeof ways>(d,age<13?[[6,'spring'],[3,'easy'],[2,'brisk']]:age<20?[[6,'slouch'],[3,'easy'],[2,'spring'],[1.5,'swing'],[1,'brisk']]:
    [[4*(1-old),'brisk'],[4,'easy'],[2.5+old*2,'stroll'],[1.6*(1-old),'slouch'],[1.2*(1-old),'spring'],[1.5,'march'],[2.4*(1-old),'swing'],[7*old,'shuffle']])
  const [pace,step,arms,elbows,stoop,nod,toes,track,sway,bounce,lift]=ways[way],own=()=>.82+.36*d(),heavy=Math.max(0,girth-1.03)*3.2
  const pocket=way==='slouch'?.75:way==='stroll'?.4:way==='brisk'||way==='march'?.08:.25,hold=d(),sore=d(),side=d()<.5?-1:1
  return {pace,step:step*(1-.08*heavy)*(cold?.93:1),arms:arms*own(),elbows,stoop:stoop+.03*(d()-.5)-.04*heavy,nod,
    // On snow they put the feet down flatter and further apart.
    toes:toes*own(),track:track*own()+.03*heavy+(cold?.008:0),sway:sway*own()+.7*heavy,bounce:bounce*own(),lift:lift*(cold?.8:1),
    limp:sore<(age>58?.14:.025)?side*(.45+.55*d()):0,
    hands:way==='stroll'&&age>58&&hold<.4?'back':hold<pocket?'pockets':'free'}
}
