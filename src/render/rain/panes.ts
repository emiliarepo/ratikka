import {MathUtils,RepeatWrapping,type Texture} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,float,length,max,min,sin,smoothstep,step,texture,vec2,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {number} from '../gpu/nodes.js'
import {passPicture,pictureNode} from '../gpu/passes.js'
import {createTrails} from './trails.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** Metres of a car's side that the map holds, after which it repeats, the height of one row, and metres above the floor at which that begins. */
const WIDE=4,HIGH=2,FOOT=.5
/** Texels along the map and up both its rows. Two millimetres each: a river is three of them wide. */
const SIZE=2048
/** Runners on each side, and new ones a second in hard rain. */
const MOST=150,NEW=26
/** Squares of the glass, 2 cm wide, of which the water remembers where it ran. It rather runs where the glass is wet. */
const CELL=.02,ACROSS=WIDE/CELL,UP=HIGH/CELL
/** Metres a second at which the air pushes water aside as hard as its weight pulls it down. */
const EVEN=13

interface Runner {x:number;y:number;vx:number;/** How heavy it is, about 1. */mass:number;/** Seconds for which it still sticks. */stuck:number;/** Its own rhythm. */own:number;alive:boolean}

/** Water on the windows of the own saloon. Every drop that grows too heavy runs down, takes others along, leaves a river behind it and turns into the
 * rivers of those before it. When the car stands they creep and stop. At speed the air drives them back along the glass, and they shake. */
