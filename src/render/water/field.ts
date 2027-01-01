import {Vector4} from 'three'
import type {ComputeNode,Node} from 'three/webgpu'
import {Fn,If,Loop,abs,atomicAdd,atomicLoad,atomicStore,clamp,dot,exp,float,floor,fract,instanceIndex,instancedArray,int,length,max,min,mix,select,sin,smoothstep,sqrt,step,uint,vec2,vec4} from 'three/tsl'
import {listed} from '../dry.js'
import type {Display} from '../gpu/display.js'
import {number,pair} from '../gpu/nodes.js'

/** Rain water on the street around the eye. It lies on the ground as the ground is: it runs downhill, gathers in hollows and at the foot of a kerb,
 * falls into drains and is pushed aside by wheels. Two grids keep their places in the city and go along with the eye, and what the eye leaves behind
 * comes back on the other side. The wide one holds how deep the water is and how it flows. The fine one holds only waves, which cannot be told on
 * the wide one.
 *
 * All of it goes on in steps of one 60th of a second, whatever the pictures do. */

type F=Node<'float'>
type V2=Node<'vec2'>
type V4=Node<'vec4'>
type I=Node<'int'>
export const BEAT=1/60
const GRAVITY=9.81
/** Steps to a picture at most, and wheels that touch the water at once. */
export const MOST=4,WHEELS=24
/** Metres of water that the grain of the stone holds. It does not flow, it only dries. */
export const HOLDS=.0004
/** Share of its speed that slow water loses in a second. */
const ROCKS=.6
/** Steps in which new water finds its level before anybody sees it, how many of them to a picture, and seconds to each. */
const LEVELS=128,AT_ONCE=16,LONG=.1
/** Litres to a unit of what falls back. The graphics card can add up whole numbers only. */
const FALLEN=1e6

/** What the water lies on. All of it is asked in metres east and south. */
export interface Bed {
  /** Height in metres, how fast the ground drinks (0 for stone, 1 for a lawn, and less than 0 where more water comes than falls there) and how fast it falls into a drain. Asked once, as the place comes near. */
  at(p:V2):{height:F;drinks:F;drain:F;/** How much of that height only the water knows. The ground is drawn without its camber, its hollows and its kerbs, so what flies starts and lands that much lower. */unseen:F}
  /** Metres of water that stand there after a long rain, for a place that just came near. */
  start(p:V2):F
}
/** A tyre or a flange on the ground: where it is, which way it rolls, half its width, and metres a second. */
export interface Wheel {id:string|number;x:number;z:number;tx:number;tz:number;half:number;speed:number;/** Which side is outside: 1 for its right. */out:number}

export interface Grids {/** Cells to a side and metres to a cell. */side:number;cell:number;fine?:{side:number;cell:number}}
export const GRIDS:Grids={side:256,cell:.15,fine:{side:512,cell:.02}}

/** A square of cells that travels with the eye. */
function travelling(side:number,cell:number){
  const corner=pair(),before=pair(1e6,1e6),wrap=(c:V2)=>c.sub(floor(c.div(side)).mul(side))
  const index=(c:V2)=>{const w=wrap(c).toVar();return int(w.x.add(w.y.mul(side)).add(.5))}
  return {side,cell,corner,before,index,
    /** The cell that this thread works on. */
    here:()=>{const own=vec2(float(instanceIndex.mod(uint(side))),float(instanceIndex.div(uint(side)))).toVar();return corner.add(wrap(own.sub(corner))).toVar()},
    /** Whether the last step knew a cell. */
    known:(c:V2)=>{const old=c.sub(before).toVar();return step(0,min(old.x,old.y)).mul(step(max(old.x,old.y),side-.5))},
    /** 1 inside, going to 0 over the last `soft` metres. */
    inside:(p:V2,soft:number)=>{const off=abs(p.div(cell).sub(corner).sub(side/2)).toVar();return smoothstep(side/2-soft/cell-1,side/2-2,max(off.x,off.y)).oneMinus()},
    move(x:number,z:number){corner.value.set(Math.floor(x/cell)-side/2,Math.floor(z/cell)-side/2)}
  }
}
const hash=(p:V2)=>fract(sin(dot(p,vec2(127.1,311.7))).mul(43758.5453)) as F

