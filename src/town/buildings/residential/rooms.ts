import type {Node} from 'three/webgpu'
import {If,abs,bool,dot,float,floor,fract,length,max,min,mix,normalize,select,sign,smoothstep,step,vec2,vec3} from 'three/tsl'
import {grain,speck} from '../../../render/gpu/grain.js'
import {daylightAt} from '../glass.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
const one=float(1)

/** What burns in a home: a lamp over the table, one in a corner, the white light of a kitchen, a cool one over a desk, a
 * television, or only the hall behind an open door. Every fifth room is dark. */
const TABLE=0,CORNER=1,KITCHEN=2,DESK=3,TELEVISION=4,HALL=5,DARK=6
const pick=(n:F,...of:readonly V3[]):V3=>of.reduceRight((rest,own,i)=>select(n.lessThan(i+.5),own,rest) as unknown as V3)
const from=(n:F,...of:readonly number[]):F=>of.slice(0,-1).reduceRight<F>((rest,own,i)=>select(n.lessThan(i+.5),own,rest),float(of[of.length-1]))
/** The lamp of the room with these dice, its colour and how strong it is. */
export function homeLight(own:V3,office:Node<'bool'>=bool(false)){
  const chance=fract(own.z.mul(37.7)).toVar()
  const kind=select(office,DESK,select(own.z.greaterThan(.62),select(chance.lessThan(.38),TABLE,select(chance.lessThan(.62),CORNER,select(chance.lessThan(.88),KITCHEN,DESK))),
    select(chance.lessThan(.34),DARK,select(chance.lessThan(.48),HALL,select(chance.lessThan(.58),TELEVISION,select(chance.lessThan(.8),CORNER,TABLE)))))).toVar()
  const colour=pick(kind,vec3(1,.6,.29),vec3(1,.5,.2),vec3(1,.82,.6),vec3(.84,.92,1),vec3(.36,.57,1),vec3(1,.64,.35),vec3(1,.6,.3)).toVar()
  return {kind,colour,power:from(kind,1.05,.8,1.1,.9,.42,.4,.012).mul(own.y.mul(.8).add(.45)).toVar()}
}
/** The picture of a television changes, and with it the light in the room: slowly and by little, so that no wall of windows ever flashes. */
const flicker=(time:F,own:F)=>{
  const t=time.mul(.4).add(own.mul(91)).toVar(),at=(n:F)=>speck(vec2(floor(n),own.mul(57)))
  return mix(at(t),at(t.add(1)),smoothstep(.3,1,fract(t))).mul(.5).add(.5)
}

/** How much of the lamp shows through drawn cloth at a place `x` from the middle, in half widths, and `y` above the sill, in heights: a soft pool
 * before the lamp, so that no two curtains are alike. Behind some of them a television moves. */
export function throughCloth(x:F,y:F,own:V3,time:F,office:Node<'bool'>){
  const {kind}=homeLight(own,office),low=from(kind,.8,.42,.85,.6,.3,.5,.5)
  const off=vec2(x.sub(own.x.sub(.5).mul(1.5)).mul(.6),y.sub(low)).toVar(),pool=dot(off,off).mul(9).add(1).reciprocal().mul(1.35).add(.24)
  return select(office,1,pool.mul(select(kind.equal(TELEVISION),flicker(time,own.x),1))) as unknown as F
}

interface Look {
  /** Metres from the middle of the window and above its sill, and the size of the window. */
  at:V2;size:V2
  /** How far the view moves along the wall and up for every metre into the room, towards the camera. */
  slope:V2
  own:V3
  office:Node<'bool'>
  time:F
  /** Metres to a pixel. */
  pixel:F
  /** The way to the sun: along the wall, up, and out of the window. */
  sun:V3
}
/** Metres between the window and the place where a room starts. */
const NICHE=.5
/** The room behind a window with a depth of its own: walls, floor, ceiling and furniture where they truly are, lit by a lamp that hangs
 * or stands somewhere in it. An office has pale walls, desks, and rows of tubes under its ceiling. `sunny` is how many times as much of the sun as
 * of the daylight a place gets where the sun shines on it through the window. */
