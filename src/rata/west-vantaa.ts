import type {Group} from 'three'
import {orientedLift} from '../metro/access/lift-car.js'
import {xyz,type Batch,type Point} from '../view/mesh.js'
import {accessDeck} from './access.js'
import {islandSigns} from './rail-signs.js'
import type {railLift} from './lift.js'
import type {Myyrmaki} from './myyrmaki.js'

type Position={x:number,y:number,z:number}
type Walk=ReturnType<typeof accessDeck>
const steel=0x46525b,blue=0x1f447c,light=0xfff3ce
// Local north points up the island. The head of the stairs is beyond the
// shared deck so neither a solid platform nor a train bed crosses the flight.
export const islands=[
  {id:'w462175908',other:'w383310868',name:'Louhela',sv:'Klippsta',roof:'bw631363775',
    x:-5097.63,z:-11198.5,y:38.26,street:32.3,dx:-.244,length:89,exit:'Uomatie'},
  {id:'w462307756',other:'w479870594',name:'Martinlaakso',sv:'Mårtensdal',roof:'bw320936466',
    x:-5163.4,z:-11942,y:39.46,street:32.84,dx:.121,length:176,exit:'Bussit · Bussar'}
]

export function westVantaa(ids:Set<string>,my:Myyrmaki|undefined,m:Batch,root:Group,
    level:(x:number,z:number,y:number)=>number,old:Pick<ReturnType<typeof railLift>,'lift'|'contact'|'surface'|'canSave'|'advanceStreetLifts'|'dispose'>|undefined){
  const walks:Walk[]=[],cars:ReturnType<typeof orientedLift>[]=[],roofs:string[]=[]
  const barriers:((x:number,z:number)=>boolean)[]=[],cuts:((x?:number,z?:number,size?:number)=>string)[]=[]
  function lift(center:Point,p:{tx:number,tz:number},bottom:number,name:string,tracks:string,exit:string,sameSide=false){
    const car=orientedLift({cx:0,cz:0,width:.91,depth:1,door:.62,levels:[center[1],bottom],
      upperSide:1,travel:5,glazed:true,name,cab:'Hissi',hint:name,destinations:[tracks,exit],sameSide},
      [center[0],center[2]],[p.tx,p.tz])
    cars.push(car)
    root.add(car.group)
  }
  function link(id:string,a:Point,b:Point,width:number,steps=0){
    walks.push(accessDeck({id,points:[a,b],width,steps,covered:false},m))
  }
  if(my)for(const [wing,track] of [[my.west,1],[my.east,2]] as const){
    const [[a,b],[x,z]]=wing.stairs,len=Math.hypot(a-x,b-z)
    const p={x,y:wing.deck,z,tx:(a-x)/len,tz:(b-z)/len}
    lift(xyz(p,0,0,-2.61),p,wing.center[1],'Myyrmäki · Myrbacka','Raide '+track,'Asematunneli',true)
    link(wing.id,xyz(p,0,0,-.55),xyz(p,-4.4,0,-.55),2.16)
  }
  for(const a of islands){
    if(!ids.has(a.id)||!ids.has(a.other))continue
    roofs.push(a.roof)
    const lou=a.name==='Louhela',accent=lou?0x1397ad:0xdc8356
    const p={x:a.x,y:a.y,z:a.z,tx:a.dx,tz:-Math.sqrt(1-a.dx*a.dx)}
    const at=(r:number,h:number,s:number)=>xyz(p,r,h,s)
    const rise=a.y-a.street,run=14
    const sign=islandSigns(a.name,a.sv,root,m)
    const blocks:[number,number,number,number][]=[]
    const length=a.length
    m.axis(p,0,4.32,(length-16)/2,9.3,.24,length+16,steel)
    for(const side of [-1,1]){
      m.axis(p,side*4.63,4.26,(length-16)/2,.12,.43,length+16,blue)
      m.axis(p,side*3.76,4.16,(length-16)/2,.19,.085,length+16,light)
      for(let j=0;j<9;j++)m.axis(p,side*(.2+j*.37),4.17,(length-16)/2,.32,.075,length+16,lou?0x986942:0x70818a)
    }
    for(let s=5,i=0;s<length-1;s+=8,i++){
      const [x,y,z]=at(0,0,s),h=level(x,z,y)-y
      m.axis(p,0,4.02,s,9.23,.22,.21,steel)
      m.axis(p,0,2+h/2,s,.3,4.1-h,.36,0xb7bcb8)
      m.axis(p,0,h+.1,s,.62,.32,.68,steel)
      blocks.push([0,s,.54,.56])
      if(i%4===0)sign({...p,x,z},4.18)
      if(i%3!==1||s+7>length)continue
      const t=s+4
      for(const j of [-1,1]){
        m.axis(p,0,h+1.16,t+j*1.52,.11,2.4,.11,blue)
        for(let k=0;k<4;k++)m.axis(p,j*(.14+.112*k),h+.46,t,.1,.07,2.76,0xb37e51)
        for(const e of [-1,1])m.axis(p,j*.31,h+.2,t+e,.14,.47,.12,steel)
        m.axis(p,j*.09,h+.76,t,.09,.36,2.76,steel)
      }
      m.axis(p,0,h+1.62,t,.09,1.32,3,blue)
      for(let j=-1;j<=1;j++)m.axis(p,0,h+1.62,t+j*.95,.1,1.15,.88,0xe7e6dc)
      blocks.push([0,t,.8,1.79])
    }
    // Glazed stair hall, twin handrails and a coloured ceramic dado.
    link(a.id,at(0,0,-1),at(0,0,2.5),6.4)
    link(a.id,at(-1.27,-rise,-run),at(-1.27,0,-1),2.55,Math.ceil(rise/.16))
    lift(at(1.48,0,-2.1),p,a.street,a.name+' · '+a.sv,'Raiteet 1–2',a.exit)
    link(a.id,at(1.48,-rise,-3.1),at(1.48,-rise,-16),2.65)
    link(a.id,at(-1.27,-rise,-13.95),at(-1.27,-rise,-16),2.55)
    for(const side of [-1,1]){
      const r=side*2.83
      m.axis(p,r,.45-rise/2,-7.55,.18,rise+1,13.2,0xa4a8a4)
      m.axis(p,r,1.99,-7.55,.11,2.1,13.2,0x628897)
      for(let j=0;j<=8;j++){
        m.axis(p,r,1.96,-1-j*1.64,.19,4.02,.105,steel)
        for(let k=0;k<5;k++)m.axis(p,r,.46,-1.2-j*1.5-k*.29,.21,.86,.27,[blue,accent,0x287a91,0x83b4ad][(j*j+k)%4])
      }
      m.axis(p,r,3.54,-7.55,.22,1.06,13.2,blue)
      m.axis(p,r*.65,3.82,-7.55,.15,.08,13.2,light)
      m.axis(p,r,1.54-rise,-15.86,.24,3.16,.22,steel)
    }
    // The lower cross passage meets both pavements under the railway.
    link(a.id,at(-3,-rise,-16),at(3,-rise,-16),3.7)
    for(const side of [-1,1]){
      const h=(lou?(side<0?32.46:31.76):(side<0?33.42:32.14))-a.y
      link(a.id,at(side*3,-rise,-16),at(side*21,h,-16),3.7)
      for(const end of [-1,1]){
        m.beam(at(side*3,1.7-rise,-16+end*1.96),at(side*17,h+1.7,-16+end*1.96),.22,3.8,0x94918b)
        m.beam(at(side*3,1-rise,-16+end*1.83),at(side*17,h+1,-16+end*1.83),.09,.28,accent)
      }
      m.beam(at(side*3,3.55-rise,-16),at(side*17,h+3.55,-16),4.1,.35,steel)
      m.beam(at(side*3,3.33-rise,-16),at(side*17,h+3.33,-16),.15,.08,light)
    }
    barriers.push((x,z)=>{
      if(Math.abs(z-p.z)>length+25)return false
      const r=(z-p.z)*p.tx-(x-p.x)*p.tz,s=(x-p.x)*p.tx+(z-p.z)*p.tz
      return blocks.some(([u,v,w,d])=>Math.abs(r-u)<w&&Math.abs(s-v)<d)
    })
    cuts.push((x,z,size=0)=>{
      if(x!==undefined&&z!==undefined&&(x>p.x+28||x+size<p.x-28||z>p.z+28||z+size<p.z-28))return ''
      return `{vec2 v=worldPos.xz-vec2(${p.x},${p.z.toFixed(2)}),t=vec2(${p.tx},${p.tz});
        float s=dot(v,t),r=abs(dot(v,vec2(-t.y,t.x)));
        if((s< -0.95&&s> -16.0&&r<2.84)||(abs(s+16.0)<1.86&&r<17.0))discard;}`
    })
  }
  const near=(x:number,z:number)=>cars.find(({group:{position:p}})=>Math.abs(x-p.x)<3&&Math.abs(z-p.z)<3)
  const point=({x,y,z}:Position):Point=>[x,y,z]
  return {roofs,barriers,cut:(x?:number,z?:number,size?:number)=>cuts.map(f=>f(x,z,size)).join(''),
    lift(p:Position,apply=false){return near(p.x,p.z)?.contact.interaction?.(point(p),apply)??old?.lift(p,apply)},
    canSave(p:Position){return near(p.x,p.z)?.contact.canSave?.(point(p))!==false&&old?.canSave(p)!==false},
    advanceStreetLifts(p:Position,dt:number){
      old?.advanceStreetLifts(p,dt)
      for(const car of cars){
        const y=car.contact.advanceSupport?.(point(p),dt)
        if(y!==undefined)p.y=y
      }
    },
    contact(from:Point,x:number,z:number){
      const c=near(x,z)?.contact
      if(!c)return old?.contact(from,x,z)
      const y=c.floor(from,x,z)
      return c.obstructed(from,[x,y??from[1],z])?false:y
    },
    surface(x:number,z:number,y:number){
      const c=near(x,z)?.contact,h=c?.floor([x,y,z],x,z)
      if(h!==undefined)return {x,y:h,z,blocked:false,kind:'lift',object:c}
      for(const walk of walks){
        const hit=walk(x,z,y)
        if(hit)return hit
      }
      return old?.surface(x,z,y)
    },
    dispose(){for(const car of cars)car.dispose();old?.dispose()}
  }
}