/** Metres that no wheel rolls from one picture to the next. */
const LEAP=6
/** A wheel keeps its place in the list for as long as it is near, as what it throws hangs together from step to step. The last number of `shapes` is 1 until
 * the first step of a wheel in its seat has run. */
export function createSeats(places:readonly Vector4[],shapes:readonly Vector4[]){
  const seats:(string|number|undefined)[]=places.map(()=>undefined)
  for(const shape of shapes)shape.w=0
  return {
    seat(rolling:readonly Wheel[]){
      const near=rolling.slice(0,seats.length),ids=new Set(near.map(w=>w.id))
      for(let i=0;i<seats.length;i++)if(seats[i]===undefined||!ids.has(seats[i]!)){seats[i]=undefined;shapes[i].y=0}
      for(const w of near){
        let i=seats.indexOf(w.id),fresh=i<0||Math.hypot(places[i].x-w.x,places[i].y-w.z)>LEAP
        if(i<0){i=seats.indexOf(undefined);seats[i]=w.id}
        else fresh||=shapes[i].w>0
        places[i].set(w.x,w.z,w.tx,w.tz)
        shapes[i].set(w.half,w.speed,w.out,fresh?1:0)
      }
    },
    /** A step has run with every wheel where it is. */
    ran(){for(const shape of shapes)shape.w=0}
  }
}

