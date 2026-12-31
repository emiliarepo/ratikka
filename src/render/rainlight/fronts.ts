import {mirroring} from '../gpu/marks.js'
import {Break,Fn,If,Loop,abs,cameraPosition,dot,float,floor,fract,length,max,min,mix,select,sign,sin,smoothstep,texture,vec2,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {initialLevel} from '../levels.js'
import {streetImage} from '../street-sky.js'
import {four} from '../gpu/nodes.js'
import {lying as winter} from '../materials.js'
import {viewing} from './around.js'

type F=Node<'float'>
type V3=Node<'vec3'>
interface Car {
  stock:string
  sections:readonly {length:number;group:{position:{x:number;y:number;z:number};rotation:{y:number}}}[]
}
const cars=[four(),four()],axes=[four(),four()]
/** Use the actual car bodies so a tram turning past a shop stays on its
 * track. The glass on a tram skips this step to avoid showing itself. */
export function passingGlass(player:Car|undefined,traffic:readonly {train:Car;dist:number}[]){
  let first=Infinity,second=Infinity,a=player,b:Car|undefined
  for(const {train,dist} of traffic){
    if(dist>=3600||train.stock.startsWith('sm'))continue
    if(!player&&dist<first){second=first;b=a;first=dist;a=train}
    else if(dist<second){second=dist;b=train}
  }
  for(let i=0;i<2;i++){
    const car=i?b:a
    if(!car){cars[i].value.w=0;continue}
    const start=car.sections[0],end=car.sections[car.sections.length-1]
    const p=start.group.position,q=end.group.position
    const dx=p.x-q.x,dz=p.z-q.z,d=Math.hypot(dx,dz)
    const tx=d?dx/d:Math.sin(start.group.rotation.y),tz=d?dz/d:Math.cos(start.group.rotation.y)
    const half=d*.5+(start.length+end.length)*.25
    cars[i].value.set((p.x+q.x)/2,(p.y+q.y)/2,(p.z+q.z)/2,half)
    axes[i].value.set(tx,tz,car.stock==='sparakoff'?1:0,car.stock==='x34'?1:0)
  }
}

/** March the reflected ray through four-metre cells. Intersect the actual
 * plane inside a cell before laying out bays in world metres. The grid
 * locates the wall but never becomes the coordinate system of its paint. */
const opposite=(vehicles:boolean)=>Fn(([p,r,sky,sun,road,spread]:[V3,V3,V3,V3,V3,F])=>{
  const {map,centre}=streetImage,one=float(1)
  const day=smoothstep(-.13,.14,sun.y).toVar(),dark=one.sub(day)
  const result=mix(road,sky,smoothstep(-.11,.055,r.y)).toVar()
  const range=length(p.sub(cameraPosition)).toVar()
  // On compact steps a distant window is only a few pixels wide. Fade its
  // street detail to the sky before marching cells for another block.
  const limit=initialLevel.compact?68:106
  const worth=range.lessThan(limit).and(r.y.lessThan(.91))
  If(initialLevel.compact?worth:worth.and(viewing.equal(0)),()=>{
    const a=p.xz.sub(centre).div(4).add(48).toVar()
    const way=sign(r.xz).toVar(),stride=float(4).div(max(abs(r.xz),vec2(.0001))).toVar()
    const cell=floor(a).toVar(),next=abs(cell.add(way.mul(.5).add(.5)).sub(a)).mul(stride).toVar()
    const reach=float(72).toVar(),light=vec3(0).toVar()
    const image=vec3(result).toVar()
    Loop(initialLevel.compact?12:17,()=>{
      If(max(abs(cell.x.sub(47.5)),abs(cell.y.sub(47.5))).greaterThan(47.5),()=>{Break()})
      const uv=cell.add(.5).div(vec2(96,288)).toVar()
      const paint=texture(map,uv).level(float(0)).toVar(),code=paint.a.mul(255).toVar()
      If(code.greaterThan(.5),()=>{
        const plane=texture(map,uv.add(vec2(0,2/3))).level(float(0)).mul(255).toVar()
        const corner=cell.sub(48).mul(4).add(centre).toVar()
        If(code.lessThan(251),()=>{
          const n=plane.xy.sub(128).div(127).toVar(),den=dot(n,r.xz).toVar()
          const t=dot(corner.add(2).sub(p.xz),n).add(plane.z.sub(128).div(40)).div(min(den,-.001)).toVar()
          const hit=p.add(r.mul(t)).toVar(),local=abs(hit.xz.sub(corner).sub(2))
          const roof=code.sub(32).mul(.5),height=hit.y.sub(plane.w.sub(32).mul(.5)).toVar()
          If(den.lessThan(-.055).and(t.greaterThan(1)).and(t.lessThan(reach)).and(max(local.x,local.y).lessThan(2.6))
            .and(hit.y.lessThan(roof.add(.18))).and(height.greaterThan(-1)),()=>{
            const east=abs(n.x).greaterThan(abs(n.y))
            const along=select(east,hit.z,hit.x).div(max(abs(n.x),abs(n.y))).toVar()
            // One spacing per plane. A cell at the corner can have paint
            // from both streets, which must never move a window.
            const seed=fract(dot(n,vec2(1.34,2.77)).add(roof.mul(.137))).toVar()
            const pitch=seed.mul(.74).add(2.54)
            const bay=vec2(along.div(pitch),hit.y.sub(roof).div(3.2)).toVar()
            const edge=abs(fract(bay).sub(.5)).toVar(),aa=t.add(range).mul(.00125).add(.012)
            const id=fract(dot(floor(bay),vec2(.618,.377)).add(seed)).toVar()
            const frame=max(edge.x.sub(.208),edge.y.sub(.262)).toVar()
            // In bent paint a whole house can be a few pixels high. Its windows run together there, and never into dots.
            const merged=initialLevel.compact?undefined:smoothstep(.1,.45,t.mul(spread).div(pitch)).toVar()
            const run=(value:F,average:number)=>merged?mix(value,average,merged):value
            const opening=run(one.sub(smoothstep(0,aa,frame)),.22)
            const mullion=one.sub(smoothstep(.011,aa.add(.011),min(edge.x,abs(fract(bay.y).sub(.37)))))
            const glass=run(one.sub(smoothstep(-.037,aa.sub(.037),frame)).mul(one.sub(mullion.mul(.74))),.6)
            const lit=run(smoothstep(.68,.75,id),.28).mul(dark)
            const direct=max(0,dot(n,sun.xz)).mul(day)
            const lintel=one.sub(smoothstep(.08,.38,roof.sub(hit.y))).mul(.42)
            const wall=paint.rgb.pow2().mul(direct.mul(vehicles?2.54:1.34).add(vehicles?.34:.44)).mul(day.mul(.96).add(.04))
              .mul(smoothstep(.1,5,height).mul(.38).add(.62).sub(lintel))
            const curtain=smoothstep(.1,.22,edge.x.add(id.mul(.13))).mul(id)
            const room=sky.mul(vehicles?.069:.14).add(wall.mul(curtain.mul(vehicles?.33:.54))).add(vec3(1,.62,.27).mul(lit).mul(1.65))
            const surround=wall.mul(.64).add(day.mul(.14))
            const face=mix(wall,mix(surround,room,glass),opening)
            image.assign(mix(image,face,one.sub(smoothstep(roof.sub(.14),roof.add(.18),hit.y))))
            reach.assign(t)
            Break()
          })
        }).Else(()=>{
          const base=vec3(corner.x.add(paint.r.mul(4)),paint.b.mul(127.5).sub(16),corner.y.add(paint.g.mul(4)))
          const t=dot(base.xz.sub(p.xz),r.xz).div(max(.01,dot(r.xz,r.xz))).toVar()
          const delta=p.add(r.mul(t)).sub(base).toVar(),side=length(delta.xz).toVar()
          If(t.greaterThan(1).and(t.lessThan(reach)),()=>{
            If(code.lessThan(254.5),()=>{
              light.addAssign(vec3(1,.72,.44).mul(dark).mul(float(.16).div(dot(delta,delta).add(.028))))
            }).Else(()=>{
              const h=plane.x.div(6),y=delta.y.div(h)
              const crown=length(vec2(side.div(h.mul(.26)),y.sub(.68).mul(3)))
              const twig=sin(delta.x.mul(4).add(delta.y.mul(3))).mul(sin(delta.z.mul(7).sub(delta.y.mul(5))))
              const leaf=one.sub(smoothstep(.59,1,crown.add(twig.mul(.24)))).mul(mix(.86,abs(twig).mul(.52),winter))
              const trunk=one.sub(smoothstep(.07,.17,side)).mul(smoothstep(0,.05,y)).mul(one.sub(smoothstep(.44,.69,y)))
              If(max(leaf,trunk).greaterThan(.04),()=>{
                image.assign(mix(image,mix(vec3(.06,.104,.028),vec3(.053,.046,.039),winter).mul(day.add(.05)).mul(twig.mul(.48).add(.91)),max(leaf,trunk)))
                reach.assign(t)
                Break()
              })
            })
          })
        })
      })
      const x=next.x.lessThan(next.y)
      const step=select(x,vec2(1,0),vec2(0,1)).toVar()
      cell.addAssign(way.mul(step))
      next.addAssign(stride.mul(step))
    })
    if(vehicles)for(let i=0;i<cars.length;i++){
      const car=cars[i],axis=axes[i]
      If(car.w.greaterThan(0),()=>{
        const normal=vec2(axis.y.negate(),axis.x),side=dot(car.xz.sub(p.xz),normal),den=dot(r.xz,normal)
        const t=side.mul(sign(den)).sub(1.18).div(max(.001,abs(den))).toVar()
        const q=p.add(r.mul(t)).sub(car.xyz).toVar(),along=dot(q.xz,axis.xy)
        If(t.greaterThan(.3).and(t.lessThan(reach)).and(abs(along).lessThan(car.w)).and(q.y.greaterThan(.25)).and(q.y.lessThan(3.25)),()=>{
          const window=smoothstep(1.1,1.22,q.y).mul(one.sub(smoothstep(2.63,2.77,q.y))).mul(smoothstep(.036,.085,abs(fract(along.mul(.6)).sub(.5))))
          const body=mix(vec3(.016,.16,.098),vec3(.45,.026,.008),axis.z)
          const band=mix(vec3(.89,.64,.12),vec3(.37,.62,.045),axis.w)
          const paint=mix(body,band,smoothstep(2.65,2.92,q.y)).mul(day.add(.09))
          image.assign(mix(paint,sky.mul(.18).add(vec3(.67,.46,.24).mul(dark)),window))
          reach.assign(t)
        })
      })
    }
    result.assign(mix(result,image.add(light),one.sub(smoothstep(initialLevel.compact?41:68,limit,range))))
  })
  return result
})
const seenFrom=(vehicles:boolean)=>{
  const view=opposite(vehicles)
  /** `spread` is how much the ray turns from one pixel to the next, where a surface is bent. */
  return (p:V3,r:V3,sky:V3,sun:V3,road=sky.mul(vec3(.13,.135,.14)),spread:F=float(0))=>{
    const seen=view(p,r,sky,sun,road,spread)
    // No phone follows the light through its pictures, so its shaders stay as short as they were.
    return initialLevel.compact?seen:seen.mul(mirroring)
  }
}
export const houseView=seenFrom(true),vehicleView=seenFrom(false)