export function createPanes(){
  const map=passPicture({wrapS:RepeatWrapping}),seen=pictureNode(map.texture),live=number(),shaking=number(),clock=number()
  // Red is the water that stays behind a runner, green the runner, and blue the way that it has swept free of drops.
  const trails=createTrails('Rivers',WIDE,2*HIGH,2*MOST*2,(from,ink)=>{
    const inner=max(0,float(1).sub(from.mul(2.6))).toVar(),round=inner.mul(float(2).sub(inner)).sqrt()
    return vec4(round.mul(ink.x),max(0,float(1).sub(from.mul(1.9))).sqrt().mul(ink.y),smoothstep(.55,1,from).oneMinus().mul(ink.z),0)
  })
  const sides=[0,1].map(()=>({runners:Array.from({length:MOST},():Runner=>({x:0,y:0,vx:0,mass:0,stuck:0,own:0,alive:false})),wet:new Float32Array(ACROSS*UP),due:0}))
  const cell=(x:number,y:number)=>MathUtils.clamp(Math.floor(y/CELL),0,UP-1)*ACROSS+(Math.floor(x/CELL)%ACROSS+ACROSS)%ACROSS
  let made=false,last=NaN,time=0

  /** `along` is the speed of the car, below 0 when it runs backwards. */
  function run(dt:number,rain:number,along:number){
    const wind=(along/EVEN)**2*Math.sign(along),gale=Math.min(1.6,Math.abs(wind)),dried=Math.exp(-dt/7)
    for(const [row,side] of sides.entries()){
      const facing=row?1:-1,{wet,runners}=side
      for(let i=0;i<wet.length;i++)wet[i]*=dried
      side.due+=dt*NEW*rain*(1+.5*gale)
      for(const one of runners){
        if(!one.alive){
          if(side.due<1)continue
          side.due--
          Object.assign(one,{x:Math.random()*WIDE,y:Math.random()<.6?HIGH-.02:HIGH*Math.random(),vx:0,mass:.5+.7*Math.random()**2,stuck:.4*Math.random(),own:Math.random()*100,alive:true})
          continue
        }
        const here=wet[cell(one.x,one.y)],x0=one.x,y0=one.y
        // It sticks to dry glass, lets go when it has grown, and is shaken loose at speed.
        one.stuck-=dt*(1+5*here+3*gale)
        one.mass+=dt*rain*.12
        if(one.stuck>0&&one.mass<1.5){
          // Even then it creeps.
          one.y-=dt*.004*one.mass
        }else{
          if(one.stuck<-.25-.9*one.mass-2*here)one.stuck=(.08+.9*Math.random()**2)*(1-.8*Math.min(1,gale))
          const fall=(.05+.21*one.mass**1.6)*(1+1.1*here)
          // Whichever way is wetter below draws it in.
          const ahead=y0-.03,pull=wet[cell(x0+.02,ahead)]+wet[cell(x0+.04,ahead)]-wet[cell(x0-.02,ahead)]-wet[cell(x0-.04,ahead)]
          const shake=Math.sin(time*31+one.own*7)*.6+Math.sin(time*53+one.own*13)*.4,wander=Math.sin(y0*23+one.own)*.5+Math.sin(y0*61+one.own*3)*.5
          const goal=fall*(MathUtils.clamp(pull*1.4,-.9,.9)+wander*.28)-facing*wind*(.17+.2*one.mass)+shake*.16*gale
          one.vx+=(goal-one.vx)*Math.min(1,dt*9)
          one.x+=one.vx*dt
          one.y-=(fall*(1-.35*Math.min(1,gale))+shake*.05*gale)*dt
          const way=Math.hypot(one.x-x0,one.y-y0)
          one.mass+=way*(.55*rain*(1-here)+.3*here-.62)
        }
        wet[cell(one.x,one.y)]=Math.min(1,here+dt*9)
        const lift=row*HIGH,half=.0052+.0042*Math.min(2.4,one.mass),bed=Math.min(1,.34+.32*one.mass)
        trails.add(x0,y0+lift,one.x,one.y+lift,half,bed,0,1)
        trails.add(one.x-(one.x-x0)*.2,one.y+lift+.001,one.x,one.y+lift,half*1.05,0,Math.min(1.3,.75+.3*one.mass))
        if(one.y<.02||one.mass<.16)one.alive=false
      }
      side.due=Math.min(side.due,4)
    }
  }
  return {
    live,
    /** Once a picture, before the glass is drawn. `rain` is 0 where nobody sits behind a window. */
    update(display:Display,now:number,rain:number,speed:number){
      const dt=now-last
      last=now
      if(rain<=.02){
        live.value=0
        if(made){made=false;map.dispose()}
        return
      }
      const fresh=!made
      if(fresh){
        made=true
        map.setSize(SIZE,SIZE)
        display.initRenderTarget(map)
        for(const {runners,wet} of sides){wet.fill(0);for(const one of runners)one.alive=false}
      }
      // Whoever sits down in the rain finds the rivers there already.
      const steps=fresh?64:dt>0&&dt<.5?Math.max(1,Math.ceil(dt/.04)):0,part=fresh?.11:dt/Math.max(1,steps)
      for(let i=0;i<steps;i++){
        time+=part
        run(part,rain,speed)
        trails.draw(display,map,part,[.32,17,.5,0])
      }
      shaking.value=Math.min(1.5,(speed/EVEN)**2)
      clock.value=time%600
      live.value=1
    },
    /** The water at a place on the pane: how its surface leans, as inside a drop from -1 to 1, how much of the place it covers, and how far it has
     * swept the drops away. */
    at(grains:Texture){
      const noise=(p:V2)=>texture(grains,p.div(256)).level(float(0)) as unknown as Node<'vec4'>
      const height=(p:V2,row:F)=>{
        const y=p.y.sub(FOOT).clamp(.004,HIGH-.004).add(row.mul(HIGH)),s=seen.sample(vec2(p.x.div(WIDE),float(1).sub(y.div(2*HIGH)))).level(float(0)) as unknown as Node<'vec4'>
        // As a river runs dry it breaks up into a row of beads.
        const bead=noise(p.mul(vec2(37,71))).x.mul(.7).add(noise(p.mul(vec2(90,170))).y.mul(.3))
        return vec2(max(s.r.mul(smoothstep(bead.mul(.95).sub(.12),bead.mul(.95).add(.16),s.r.mul(1.5))),s.g),s.b)
      }
      return Fn(([p,side]:[V2,F])=>{
        const row=step(0,side),out=vec4(0).toVar()
        // The air makes every thread of water tremble.
        const shiver=sin(p.y.mul(47).add(clock.mul(37))).add(sin(p.y.mul(111).sub(clock.mul(61)))).mul(shaking).mul(.0011).toVar(),q=p.add(vec2(shiver,shiver.mul(.4))).toVar(),e=WIDE/SIZE*1.15
        const here=height(q,row).toVar()
        If(here.x.greaterThan(.01),()=>{
          const dx=height(q.add(vec2(e,0)),row).x.sub(height(q.sub(vec2(e,0)),row).x),dy=height(q.add(vec2(0,e)),row).x.sub(height(q.sub(vec2(0,e)),row).x),lean=vec2(dx,dy).negate().mul(1.35).toVar(),long=length(lean).toVar()
          lean.mulAssign(min(1,float(.96).div(max(long,.001))))
          out.xyz.assign(vec4(lean,smoothstep(.1,.34,here.x),0).xyz)
        })
        out.w.assign(here.y)
        return out
      })
    },
    dispose(){trails.dispose();map.dispose()}
  }
}
export type Panes=ReturnType<typeof createPanes>
