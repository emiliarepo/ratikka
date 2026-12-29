import {GRAINED,SMOOTH,type CabKit,type Point} from './kit.js'
import {panel,sill,type Nose} from './console.js'
import type {Spot} from './cup.js'
import {footwell} from './footwell.js'

/** The desk of a train: a shelf for the hands before a panel that leans back under a cowl. */
export interface Well {
  /** Half its width, and how far its middle is to the right of the vehicle's. */
  half:number;aside?:number
  /** The height of the shelf, and how far its edge comes towards the driver, at the ends by `bow` more. */
  shelf:number;reach:number;bow?:number
  /** The upper edge of the panel. */
  top:number
  /** From here outwards the panel turns towards the driver by `turn`. */
  fold?:number;turn?:number
  cowl:number;inside:number;edge:number
}
export type Desk=ReturnType<typeof well>
const {lean}=panel,LIP=.056,THICK=.045

export function well(kit:CabKit,nose:Nose,{half,aside=0,shelf,reach,bow=0,top,fold=half,turn=0,cowl,inside,edge}:Well){
  const slope=Math.tan(lean),foot=panel.z+(panel.y-shelf)*slope,upper=foot-(top-shelf)*slope
  const sweep=(x:number)=>Math.max(0,Math.abs(x)-fold)*Math.tan(turn),rim=(x:number)=>reach+bow*(x/half)**2
  // Close enough together for the soft light, with a crease at the fold.
  const right=[...Array.from({length:7},(_,i)=>half*(i+1)/8).filter(x=>Math.abs(x-fold)>.03),...fold<half?[fold-.004,fold+.004]:[],half-.02,half].sort((a,b)=>a-b)
  const xs=[...right.map(x=>-x).reverse(),0,...right]
  kit.on([aside,0,0],0,()=>{
    kit.use(inside,GRAINED)
    kit.sheet(xs.length,7,(i,j)=>{
      const x=xs[i],near=rim(x)-.034,far=foot+sweep(x)
      const [y,z,shade]=[[shelf,near,1],[shelf,(near+far)/2,.95],[shelf,far+.016,.55],[shelf+.003,far+.005,.4],[shelf+.014,far-.014*slope,.6],
        [(shelf+top)/2,(foot+upper)/2+sweep(x),1],[top,upper+sweep(x),.45]][j]
      return [x,y,z,shade]
    })
    kit.use(edge,SMOOTH,.5)
    kit.sheet(xs.length,8,(i,j)=>{
      const [y,z,shade,polish]=[[-.21,.9-reach,.12],[-.156,-.05,.2],[-.152,-.03,.3],[-.042,.004,.65],[-.008,.006,.95,.8],[.007,0,1,1],[.011,-.012,1,.8],[-.003,-.036,.6]][j]
      return [xs[i],shelf+y,rim(xs[i])+z,shade,polish]
    })
    // The cowl is thick at its lip and falls away to the windscreen.
    kit.use(cowl,GRAINED)
    const over=top+.025,end=Math.max(.36,nose.at(0,nose.foot)[2]+.05),rows=[[top-.002,upper-.002,.2],[top,upper+LIP-.014,.3],[top+.005,upper+LIP-.003,.85,.6],[top+.014,upper+LIP,1,.8],[top+.022,upper+LIP-.006,1,.5],[over,upper+LIP-.022],[over-.006,upper-.03],
      ...[.2,.45,.7,1].map(f=>[over-(over-1.36)*f**1.3,upper-.03+(end-upper+.03)*f,1-.7*f])]
    kit.sheet(xs.length,rows.length,(i,j)=>{
      const [y,z,shade=1,polish=0]=rows[j]
      return [xs[i],y,z+sweep(xs[i]),shade,polish]
    })
    kit.both(()=>{
      // The cheeks rise from the edge of the shelf to the cowl.
      const from=upper+LIP+sweep(half),to=rim(half)-.012,n=9
      const high=(z:number)=>shelf+(over-shelf)*Math.sin(Math.PI/2*Math.min(1,(to-z)/(to-from)))**.8
      const across=[[0,-1,.5],[0,-.012,.9],[.004,-.003,1],[.012,0,1],[THICK-.012,0,1],[THICK,-.012,.9],[THICK,-1,.5]]
      kit.use(cowl,GRAINED)
      kit.sheet(n+1,across.length,(i,j)=>{
        const z=from-.06+(to-from+.06)*i/n,[x,y,shade]=across[j],tall=high(z)
        return [half-THICK+x,y<-.5?j?1.2:shelf-.002:Math.max(shelf-.002,tall+y),z,shade]
      })
    })
    kit.use(inside,GRAINED)
    const wide=half+.05
    kit.sheet(2,3,(i,j)=>[(i*2-1)*wide,[nose.floor,.9,1.2][j],.893,[.3,.45,.35][j]])
    footwell((a,b,c,d,colour)=>{
      kit.use(colour,SMOOTH)
      kit.sheet(2,2,(i,j)=>(j?[d,c]:[a,b])[i])
    },0,nose.floor,.895,1.2-nose.floor,.48)
  })
  sill(kit,nose,x=>sweep(Math.min(half,Math.abs(x-aside))))
  /** A place on the panel: `u` along it from the middle, around the folds, and `h` up from the shelf. */
  function place(u:number,h:number):{at:Point;turn:number}{
    const out=Math.max(0,Math.abs(u)-fold),s=Math.sign(u)
    return {at:[aside+s*(Math.abs(u)-out+out*Math.cos(turn)),shelf+h*Math.cos(lean),foot-h*Math.sin(lean)+out*Math.sin(turn)],turn:out?-s*turn:0}
  }
  function on(u:number,h:number,draw:()=>void){
    const {at,turn}=place(u,h)
    kit.on(at,-lean,draw,turn)
  }
  /** Draw on the shelf, seen from above: across, and `z` towards the driver. */
  const flat=(x:number,z:number,draw:()=>void)=>kit.on([aside+x,shelf,z],-Math.PI/2,draw)
  /** A cup stands on the shelf here. */
  const spot=(x:number,z:number):Spot=>({at:[aside+x,shelf,z]})
  return {place,on,flat,spot,lean,shelf,foot,aside,half,middle:(panel.y-shelf)/Math.cos(lean),hood:[half,top+.02,upper+LIP] as const}
}