export function createField(display:Display,bed:Bed,grids:Grids=GRIDS){
  const {side,cell}=grids,wide=travelling(side,cell),count=side*side
  // Depth, metres a second across the east and the south side of a cell, and how much it foams.
  const state=[instancedArray(count,'vec4'),instancedArray(count,'vec4')],ground=instancedArray(count,'vec4'),fallen=instancedArray(count,'uint').toAtomic()
  const rain=number(),dries=number(),stale=number(1),fresh=number(1),beat=number(),tick=number(BEAT),film=number(HOLDS)
  const places=Array.from({length:WHEELS},()=>new Vector4()),shapes=Array.from({length:WHEELS},()=>new Vector4()),at=listed(places),form=listed(shapes),late=number()
  const look=(from:typeof state[number],c:V2)=>from.element(wide.index(c)) as unknown as V4
  const smooth=(from:typeof state[number],p:V2)=>{
    const q=p.div(cell).sub(.5).toVar(),base=floor(q).toVar(),f=q.sub(base).toVar(),one=(x:number,y:number)=>look(from,base.add(vec2(x,y)))
    return mix(mix(one(0,0),one(1,0),f.x),mix(one(0,1),one(1,1),f.x),f.y) as unknown as V4
  }
  /** How a place lies to the way of a wheel in this step: metres from the line it rolled along, to its right, and whether it was passed. */
  const passed=(p:V2,i:I)=>{
    const spot=at.element(i).toVar(),shape=form.element(i).toVar(),speed=shape.y,long=speed.mul(BEAT).toVar()
    const off=p.sub(spot.xy).add(spot.zw.mul(speed.mul(late))).toVar(),along=dot(off,spot.zw).toVar(),aside=off.y.mul(spot.z).sub(off.x.mul(spot.w)).toVar()
    return {spot,shape,speed,along,aside,beyond:max(max(along,along.negate().sub(long)),0).toVar()}
  }
  const lay=Fn(()=>{
    const c=wide.here(),new_=wide.known(c).oneMinus().max(fresh).toVar(),i=wide.index(c).toVar()
    If(new_.add(stale).greaterThan(.5),()=>{
      const p=c.add(.5).mul(cell).toVar(),{height,drinks,drain,unseen}=bed.at(p)
      ground.element(i).assign(vec4(height,drinks,drain,unseen))
      If(new_.greaterThan(.5),()=>{
        const stands=vec4(bed.start(p),0,0,0).toVar()
        for(const s of state)s.element(i).assign(stands)
        atomicStore(fallen.element(i),uint(0))
      })
    })
  })().compute(count)
  lay.setName('Bed of the water')
  /** Water speeds up downhill and drags on the ground. */
  const flowing=(from:typeof state[number],to:typeof state[number])=>{
    const node=Fn(()=>{
      const c=wide.here(),i=wide.index(c).toVar(),p=c.add(.5).mul(cell).toVar(),own=from.element(i).toVar() as unknown as V4,b=ground.element(i).toVar()
      const level=own.x.add(b.x).toVar(),out:F[]=[]
      for(const [n,off] of [[0,vec2(1,0)],[1,vec2(0,1)]] as const){
        const next=c.add(off).toVar(),other=look(from,next).toVar(),there=ground.element(wide.index(next)).x.toVar()
        // The flow of a place comes from upstream, so an eddy travels with the water.
        const face=p.add(off.mul(cell*.5)).toVar(),mine=n?own.z:own.y,cross=n?own.y.add(other.y).add(look(from,c.add(vec2(-1,0))).y).add(look(from,next.add(vec2(-1,0))).y).mul(.25):own.z.add(other.z).add(look(from,c.add(vec2(0,-1))).z).add(look(from,next.add(vec2(0,-1))).z).mul(.25)
        const way=(n?vec2(cross,mine):vec2(mine,cross)).toVar(),back=smooth(from,face.sub(way.mul(tick)).sub(off.mul(cell*.5))),was=n?back.z:back.y
        const drop=level.sub(other.x.add(there)).toVar(),deep=max(level,other.x.add(there)).sub(max(b.x,there)).toVar()
        const v=was.add(drop.mul(tick).mul(GRAVITY/cell)).toVar()
        // The thinner the film, the more it sticks.
        // What only rocks to and fro comes to rest, or the outline of a puddle would creep for a minute. The stream along a kerb is driven all the time and stays free of that.
        const drag=float(.004).mul(abs(v)).div(max(deep,1e-4)).add(float(2.2e-6).div(max(deep.mul(deep),1e-8))).add(exp(v.div(.12).pow2().negate()).mul(step(0,b.y)).mul(ROCKS)).mul(tick)
        const last=next.sub(wide.corner)
        out.push(select(deep.greaterThan(HOLDS).and(max(last.x,last.y).lessThan(side-.5)),v.div(drag.add(1)),0).toVar())
      }
      // A wheel shoves the water aside, and drags some along.
      const push=vec2(out[0],out[1]).toVar()
      Loop(WHEELS,({i:w}:{i:I})=>{
        If(form.element(w).y.greaterThan(.2),()=>{
          const {spot,shape,speed,aside,beyond}=passed(p,w),far=abs(aside).sub(shape.x).toVar(),near=exp(max(far,0).div(cell*.9).pow2().negate()).mul(exp(beyond.div(cell*.7).pow2().negate())).toVar()
          If(near.greaterThan(.02),()=>{
            const right=vec2(spot.w.negate(),spot.z).mul(clamp(aside.div(shape.x.max(.05)),-1,1)),gone=right.mul(speed.mul(.42).min(cell*13)).add(spot.zw.mul(speed.mul(.1)))
            push.assign(mix(push,gone,near.mul(smoothstep(.3,2,speed)).mul(.85)))
          })
        })
      })
      // No side may take more than a fifth of a cell in a step. So no cell ever gives away more than it has.
      push.assign(clamp(push,float(-cell*.2).div(tick),float(cell*.2).div(tick)))
      to.element(i).assign(vec4(own.x,push,own.w))
    })().compute(count)
    node.setName('Flow of the water')
    return node
  }
  /** And lies where it has come to. What a cell gives its neighbour gets, so none is lost. */
  const settling=(from:typeof state[number],to:typeof state[number])=>{
    const node=Fn(()=>{
      const c=wide.here(),i=wide.index(c).toVar(),p=c.add(.5).mul(cell).toVar(),own=from.element(i).toVar() as unknown as V4,b=ground.element(i).toVar(),edge=wide.known(c)
      const west=look(from,c.add(vec2(-1,0))).toVar(),north=look(from,c.add(vec2(0,-1))).toVar(),east=look(from,c.add(vec2(1,0))).x,south=look(from,c.add(vec2(0,1))).x
      const free=(h:F)=>max(h.sub(HOLDS*.5),0),carried=(v:F,here:F,next:F)=>select(v.greaterThan(0),free(here),free(next)).mul(v)
      const gives=carried(own.y,own.x,east).sub(carried(west.y,west.x,own.x)).add(carried(own.z,own.x,south)).sub(carried(north.z,north.x,own.x)).toVar()
      const h=own.x.sub(gives.mul(tick).div(cell)).toVar(),back=float(atomicLoad(fallen.element(i))).div(FALLEN).toVar()
      h.addAssign(back.add(rain.mul(b.y.oneMinus()).mul(tick)))
      // Wheels lift what they do not shove. The drops carry it off, and bring it back where they come down.
      const lifted=float(0).toVar(),tossed=float(0).toVar()
      Loop(WHEELS,({i:w}:{i:I})=>{
        If(form.element(w).y.greaterThan(.2),()=>{
          const {shape,speed,aside,beyond}=passed(p,w),on=smoothstep(shape.x.add(cell*.5),shape.x.sub(cell*.3),abs(aside)).mul(exp(beyond.div(cell*.6).pow2().negate())).toVar(),hard=smoothstep(1,12,speed).toVar()
          lifted.assign(max(lifted,on.mul(hard).mul(.8)))
          tossed.assign(max(tossed,exp(max(abs(aside).sub(shape.x),0).div(.16).pow2().negate()).mul(exp(beyond.div(cell).pow2().negate())).mul(hard)))
        })
      })
      const deep=max(h.sub(HOLDS),0).toVar()
      h.subAssign(deep.mul(lifted))
      // They press the film out of the grain too. As long as it rains, that closes again within seconds.
      h.subAssign(min(h,HOLDS).mul(lifted).mul(.8))
      h.addAssign(max(film.sub(h),0).mul(b.y.oneMinus().min(1)).mul(rain.mul(6e4*BEAT).min(.05)))
      // A drain takes it as fast as it comes. Grass drinks, and stone dries, the thinnest film last.
      h.mulAssign(exp(b.z.mul(-BEAT)))
      h.subAssign(max(b.y.mul(2e-3*BEAT),dries.mul(BEAT)).mul(smoothstep(HOLDS*.5,HOLDS*1.5,h).mul(.9).add(.1)))
      const speed=length(vec2(own.y,own.z)).toVar(),foam=max(own.w.mul(Math.exp(-BEAT*1.6)),tossed.mul(smoothstep(.001,.006,h.add(deep)))).toVar()
      foam.assign(max(foam,smoothstep(.55,1.4,speed).mul(smoothstep(.001,.004,h)).mul(.8)))
      atomicStore(fallen.element(i),uint(0))
      to.element(i).assign(vec4(clamp(h,0,.5),own.y.mul(edge),own.z.mul(edge),foam))
    })().compute(count)
    node.setName('Depth of the water')
    return node
  }
  // Two halves of a step end where they began, so whoever reads finds the water always in the same place.
  const [now,then]=state,flow=flowing(now,then),settle=settling(then,now)

  const fine=grids.fine&&(()=>{
    const {side,cell}=grids.fine,near=travelling(side,cell),total=side*side,held=[instancedArray(total,'vec2'),instancedArray(total,'vec2')],drops=number(),PATCH=8
    const read=(from:typeof held[number],c:V2)=>from.element(near.index(c)) as unknown as V2
    /** Metres of a wave, for the drops that fall and the wheels that pass. */
    const stirred=(p:V2,c:V2)=>{
      const sum=float(0).toVar()
      If(drops.greaterThan(0),()=>{
        // One drop at most in a square of some cells at a time. Where in it, and how large, is another lot.
        const block=floor(c.div(PATCH)).toVar(),n=block.sub(floor(block.div(389)).mul(389)).toVar(),lot=hash(n.mul(vec2(1.37,1.91)).add(vec2(beat.mul(.6180),beat.mul(.4142)).fract().mul(173))).toVar()
        If(lot.lessThan(drops),()=>{
          const pick=lot.div(drops).toVar(),at=block.add(.5).mul(PATCH).add(vec2(pick.sub(.5),pick.mul(17.31).fract().sub(.5)).mul(PATCH*.6)),off=length(c.sub(at)).div(pick.mul(7.77).fract().mul(1.1).add(1.1)).toVar()
          sum.subAssign(exp(off.mul(off).negate()).mul(off.mul(off).oneMinus()).mul(pick.mul(7.77).fract().mul(.004).add(.0022)))
        })
      })
      Loop(WHEELS,({i:w}:{i:I})=>{
        If(form.element(w).y.greaterThan(.2),()=>{
          const {shape,speed,aside,beyond}=passed(p,w),out=abs(aside).sub(shape.x),ridge=exp(out.sub(.04).div(.035).pow2().negate()).mul(1.3).sub(exp(max(out,0).div(.03).pow2().negate()))
          sum.addAssign(ridge.mul(exp(beyond.div(.05).pow2().negate())).mul(smoothstep(0,5,speed)).mul(.0045))
        })
      })
      return sum
    }
    const wave=(from:typeof held[number],to:typeof held[number])=>{
      const node=Fn(()=>{
        const c=near.here(),i=near.index(c).toVar(),p=c.add(.5).mul(cell).toVar(),own=read(from,c).mul(near.known(c)).toVar(),deep=smooth(now,p).x.toVar()
        const one=(x:number,y:number)=>{const at=c.add(vec2(x,y));return read(from,at).x.mul(near.known(at))}
        const around=one(1,0).add(one(-1,0)).add(one(0,1)).add(one(0,-1)).mul(2/3).add(one(1,1).add(one(-1,1)).add(one(1,-1)).add(one(-1,-1)).mul(1/6)).sub(own.x.mul(10/3)).toVar()
        // Short waves run at some 23 cm a second whatever the depth, long ones faster where it is deep. On a film none runs at all.
        const wet=smoothstep(.0008,.003,deep).toVar(),fast=deep.mul(GRAVITY*.35).add(.053).mul(wet).toVar()
        const v=own.y.add(around.mul(fast).mul(BEAT/cell/cell)).add(0).mul(exp(mix(9,1.1,wet).mul(-BEAT))).toVar()
        const a=own.x.add(v.mul(BEAT)).add(stirred(p,c).mul(wet)).mul(mix(.8,.9975,wet)).toVar()
        to.element(i).assign(vec2(clamp(a,deep.mul(-.8).sub(.0002),.03),v))
      })().compute(total)
      node.setName('Waves on the water')
      return node
    }
    const [a,b]=held,nodes=[wave(a,b),wave(b,a)],turn=number()
    const height=(c:V2)=>mix(read(a,c).x,read(b,c).x,turn)
    return {...near,held,drops,nodes,turn,height,
      /** How the waves lean at a place, between the cells. */
      slope(p:V2){
        const q=p.div(cell).sub(.5).toVar(),base=floor(q).toVar(),f=q.sub(base).toVar()
        const at=(x:number,y:number)=>height(base.add(vec2(x,y))).toVar(),g=[-1,0,1,2].map(y=>[-1,0,1,2].map(x=>(x<0||x>1)&&(y<0||y>1)?undefined:at(x,y)))
        const lean=(x:number,y:number)=>vec2(g[y+1][x+2]!.sub(g[y+1][x]!),g[y+2][x+1]!.sub(g[y][x+1]!)).div(2*cell)
        return mix(mix(lean(0,0),lean(1,0),f.x),mix(lean(0,1),lean(1,1),f.x),f.y).mul(near.inside(p,1.2)) as unknown as V2
      }
    }
  })()
  const {seat,ran}=createSeats(places,shapes)
  let left=0,rough=0
  return {
    wide,fine,ground,water:now,fallen,rain,dries,at,form,late,beat,
    /** Depth, flow and foam at a place, between the cells. */
    read:(p:V2)=>smooth(now,p),
    /** The surface of the water around a place: how high it stands above the bed, and how it leans. */
    surface(p:V2){
      const q=p.div(cell).sub(.5).toVar(),base=floor(q).toVar(),f=q.sub(base).toVar()
      const one=(x:number,y:number)=>{const i=wide.index(base.add(vec2(x,y))).toVar(),w=now.element(i).toVar() as unknown as V4;return {w,top:w.x.add(ground.element(i).x).toVar()}}
      const all=[-1,0,1,2].map(y=>[-1,0,1,2].map(x=>one(x,y)))
      // A cubic through sixteen cells, or the squares would show in every mirror.
      const share=(t:F)=>[t.oneMinus().pow3().div(6),t.pow3().mul(.5).sub(t.mul(t)).add(2/3),t.pow3().mul(-.5).add(t.mul(t).mul(.5)).add(t.mul(.5)).add(1/6),t.pow3().div(6)].map(v=>v.toVar())
      const rate=(t:F)=>[t.oneMinus().pow2().mul(-.5),t.mul(t).mul(1.5).sub(t.mul(2)),t.mul(t).mul(-1.5).add(t).add(.5),t.mul(t).mul(.5)].map(v=>v.toVar())
      const [wx,wy,dx,dy]=[share(f.x),share(f.y),rate(f.x),rate(f.y)],w=vec4(0).toVar(),lean=vec2(0).toVar()
      all.forEach((row,y)=>row.forEach(({w:v,top},x)=>{
        w.addAssign(v.mul(wx[x].mul(wy[y])))
        // Where there is no water the bed would lean in its place, and a kerb is a wall.
        lean.addAssign(vec2(dx[x].mul(wy[y]),wx[x].mul(dy[y])).mul(clamp(top.sub(all[1][1].top),-.05,.05)).div(cell))
      }))
      return {water:w,lean}
    },
    /** Water that came down at a place: so many litres. */
    land:(p:V2,litres:F)=>{atomicAdd(fallen.element(wide.index(floor(p.div(cell)))),uint(clamp(litres.div(1000*cell*cell),0,.02).mul(FALLEN)))},
    inside:wide.inside,
    /** The ground has come to be another one. */
    relay(){stale.value=1},
    /** Forget all water. The next step fills the hollows as the bed says. */
    forget(){fresh.value=1;wide.before.value.set(1e6,1e6);fine?.before.value.set(1e6,1e6);left=0;rough=LEVELS},
    /** Goes on by `seconds`. `then` gives what else runs after each step. Returns how many steps that were. */
    update(seconds:number,eye:{x:number;z:number},front:{x:number;z:number},now:{rain:number;dries:number;drops:number;/** How much of the grain of the stone is full. */film?:number},rolling:readonly Wheel[],then:readonly ComputeNode[]=[]){
      left=Math.min(left+Math.max(0,seconds),(MOST+.999)*BEAT)
      const n=Math.floor(left/BEAT+1e-4)
      rain.value=now.rain;dries.value=now.dries;film.value=HOLDS*(now.film??1)
      seat(rolling)
      wide.move(eye.x,eye.z)
      if(stale.value||!wide.before.value.equals(wide.corner.value))display.compute(lay)
      stale.value=fresh.value=0
      if(rough){
        for(const shape of shapes)shape.y=0
        tick.value=LONG
        rain.value=dries.value=0
        for(let i=0;i<AT_ONCE;i++){
          display.compute(flow)
          display.compute(settle)
          wide.before.value.copy(wide.corner.value)
        }
        tick.value=BEAT
        rough-=AT_ONCE
        left=0
        return 0
      }
      if(fine){fine.move(front.x,front.z);fine.drops.value=now.drops*(8*fine.cell)**2*BEAT}
      for(let i=0;i<n;i++){
        left-=BEAT
        late.value=Math.max(0,left)
        beat.value=(beat.value+1)%3600
        display.compute(flow)
        display.compute(settle)
        wide.before.value.copy(wide.corner.value)
        if(fine){
          display.compute(fine.nodes[fine.turn.value])
          fine.turn.value=1-fine.turn.value
          fine.before.value.copy(fine.corner.value)
        }
        for(const node of then)display.compute(node)
      }
      if(n)ran()
      wide.before.value.copy(wide.corner.value)
      return n
    },
    dispose(){for(const node of [lay,flow,settle,...fine?.nodes??[]])node.dispose()}
  }
}
export type Field=ReturnType<typeof createField>