export function homeRoom({at,size,slope,own,office,time,pixel,sun}:Look){
  const {kind,colour,power}=homeLight(own,office),is=(n:number)=>kind.greaterThan(n-.5).and(kind.lessThan(n+.5))
  const dice=(n:number)=>speck(own.xy.mul(211).add(n)).toVar()
  const a=dice(1),b=dice(2),c=dice(3),d=dice(4)
  const day=vec3(0).toVar(),lamps=vec3(0).toVar()
  // The room, from corner to corner. Every fourth one goes on through the next.
  const low=select(size.y.greaterThan(2.15),float(-.35),float(-.8)).toVar(),high=size.y.add(b.mul(.3).add(.3)).toVar()
  const left=size.x.mul(-.5).sub(a.mul(1.5).add(.3)).toVar(),right=size.x.mul(.5).add(one.sub(a).mul(1.5).add(.3)).toVar()
  const deep=select(c.greaterThan(.74),d.mul(3).add(6),c.mul(2.6).add(2.6)).toVar()
  const ray=vec3(slope.negate(),1).toVar(),start=vec3(at,0),safe=mix(ray,sign(ray).add(vec3(1e-3)).mul(1e-3),step(abs(ray),vec3(1e-3))).toVar()
  const wide=select(ray.x.greaterThan(0),right,left).sub(at.x).div(safe.x).toVar(),tall=select(ray.y.greaterThan(0),high,low).sub(at.y).div(safe.y).toVar()
  const z=min(deep,min(wide,tall)).toVar(),hit=start.add(ray.mul(z)).toVar(),normal=vec3(0,0,-1).toVar(),tone=vec3(0).toVar()
  const paper=select(office,pick(floor(own.x.mul(3.99)),vec3(.68,.68,.65),vec3(.6,.61,.6),vec3(.66,.63,.57),vec3(.47,.52,.54)),
    pick(floor(own.x.mul(5.99)),vec3(.66,.63,.57),vec3(.6,.62,.6),vec3(.42,.5,.42),vec3(.38,.47,.54),vec3(.62,.44,.26),vec3(.6,.4,.36))).toVar(),tubes=float(0).toVar()
  const px=pixel.mul(z.mul(.3).add(1)).toVar(),box=(p:V2,half:V2)=>max(abs(p.x).sub(half.x),abs(p.y).sub(half.y))
  const inside=(gap:F)=>smoothstep(px.negate(),px,gap).oneMinus()
  // Metres along the wall it is on, and above the floor.
  const back=z.equal(deep).toVar(),side=back.not().and(z.equal(wide)).toVar(),run=vec2(select(back,hit.x.sub(left),hit.z),hit.y.sub(low)).toVar()
  const fine=smoothstep(.02,.006,px).toVar(),light=vec3(0).toVar(),door=float(0).toVar()
  If(back.or(side),()=>{
    normal.assign(select(back,vec3(0,0,-1),vec3(sign(ray.x).negate(),0,0)))
    const stripes=step(.5,fract(run.x.mul(6))).mul(.09).mul(step(select(office,2,.6),b)).mul(fine)
    tone.assign(paper.mul(one.sub(stripes)))
    tone.assign(mix(tone,vec3(.7,.68,.63),max(inside(run.y.sub(.12)),inside(abs(run.y.sub(high.sub(low)).add(.06)).sub(.05)))))
    const span=right.sub(left)
    If(back,()=>{
      // A white door with panels, or the bright hall behind it.
      const p=vec2(run.x.sub(span.mul(select(d.lessThan(.5),.2,.8))),run.y).toVar(),frame=inside(box(p.sub(vec2(0,1.03)),vec2(.5,1.09))),leaf=inside(box(p.sub(vec2(0,1)),vec2(.42,1.02)))
      const panel=box(vec2(abs(p.x).sub(.2),abs(p.y.sub(1)).sub(.5)),vec2(.13,.36))
      const wood=vec3(.7,.68,.62).mul(one.sub(inside(abs(panel).sub(.012)).mul(.45)))
      const hall=mix(vec3(.62,.5,.34),vec3(.2,.11,.055),inside(p.y.sub(.35))).mul(mix(1,.45,inside(abs(p.x.sub(.12)).sub(.13)).mul(inside(p.y.sub(1.7)))))
      tone.assign(mix(tone,vec3(.72,.7,.65),frame))
      door.assign(leaf.mul(select(is(HALL),1,0)))
      tone.assign(mix(tone,select(is(HALL),hall,wood),leaf))
    })
    // Books from floor to ceiling on one wall, or pictures, or the cupboards of a kitchen.
    const books=select(side,b.lessThan(select(office,.2,.4)),d.greaterThan(select(office,.8,.62))).and(is(KITCHEN).not()),on=inside(box(vec2(run.x.sub(select(back,span.mul(.5),2)),run.y.sub(1.1)),vec2(.95,1.1)))
    If(books,()=>{
      const row=run.y.mul(3.1),spine=run.x.mul(mix(19,27,speck(vec2(floor(row),b.mul(9))))),dye=speck(vec2(floor(spine),floor(row))),more=speck(vec2(floor(spine),floor(row).add(47)))
      const paint=mix(pick(floor(dye.mul(5.99)),vec3(.4,.1,.06),vec3(.08,.16,.24),vec3(.5,.42,.28),vec3(.12,.22,.13),vec3(.6,.56,.46),vec3(.16,.1,.07)),vec3(.3,.25,.19),fine.mul(-.7).add(.8))
      const there=step(fract(row),more.mul(.3).add(.58)).mul(step(.08,fract(spine))).mul(step(.1,more)).mul(fine.mul(.4).add(.6))
      tone.assign(mix(tone,mix(vec3(.2,.13,.075),paint,there),on))
    }).ElseIf(is(KITCHEN),()=>{
      const over=inside(box(run.sub(vec2(run.x,1.86)),vec2(9,.36))),under=inside(run.y.sub(.9)),seam=inside(abs(fract(run.x.div(.6)).sub(.5)).mul(-.6).add(.294))
      const doors=mix(vec3(.68,.67,.62),vec3(.2,.27,.24),step(.6,a)).mul(one.sub(seam.mul(.6)))
      tone.assign(mix(mix(tone,vec3(.62,.64,.62),inside(abs(run.y.sub(1.2)).sub(.3))),doors,max(over,under)))
      tone.assign(mix(tone,vec3(.13,.09,.06),inside(abs(run.y.sub(.9)).sub(.02))))
    }).Else(()=>{
      const each=floor(run.x.div(.9)),q=vec2(fract(run.x.div(.9)).sub(.5).mul(.9),run.y.sub(1.55)),lot=speck(vec2(each,a.mul(77))),half=vec2(.17,lot.mul(.12).add(.14)),gap=box(q,half)
      const art=mix(pick(floor(lot.mul(3.99)),vec3(.5,.28,.12),vec3(.12,.24,.3),vec3(.56,.5,.38),vec3(.1,.1,.09)),vec3(.6,.55,.42),step(.5,grain(run.mul(9).add(lot.mul(40)))).mul(.7))
      const framed=step(select(office,.9,.45),lot).mul(select(back,one.sub(step(abs(run.x.sub(span.mul(select(d.lessThan(.5),.2,.8)))),.8)),1))
      tone.assign(mix(tone,mix(vec3(.09,.065,.04),art,inside(gap.add(.022))),inside(gap).mul(framed)))
    })
  }).Else(()=>{
    const floorboards=ray.y.lessThan(0)
    normal.assign(vec3(0,select(floorboards,1,-1),0))
    const board=vec2(hit.x.mul(9),hit.z.mul(.8).add(speck(vec2(floor(hit.x.mul(9)),3)))),oak=mix(vec3(.3,.17,.08),vec3(.2,.11,.055),speck(floor(board))).mul(one.sub(inside(abs(fract(board.x).sub(.5)).mul(-1).add(.46).div(9)).mul(.4)))
    const rug=inside(box(vec2(hit.x.sub(left.add(right).mul(.5)),hit.z.sub(deep.mul(.5))),vec2(.95,deep.mul(.28))))
    tone.assign(select(floorboards,select(office,vec3(.15,.16,.17),mix(oak,mix(vec3(.34,.09,.06),vec3(.22,.24,.27),step(.5,b)),rug.mul(step(.35,d)))),vec3(.76,.74,.69)))
    const row=abs(abs(hit.x.sub(left.add(right).mul(.5))).sub(.75)),along=abs(fract(hit.z.div(1.7)).sub(.5)).mul(1.7)
    tubes.assign(inside(max(row.sub(.07),along.sub(.62))).mul(select(office.and(floorboards.not()),1,0)))
  })

  // Furniture stands in the room as boxes, so it moves against the walls as somebody walks by.
  const solid=(low:V3,high:V3,paint:V3)=>{
    const one=low.sub(start).div(safe).toVar(),two=high.sub(start).div(safe).toVar(),near=min(one,two).toVar(),far=max(one,two)
    const enters=max(max(near.x,near.y),near.z).toVar(),leaves=min(min(far.x,far.y),far.z)
    If(enters.lessThan(leaves).and(enters.greaterThan(0)).and(enters.lessThan(z)),()=>{
      z.assign(enters)
      hit.assign(start.add(ray.mul(enters)))
      normal.assign(select(near.x.equal(enters),vec3(sign(ray.x).negate(),0,0),select(near.y.equal(enters),vec3(0,sign(ray.y).negate(),0),vec3(0,0,-1))))
      tone.assign(paint)
      door.assign(0)
      tubes.assign(0)
    })
  }
  const middle=vec3(left.add(right).mul(.5).add(a.sub(.5)),low,deep.mul(.55)).toVar(),timber=mix(vec3(.24,.13,.06),vec3(.5,.46,.38),step(.6,c))
  const cloth=pick(floor(d.mul(4.99)),vec3(.32,.33,.32),vec3(.13,.21,.25),vec3(.42,.2,.09),vec3(.2,.26,.15),vec3(.5,.45,.36)).toVar()
  const put=(x:number,y:number,far:number,w:number,h:number,long:number,paint:V3)=>solid(middle.add(vec3(x-w/2,y,far-long/2)),middle.add(vec3(x+w/2,y+h,far+long/2)),paint)
  If(office,()=>{
    const pale=vec3(.56,.52,.45),dark=vec3(.03,.032,.035)
    put(0,.7,0,1.6,.04,.8,pale);put(-.75,0,0,.05,.7,.7,dark);put(.75,0,0,.05,.7,.7,dark)
    put(-.3,.84,-.1,.56,.33,.03,dark);put(.35,.84,-.1,.56,.33,.03,dark)
    put(.05,.42,.62,.5,.08,.48,cloth);put(.05,.5,.86,.46,.55,.06,cloth)
  }).ElseIf(is(TABLE).or(is(KITCHEN)),()=>{
    put(0,.71,0,1.5,.04,.85,timber)
    put(-.62,0,.3,.06,.71,.06,timber);put(.62,0,-.3,.06,.71,.06,timber)
    put(-.45,.42,-.55,.42,.05,.4,timber.mul(.7));put(-.45,.47,-.36,.42,.44,.03,timber.mul(.7))
    put(.4,.42,.6,.42,.05,.4,timber.mul(.7));put(.4,.47,.8,.42,.44,.03,timber.mul(.7))
    put(.15,.75,0,.2,.22,.16,vec3(.16,.3,.34))
  }).Else(()=>{
    put(0,0,0,1.9,.42,.86,cloth);put(0,.42,.36,1.9,.42,.16,cloth.mul(.9))
    put(-.9,.42,0,.16,.2,.86,cloth.mul(.9));put(.9,.42,0,.16,.2,.86,cloth.mul(.9))
    put(-.45,.44,.2,.4,.34,.13,vec3(.58,.42,.18))
  })
  // A wardrobe or a chest of drawers in a corner.
  const cupboard=vec3(select(a.lessThan(.5),right.sub(.62),left),low,deep.sub(1.25)).toVar()
  solid(cupboard,cupboard.add(vec3(.62,select(b.lessThan(.5),float(1.95),float(.95)),1.1)),timber.mul(1.1))

  // The lamp. What it lights falls off with the square of the way to it. A paper globe hangs so near the window that the street sees it
  // even on the upper floors, where the rest of the room is little more than its ceiling.
  const globe=is(KITCHEN).or(is(TABLE).and(b.greaterThan(.45))).toVar(),GLOBE=.19
  const lamp=select(globe,vec3(middle.x,high.sub(.44),min(middle.z,1.4)),select(is(TABLE),middle.add(vec3(0,1.62,0)),select(is(CORNER),vec3(select(a.lessThan(.5),left.add(.42),right.sub(.42)),low.add(1.42),deep.mul(.72)),
    select(is(TELEVISION),middle.add(vec3(0,.75,-1.05)),select(is(HALL),vec3(mix(left,right,select(d.lessThan(.5),.2,.8)),low.add(1.5),deep.sub(.25)),vec3(middle.x,high.sub(.16),middle.z)))))).toVar()
  const way=lamp.sub(hit).toVar(),far=length(way).toVar(),facing=dot(normal,normalize(way)).toVar()
  const falls=max(0,facing).mul(1.9).add(.22).div(far.mul(far).mul(.55).add(.5)).toVar()
  // Light bounces, and corners stay darker.
  const inner=min(min(hit.x.sub(left),right.sub(hit.x)),min(min(hit.y.sub(low),high.sub(hit.y)),deep.sub(hit.z))),second=inner.max(0),corner=mix(.62,1,smoothstep(0,.4,second.add(normal.abs().dot(vec3(.2)))))
  // The film gives way where a wall is close to the bulb, as the eye does.
  light.assign(vec3(falls.div(falls.mul(.42).add(1)).add(.13).mul(corner)))
  const strong=power.mul(select(is(TELEVISION),flicker(time,own.x),1)).toVar()
  lamps.assign(tone.mul(light).mul(colour).mul(strong).mul(1.9))
  lamps.addAssign(tone.mul(colour).mul(door).mul(2.2))
  lamps.addAssign(colour.mul(tubes).mul(strong).mul(3))
  const given=daylightAt(z.mul(.8).add(.35)).mul(corner).toVar(),out=max(sun.z,.05).toVar()
  day.assign(tone.mul(given))
  // The sun lies on whatever it reaches through the opening, through two panes. Its edge is as wide as the sun is large.
  const path=hit.z.add(NICHE).div(out).toVar(),entry=hit.xy.add(sun.xy.mul(path)).sub(vec2(0,size.y.mul(.5))),edge=px.add(path.mul(.005)).toVar()
  const open=smoothstep(edge.negate(),edge,box(entry,size.mul(.5))).oneMinus()
  const sunny=max(0,dot(normal,vec3(sun.xy,sun.z.negate()))).mul(open).mul(.7).div(out.mul(given)).toVar()
  // The shade itself, and its glow on the glass.
  If(globe,()=>{
    const to=lamp.sub(start).toVar(),t=dot(to,ray).div(dot(ray,ray)).toVar(),off=start.add(ray.mul(t)).sub(lamp).toVar(),gap=length(off).toVar()
    const seen=inside(gap.sub(GLOBE)).mul(step(t,z)),cord=inside(box(off.sub(vec3(0,GLOBE+.13,0)).xy,vec2(.005,.13))).mul(step(t,z))
    lamps.assign(mix(mix(lamps,vec3(.03),cord.mul(.8)),colour.mul(mix(3.4,1.9,smoothstep(0,GLOBE,gap))).mul(power),seen))
    day.assign(mix(day,vec3(.3,.29,.27).mul(daylightAt(t)),seen))
  }).ElseIf(kind.lessThan(CORNER+.5),()=>{
    const t=lamp.z.toVar(),p=start.add(ray.mul(t)).sub(lamp).toVar(),shade=select(is(TABLE),box(p.xy,vec2(p.y.mul(-.55).add(.15),.12)),box(p.xy,vec2(p.y.mul(-.3).add(.15),.15)))
    const seen=inside(shade).mul(step(t,z.add(.2))),stem=select(is(TABLE),inside(box(p.xy.sub(vec2(0,.9)),vec2(.006,.8))),inside(box(p.xy.add(vec2(0,.8)),vec2(.012,.66)))).mul(step(t,z))
    lamps.assign(mix(mix(lamps,vec3(.02),stem.mul(.8)),colour.mul(mix(2.6,1.5,smoothstep(-.12,.12,p.y))),seen))
    day.assign(mix(day,vec3(.05,.045,.04),seen))
  })
  // The screen, turned half to the street.
  If(is(TELEVISION),()=>{
    const t=lamp.z.sub(.1).toVar(),p=start.add(ray.mul(t)).sub(lamp).toVar(),screen=box(p.xy,vec2(.56,.32))
    const seen=inside(screen).mul(step(t,z)),q=p.xy.mul(3).add(vec2(floor(time.mul(.9)).mul(7),0))
    const picture=mix(vec3(.1,.3,.9),vec3(.95,.75,.6),grain(q)).mul(grain(q.mul(2.3).add(9)).add(.35))
    lamps.assign(mix(lamps,picture.mul(1.5),seen.mul(inside(screen.add(.02)))))
    day.assign(mix(day,vec3(.004),seen))
  })
  return {day,lamps,sunny}
}
