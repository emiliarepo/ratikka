import {Color,DoubleSide,MeshBasicMaterial,Vector3,type Texture} from 'three'
import {Fn,If,abs,attribute,dot,exp,float,floor,fract,fwidth,length,materialColor,max,min,mix,normalize,normalWorldGeometry,select,sign,smoothstep,step,varying,vec2,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {dress,ink} from '../../render/dress.js'
import {grain,speck} from '../../render/gpu/grain.js'
import {ownNumber,ownTriple} from '../../render/gpu/nodes.js'
import {dayUnder,facing,glancing,lampRow,nestled,reaching,roomEnds,roomShell,toDoor,toEntry} from './daylit.js'
import {cover,leather,piping} from './fabric.js'
import {sight} from './glass.js'
import {carriedIn,handled,satOn,trodden,whose} from './lived.js'
import {alongTrack,openHere} from './mouth.js'
import {clearance,leaving,paneAt,sunBeam} from './sunlight.js'
import {brushing,inCar,moulding,pixel,scratched,scratches,scuffs,tread} from './wear.js'

/* The saloon of a train on Ultra. Its lamps are lit all day, its walls and ceilings are lacquered, and a car is long enough to show the end of its light. */

type F=Node<'float'>
type V3=Node<'vec3'>
/** What a face is made of. A lamp cover gives light of its own, and a screen or a sign is only black glass. */
export const LAMP=1,CLOTH=2,SHELL=3,STEEL=4,LINING=5
/** What one kind of train has of its own. */
export interface Fit {
  /** The colours of the seats, the walls and the ceiling as smooth things mirror them, and of the light. */
  seat:number;wall:number;ceiling:number;lamp:number
  /** Metres from one lamp to the next. */
  pitch:number
  /** How bright the lamps are, how much the ceiling mirrors, and how much the walls do. */
  power:number;lacquer:number;gloss:number
  /** Width of the grooves that run along the aisle, and half the width of the aisle. 0 without grooves. */
  groove:number;aisle:number
  /** 1 for a ceiling full of small holes, and 2 where the floor climbs in steps. */
  holes:number
}
export interface Own {fit:Fit;tints:Record<'seat'|'wall'|'ceiling'|'lamp',Vector3>;shine:Vector3;floor:Vector3}
const triple=(hex:number)=>new Vector3(...new Color(hex).toArray())
const seatInk=ownTriple<Own>(m=>m.tints.seat),wallInk=ownTriple<Own>(m=>m.tints.wall),ceilingInk=ownTriple<Own>(m=>m.tints.ceiling),lampInk=ownTriple<Own>(m=>m.tints.lamp)
const shine=ownTriple<Own>(m=>m.shine),flooring=ownTriple<Own>(m=>m.floor),pitch=ownNumber<Own>(m=>m.fit.pitch)
const one=float(1),p=inCar,grey=(c:V3)=>dot(c,vec3(.2126,.7152,.0722))
const code=varying(attribute<'float'>('surfaceId','float'))
/** What every nook gets from the lamps, and from the day. */
const AMID=.1,AMID_BY_DAY=.02
// Snow outside throws so much light in that an eye would close before it.
const daytime=(()=>{
  const all=dayUnder(openHere).toVar(),strong=grey(all).toVar()
  return all.mul(min(1,min(strong,.68).add(strong.sub(.68).max(0).mul(.24)).div(strong.max(.001)))).toVar()
})()
/** How dark it is outside, from 0 to 1. The lamps do not change, but an eye that sees the day sees them weaker. */
const dark=smoothstep(.12,.95,grey(daytime)).oneMinus().toVar()

/** One tube in fourteen has aged and is a little yellower than the others. 1 for such a one. */
const aged=(at:V3)=>{
  const n=at.z.div(pitch).toVar(),own=speck(vec2(floor(n).add(whose),sign(at.x).mul(3).add(11))),off=abs(fract(n).sub(.5)).mul(2)
  return step(.928,own).mul(one.sub(off.pow(6)))
}
const YELLOW=vec3(1.02,.87,.6)
/** A lamp of the bore goes by outside: its light sweeps over the room from the side where it stands, and is gone before the next one comes. */
const passing=Fn(()=>{
  const bay=alongTrack.div(18).add(.5).floor(),from=alongTrack.sub(bay.mul(18)),side=bay.mod(2).mul(2).oneMinus()
  return vec3(1,.8,.52).mul(exp(from.mul(from).mul(-.075))).mul(smoothstep(-1.5,1.5,side.mul(p.x)).mul(.85).add(.15)).mul(openHere.oneMinus()).mul(1.15)
})().toVar()
const lampLight=(at:V3)=>vec3(lampInk).mul(mix(vec3(1),YELLOW,aged(at).mul(.62))).mul(shine.x).mul(mix(.8,1,dark))
/** An eye in the room takes its white from the walls and not from the sunny street, so by day the sky in the windows counts for more and is cooler. */
const OPEN_SKY=mix(vec3(1.4,1.55,1.85),vec3(1),dark)
/** The light at a place on a face that looks along `n`. */
const lightAt=(at:V3,n:V3)=>{
  const all=reaching(at,n).toVar()
  return all.rgb.add(AMID_BY_DAY).mul(daytime.mul(OPEN_SKY).add(passing)).add(lampLight(at).mul(all.w.add(AMID)))
}
/** What a ray meets in the room: the panes, the lamps, the walls, the seats as one bank with the doors left free, and the floor. */
const met=(from:V3,towards:V3,rough:F|number)=>Fn(()=>{
  const way=towards.add(step(vec3(0),towards).mul(2).sub(1).mul(1e-4)).toVar(),out=vec3(0).toVar()
  const side=roomShell.x.sub(from.x.mul(sign(way.x))).div(abs(way.x)).max(0).toVar()
  const end=select(way.y.greaterThan(0),roomShell.y,roomShell.z).sub(from.y).div(way.y).max(0).toVar(),far=min(min(side,end),24).toVar()
  const at=from.add(way.mul(far)).toVar(),soft=far.mul(rough).add(pixel).add(.003).toVar()
  const high=from.y.add(way.y.mul(side)),wall=smoothstep(soft.negate(),soft,select(way.y.greaterThan(0),roomShell.y.sub(high),high.sub(roomShell.z))).toVar()
  If(wall.greaterThan(.001),()=>{
    const leaves=leaving(from,way,roomShell.x).toVar(),open=smoothstep(soft.negate(),soft,clearance(leaves,paneAt(leaves,way)))
    const panel=vec3(wallInk).mul(lightAt(at,vec3(sign(way.x).negate(),0,0)))
    out.assign(mix(panel,daytime.mul(.3).mul(mix(.55,1.15,smoothstep(-.12,.3,way.y))).add(passing.mul(.12)).add(.004),open).mul(wall))
  })
  If(wall.lessThan(.999),()=>{
    If(way.y.greaterThan(0),()=>{
      // A tube is much brighter than its picture on a matt panel, so it stays bright when it is spread.
      const off=abs(abs(at.x).sub(lampRow.x)),strip=smoothstep(soft.negate(),soft,lampRow.y.sub(off)).mul(min(1,lampRow.y.mul(1.6).div(soft))),gap=smoothstep(.0,soft.add(.03),abs(fract(at.z.div(pitch)).sub(.5)).oneMinus().sub(.5).mul(pitch))
      out.addAssign(vec3(ceilingInk).mul(lightAt(at,vec3(0,-1,0))).add(lampLight(at).mul(strip).mul(gap.mul(.4).add(.6)).mul(2.6)).mul(wall.oneMinus()))
    }).Else(()=>{out.addAssign(vec3(.05).mul(lightAt(at,vec3(0,1,0))).mul(wall.oneMinus()))})
  })
  // From above, the backs of the seats close up to one red field on each side of the aisle.
  const top=roomShell.z.add(1.02),down=top.sub(from.y).div(way.y).toVar()
  If(from.y.greaterThan(top.add(.1)).and(way.y.lessThan(0)).and(down.lessThan(far)),()=>{
    const q=from.add(way.mul(down)).toVar(),blur=down.mul(rough).add(.14),aside=abs(q.x)
    const there=smoothstep(blur.negate(),blur,aside.sub(.58)).mul(smoothstep(-.1,.1,q.z.sub(roomEnds.x))).mul(smoothstep(.1,1.2,abs(fract(q.z.div(1.66)).sub(.5)).mul(2).add(.45)))
    out.assign(mix(out,vec3(seatInk).mul(lightAt(q,vec3(0,1,0))),there.mul(.7)))
  })
  return out
})()
const looking=normalize(sight),bounced=looking.sub(facing.mul(dot(looking,facing).mul(2)))
const mirrored=(rough:F|number)=>met(p.add(facing.mul(.004)),bounced,rough)

/** Metres from the middle of a seat of the Sm5, and along its cloth. */
const cloth=(sewn?:Node<'vec2'>)=>{
  const at=sewn??vec2(p.x,p.y.add(p.z))
  return cover(at,float(1),pixel).mul(sewn?piping(float(.219).sub(abs(at.x)),at.y,pixel):1)
}
const ROUGH_HOLES=.0085
export const panel=(colour:V3,sewn?:Node<'vec2'>)=>Fn(()=>{
  const rgb=colour.toVar(),close=nestled().toVar(),out=vec3(0).toVar(),near=one.sub(smoothstep(.002,.009,pixel)).toVar()
  // How far a face turns within one pixel. A thin bar mirrors the whole room in each, and a narrow gleam on it would break into beads.
  const bend=length(fwidth(normalWorldGeometry)).clamp(0,1.4).toVar()
  If(code.greaterThan(LAMP-.5).and(code.lessThan(LAMP+.5)),()=>{
    // The cover is brightest under its tube. Dust lies at its ends.
    const off=abs(abs(p.x).sub(lampRow.x)).div(lampRow.y).min(1).toVar(),n=fract(p.z.div(pitch)),end=min(n,n.oneMinus()).mul(pitch)
    const shade=one.sub(off.mul(off).mul(.24)).mul(smoothstep(0,.16,end).mul(.2).add(.8)).mul(one.sub(step(.984,speck(floor(p.xz.mul(90)))).mul(exp(end.mul(-4))).mul(.35)))
    out.assign(vec3(lampInk).mul(mix(vec3(1),YELLOW,aged(p))).mul(shade).mul(mix(1.7,2.1,dark)))
  }).Else(()=>{
    const light=lightAt(p,facing).toVar(),tone=float(1).toVar(),gloss=vec3(0).toVar(),matt=float(1).toVar()
    If(code.lessThan(CLOTH+.5),()=>{
      If(code.greaterThan(CLOTH-.5),()=>{
        const sat=satOn().toVar(),red=step(rgb.g.mul(2.2),rgb.r)
        // The rests for the head are leather cloth.
        tone.assign(mix(cloth(sewn),leather(sewn??p.xy,pixel,.06),red).mul(sat.x))
        gloss.assign(mirrored(.28).mul(mix(glancing(.012,.16),glancing(.045,.5),red)).mul(tone))
      }).Else(()=>{gloss.assign(mirrored(.05).mul(glancing(.04,.7)))})
    }).ElseIf(code.lessThan(SHELL+.5),()=>{
      // Moulded plastic with a hard gloss. Coats have dulled it where they rub, and buckles have scratched it.
      const rubbed=smoothstep(.35,.8,grain(vec2(p.x.add(p.z).mul(4.7),p.y.mul(6.3)).add(whose))).toVar(),worn=smoothstep(.93,1.06,p.y.sub(roomShell.z)).mul(grain(vec2(p.x.mul(41),p.y.mul(63)))).mul(.12)
      tone.assign(moulding.sub(1).mul(.25).add(1))
      rgb.assign(mix(rgb,vec3(grey(rgb)).add(vec3(.16,.09,.06)),worn.add(scratched.mul(.1))))
      gloss.assign(mirrored(rubbed.mul(.07).add(.014)).mul(glancing(.05,.75)).mul(rubbed.mul(-.3).add(1)))
    }).ElseIf(code.lessThan(STEEL+.5),()=>{
      matt.assign(.17)
      const up=bounced.y.max(.03),wide=bend.mul(1.1).add(.09),far=roomShell.y.sub(p.y).div(up).clamp(0,9),off=abs(p.x.add(bounced.x.mul(far))).sub(lampRow.x).div(far.mul(wide).add(lampRow.y))
      const line=lampLight(p).mul(exp(off.mul(off).negate())).mul(smoothstep(bend.mul(-.6).add(.02),bend.mul(.6).add(.3),bounced.y)).mul(.85).div(bend.mul(2.2).add(1))
      gloss.assign(handled(mirrored(bend.mul(.7).add(.3)).add(line),roomShell.z,float(.2)).mul(rgb).mul(brushing.add(scratched.mul(.12))).mul(1.15))
    }).Else(()=>{
      const above=smoothstep(roomShell.y.sub(.12),roomShell.y.sub(.06),p.y).mul(smoothstep(-.6,-.9,facing.y)).toVar(),flat=smoothstep(.8,.95,facing.y).mul(step(p.y,roomShell.z.add(.7))).mul(step(p.y,roomShell.z.add(.06)).add(step(.5,flooring.z)).min(1)).toVar()
      If(flat.greaterThan(.5),()=>{
        const door=toDoor().toVar(),film=trodden(toEntry()).toVar(),brought=carriedIn(door).toVar()
        const aside=abs(p.x),lane=smoothstep(flooring.y.add(.12),flooring.y.mul(.35),aside).toVar()
        tone.assign(mix(1,tread,select(flooring.z.greaterThan(1.5),.3,.55)))
        If(flooring.x.greaterThan(0),()=>{
          const rib=smoothstep(.28,.42,abs(fract(p.x.div(flooring.x)).sub(.5))),inside=smoothstep(flooring.y,flooring.y.sub(.01),aside)
          tone.mulAssign(mix(1,mix(1.25,rib.mul(1.5).add(.55),one.sub(smoothstep(.006,.018,pixel))),inside))
        })
        // Heels leave dark lines, and grit lies at the doors in any weather.
        const heels=scratches(.31,3.1,.0024,.32).mul(one.sub(smoothstep(.003,.011,pixel))),grit=step(.972,speck(floor(p.xz.mul(210)))).mul(exp(door.mul(-1.1))).mul(near)
        tone.mulAssign(heels.mul(-.32).add(1).mul(grain(p.xz.mul(vec2(3.1,1.1)).add(whose)).mul(.22).add(.89)))
        const {x:water,y:salt,z:slush,w:sand}=brought,wet=max(water,film).toVar(),dirt=max(max(salt.mul(.5),slush.mul(.85)),max(sand,grit.mul(.55))).toVar()
        tone.mulAssign(wet.mul(-.5).add(1))
        // Soles have polished the lane down the middle, and it shines far ahead.
        const smooth=mix(lane.mul(.62).add(.38),1,wet),spread=mix(grain(p.xz.mul(vec2(9,3))).mul(.05).add(.11),.05,wet)
        const seen=mirrored(spread).toVar(),low=abs(looking.y).oneMinus().toVar()
        gloss.assign(seen.mul(smooth).mul(mix(glancing(.028,.5),glancing(.05,.95),wet)).add(lampLight(p).mul(lane).mul(low.pow(4)).mul(.34).mul(reaching(p,vec3(0,1,0)).w)))
        gloss.mulAssign(dirt.mul(-.8).add(1))
        rgb.assign(mix(rgb,mix(vec3(.23,.225,.21),vec3(.2,.15,.1),sand.max(grit)),dirt))
      }).ElseIf(above.greaterThan(.5),()=>{
        // Panels with a joint at every second lamp, and dust along the joints.
        const z=abs(fract(p.z.div(pitch.mul(2))).sub(.5)).mul(pitch).mul(2),joint=smoothstep(.0016,.0042,z).oneMinus().mul(.55).add(smoothstep(.003,.05,z).oneMinus().mul(.07)).mul(near)
        const hole=abs(flooring.z.sub(1)).lessThan(.5),dots=one.sub(smoothstep(.0018,.0032,length(fract(p.xz.div(ROUGH_HOLES)).sub(.5).mul(ROUGH_HOLES)))),holed=mix(.8,dots.mul(-.75).add(1),one.sub(smoothstep(.0022,.005,pixel)))
        tone.assign(one.sub(joint).mul(select(hole,holed,1)))
        gloss.assign(mirrored(select(hole,.13,.075)).mul(glancing(.12,.8)).mul(shine.y).mul(tone))
      }).Else(()=>{
        tone.assign(scuffs(roomShell.z,.55).mul(grain(vec2(p.x.add(p.z).mul(2.1),p.y.mul(3.7)).add(whose)).mul(.05).add(.975)))
        const hands=smoothstep(.5,.85,grain(vec2(p.x.add(p.z).mul(15),p.y.mul(13)).add(whose))).mul(smoothstep(.62,.12,abs(p.y.sub(roomShell.z).sub(1.05)))).mul(smoothstep(1.35,.75,toDoor()))
        tone.mulAssign(hands.mul(-.1).add(1))
        // A grille of fine slots runs between the lamps and the coving of the M300.
        const slots=smoothstep(.2,.32,abs(fract(p.x.div(.0117)).sub(.5))).mul(.75).add(.25),grille=step(.836,abs(p.x)).mul(step(abs(p.x),1.049)).mul(step(3.171,p.y)).mul(step(facing.y,-.6)).mul(step(.95,shine.y))
        tone.mulAssign(mix(1,mix(.72,slots,one.sub(smoothstep(.002,.006,pixel))),grille))
        gloss.assign(mirrored(hands.mul(.12).add(.035)).mul(glancing(.045,.7)).mul(shine.z))
      })
    })
    const beams=rgb.mul(tone).mul(sunBeam).mul(mix(1,.4,dark)).toVar(),grime=one.sub(close).mul(grain(vec2(p.x.add(p.z),p.y).mul(vec2(9,13))).mul(.7).add(.3)).mul(.32)
    out.assign(rgb.mul(tone).mul(mix(vec3(1),vec3(.62,.56,.46),grime)).mul(light).mul(close).mul(matt).add(gloss.mul(close.mul(.75).add(.25))).add(beams.div(beams.mul(.3).add(1))))
  })
  return out
})()

const materials=new Map<Fit,Lined>()
export type Lined=MeshBasicMaterial&Own
export const owned=(m:MeshBasicMaterial,fit:Fit):Lined=>Object.assign(m,{fit,tints:{seat:triple(fit.seat),wall:triple(fit.wall),ceiling:triple(fit.ceiling),lamp:triple(fit.lamp)},
  shine:new Vector3(fit.power,fit.lacquer,fit.gloss),floor:new Vector3(fit.groove,fit.aisle,fit.holes)})
const colour=panel(ink)
/** The one material of a saloon. All trains of a kind share it. */
export function lined(fit:Fit){
  let m=materials.get(fit)
  if(!m){
    m=owned(dress(new MeshBasicMaterial({vertexColors:true,side:DoubleSide}),{colorNode:colour}),fit)
    materials.set(fit,m)
  }
  return m
}
/** Paper and film with print on them, in the light of the room. */
export function printed(map:Texture,fit:Fit){
  return owned(dress(new MeshBasicMaterial({map,side:DoubleSide}),{colorNode:(materialColor as unknown as Node<'vec4'>).rgb.mul(lightAt(p,facing)).add(mirrored(.03).mul(glancing(.03,.6)).mul(.6))}),fit)
}

const boards=new Map<Fit,MeshBasicMaterial>()
/** What the batch of a room needs: its material, paper that is lit by the room, and displays that shine on their own. */
export function insides(fit:Fit,map:Texture,print:MeshBasicMaterial){
  let chart=boards.get(fit)
  if(!chart)boards.set(fit,chart=printed(map,fit))
  return {paint:lined(fit),chart,print}
}
