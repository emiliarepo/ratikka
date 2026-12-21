import {CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace,type Group} from 'three'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../metro/escalator/index.js'
import {orientedLift} from '../metro/access/lift-car.js'
import {xyz,type Batch,type Point} from '../view/mesh.js'
import {accessDeck} from './access.js'
import {islandSigns} from './rail-signs.js'
import type {railLift} from './lift.js'
import {myyrmakiExit,type Myyrmaki} from './myyrmaki.js'

type Position={x:number,y:number,z:number}
type Walk=ReturnType<typeof accessDeck>
const steel=0x46525b,blue=0x1f447c,light=0xfff3ce
// Local north points up the island. The head of the stairs is beyond the
// shared deck so neither a solid platform nor a train bed crosses the flight.
export const islands=[
  {id:'w462175908',other:'w383310868',name:'Louhela',sv:'Klippsta',roof:'bw631363775',
    x:-5097.1054,z:-11196.415,y:38.26,street:32.3,dx:-.244,length:89,exit:'Uomatie'},
  {id:'w462307756',other:'w479870594',name:'Martinlaakso',sv:'Mårtensdal',roof:'bw320936466',
    x:-5163.4,z:-11942,y:39.46,street:32.84,dx:.121,length:176,exit:'Bussit · Bussar'}
]

export function westVantaa(ids:Set<string>,my:Myyrmaki|undefined,m:Batch,root:Group,
    level:(x:number,z:number,y:number)=>number,old:Pick<ReturnType<typeof railLift>,'lift'|'contact'|'surface'|'canSave'|'advanceStreetLifts'|'dispose'>|undefined){
  const walks:Walk[]=[],cars:ReturnType<typeof orientedLift>[]=[],roofs:string[]=[]
  const barriers:((x:number,z:number)=>boolean)[]=[],cuts:((x?:number,z?:number,size?:number)=>string)[]=[]
  const banks:ReturnType<typeof createEscalator>[]=[],rides:((walker:Position,dt:number)=>void)[]=[]
  // Reserve only passages installed by this station overlay.
  const clearances:((x:number,z:number,radius:number)=>boolean)[]=[]
  function reserve(x:number,z:number,tx:number,tz:number,length:number,halfWidth:number){
    clearances.push((px,pz,radius)=>{
      const dx=px-x,dz=pz-z,s=dx*tx+dz*tz
      if(s< -radius||s>length+radius)return false
      return Math.abs(dx*tz-dz*tx)<halfWidth+radius
    })
  }
  function keepPlant([x,,z,h]:readonly [number,number,number,number,...unknown[]]){
    if(x< -5300||x> -4900||z> -10100||z< -12300)return true
    const radius=Math.min(3.5,h*(h<2.2 ? .8 : .3))
    return !clearances.some(hit=>hit(x,z,radius))
  }
  let clock=0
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
  function board(p:{x:number,y:number,z:number,tx:number,tz:number},label:string){
    const canvas=document.createElement('canvas')
    canvas.width=1024
    canvas.height=192
    const c=canvas.getContext('2d')!
    c.fillStyle='#132758'
    c.fillRect(0,0,1024,192)
    c.fillStyle='white'
    c.textAlign='center'
    c.font='bold 92px Arial'
    c.fillText(label,512,130,955)
    const map=new CanvasTexture(canvas)
    map.colorSpace=SRGBColorSpace
    const face=new Mesh(new PlaneGeometry(3.24,.61),new MeshBasicMaterial({map}))
    face.rotation.y=Math.atan2(p.tx,p.tz)
    face.position.set(p.x,p.y,p.z)
    face.userData.dispose=()=>{map.dispose();face.geometry.dispose();face.material.dispose()}
    root.add(face)
    m.axis(p,0,0,-.055,3.3,.67,.092,steel)
  }
  function northRamp(id:string,a:Point,b:Point,name:string,exit:string,mural?:number[]){
    const [x,,z]=a,[bx,h,bz]=b
    const len=Math.hypot(bx-x,bz-z)
    const q={x,y:a[1],z,tx:(bx-x)/len,tz:(bz-z)/len}
    link(id,a,b,2.38)
    reserve(x,z,q.tx,q.tz,len,1.4)
    cuts.push((cx,cz,size=0)=>{
      if(cx!==undefined&&cz!==undefined&&(cx>Math.max(x,bx)+2||cx+size<Math.min(x,bx)-2||cz>z+2||cz+size<bz-2))return ''
      return `{vec2 v=worldPos.xz-vec2(${x},${z}),t=vec2(${q.tx},${q.tz});
        float s=dot(v,t);if(s>0.0&&s<${len}&&abs(dot(v,vec2(-t.y,t.x)))<1.18)discard;}`
    })
    for(const edge of [-1,1]){
      if(mural){
        m.beam(xyz(q,edge*1.29,-.3),xyz(q,edge*1.29,-.3,len-4),.22,.55,steel)
        for(let j=0;j<32;j++){
          const s=(len-4)*(j+.5)/32,base=(h-a[1])*s/len-.3
          m.axis(q,edge*1.29,base/2,s,.21,-base,(len-4)/32+.01,0x9b9b93)
          if(base< -2.4){
            const height=1.48+.54*Math.sin(j*.7+edge)
            const color=mural[Math.floor(j/3)%mural.length]
            m.axis(q,edge*1.18,base+height/2,s,.025,height,(len-4)/32+.01,color)
          }
        }
      }
      m.beam(xyz(q,edge*1.14,-.38),xyz(q,edge*1.14,h-a[1]-.38,len),.12,1,0xa9a7a3)
      for(let i=0;i<=16;i++){
        const s=i*len/16,y=(h-a[1])*i/16
        m.post(xyz(q,edge*1.14,y,s),.04,1.14,steel)
        if(i%4===0)m.axis(q,edge*1.14,y+.83,s,.105,.17,.19,light)
      }
      for(const y of [.12,.66,1.13])m.beam(xyz(q,edge*1.14,y),xyz(q,edge*1.14,h-a[1]+y,len),.07,.07,0x29716b)
    }
    const [sx,sy,sz]=xyz(q,0,2.72,1)
    for(const edge of [-1,1])m.post(xyz(q,edge*1.14,-.2,1),.05,3,steel)
    board({...q,x:sx,y:sy,z:sz},name)
    board({x:sx-q.tx*.11,y:sy,z:sz-q.tz*.11,tx:-q.tx,tz:-q.tz},'↑  '+exit)
  }
  if(my){
    const p=myyrmakiExit(my)
    // The two narrow north platform tips have separate approaches to Liesikuja.
    for(const [track,x,z,bx,h] of [[1,-5048.585,-10302.142,-5053.5,31.45],[2,-5039.13,-10303.362,-5034.5,31.19]]){
      const a:Point=[x,34.996,z],b:Point=[bx,h,-10338]
      northRamp(my.hall.id,a,b,'Myyrmäki · '+track,'Liesikuja · Eldstadsgränden')
    }
    link(my.hall.id,xyz(p,0,0,1.2),xyz(p,0,0,30),3.48)
    const [x,y,z]=xyz(p,0,3.19,27.23)
    board({...p,x,y,z},'Myyrmäki · Myrbacka')
    board({...p,y:p.y+3.16,tx:-p.tx,tz:-p.tz},'↑  Bussit · Bussar')
    cuts.push((x,z,size=0)=>{
      if(x!==undefined&&z!==undefined&&(x>p.x+5||x+size<p.x-5||z>p.z+32||z+size<p.z-3))return ''
      return `{vec2 v=worldPos.xz-vec2(${p.x},${p.z}),t=vec2(${p.tx},${p.tz});
        float s=dot(v,t);if(s>1.3&&s<27.0&&abs(dot(v,vec2(-t.y,t.x)))<1.78)discard;}`
    })
  }
  if(my)for(const [wing,track] of [[my.west,1],[my.east,2]] as const){
    const [[a,b],[x,z]]=wing.stairs,len=Math.hypot(a-x,b-z)
    const p={x,y:wing.deck,z,tx:(a-x)/len,tz:(b-z)/len}
    lift(xyz(p,0,0,-2.61),p,wing.center[1],'Myyrmäki · Myrbacka','Raide '+track,'Asematunneli',true)
    const lower={...p,y:wing.center[1]}
    const start=1.86,run=len-start-1.08,rise=p.y-lower.y
    const bank=createEscalator({run,rise,width:2.48,quality:'light'})
    bank.group.position.set(...xyz(lower,-2.36,0,start))
    bank.group.rotation.y=Math.atan2(-p.tz,p.tx)
    root.add(bank.group)
    banks.push(bank)
    cuts.push((cx,cz,size=0)=>{
      if(cx!==undefined&&cz!==undefined&&(cx>x+6||cx+size<x-6||cz>z+len+2||cz+size<z-len-2))return ''
      return `{vec2 v=worldPos.xz-vec2(${x},${z}),t=vec2(${p.tx},${p.tz});
        float s=dot(v,t),r=dot(v,vec2(-t.y,t.x));
        if(s> -1.5&&s<${len}&&r> -3.72&&r<0.92)discard;}`
    })
    const speed=escalatorSpeed(run,rise)
    const height=(s:number)=>lower.y+escalatorHeight(s,run,rise)
    function lane(x:number,z:number,y:number){
      const s=(x-p.x)*p.tx+(z-p.z)*p.tz-start
      if(s<0||s>run)return
      const r=(z-p.z)*p.tx-(x-p.x)*p.tz+2.36
      if(Math.abs(r)>1.24||Math.abs(height(s)-y)>.62)return
      return {s,r}
    }
    walks.push((x,z,y)=>{
      const hit=lane(x,z,y)
      if(!hit)return null
      const edge=Math.abs(hit.r)
      return {x,z,y:height(hit.s),blocked:edge<.16||edge>1.09,kind:'steps',id:wing.id,object:lower}
    })
    rides.push((walker,dt)=>{
      const hit=lane(walker.x,walker.z,walker.y)
      if(!hit||Math.abs(hit.r)<.16||Math.abs(hit.r)>1.09)return
      const ds=Math.sign(hit.r)*speed*dt
      walker.x+=ds*p.tx
      walker.z+=ds*p.tz
      walker.y=height(hit.s+ds)
    })
    link(wing.id,xyz(lower,-2.36,0,.1),xyz(lower,-2.36,0,start),2.48)
    link(wing.id,xyz(p,-2.36,0,len-1.08),xyz(p,-2.36,0,len),2.48)
    link(wing.id,xyz(lower,0,0,-1.62),xyz(lower),1.8)
    link(wing.id,xyz(p,0,0,-.55),xyz(p,-4.4,0,-.55),2.16)
  }
  for(const a of islands){
    if(!ids.has(a.id)||!ids.has(a.other))continue
    roofs.push(a.roof)
    const lou=a.name==='Louhela',accent=lou?0x1397ad:0xdc8356
    const north:Point=lou?[-5144.056,37.825,-11372.226]:[-5139.441,39.54,-12176.46]
    const dx=lou?-.245:.062,distance=lou?74:40
    const base:Point=[north[0]+dx*distance,lou?31.4:34.9,north[2]-Math.sqrt(1-dx*dx)*distance]
    northRamp(a.id,north,base,a.name+' · '+a.sv,lou?'Patotie · Dammvägen':'Kivivuorenkuja',
      lou?[0x155482,0x097f91,0x238fba]:[0x196777,0x623874,0xca8740])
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
    link(a.id,at(0,0,-1),at(0,0,lou?5:2.5),6.4)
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
      m.axis(p,r,1.54-rise,-17.84,.24,3.16,.22,steel)
      m.axis(p,r,3.69-rise/2,-15.98,.2,rise+.9,3.72,blue)
    }
    m.axis(p,0,3.55-rise,-16,6.12,.35,4.1,steel)
    m.axis(p,0,1.7-rise,-17.96,6.12,3.8,.22,0x94918b)
    m.axis(p,0,1-rise,-17.83,6.12,.28,.09,accent)
    m.axis(p,0,3.75-rise/2,-17.96,5.84,rise+.92,.22,0x517683)
    for(let j=-3;j<=3;j++)m.axis(p,j*.89,3.75-rise/2,-17.81,.1,rise+.92,.1,steel)
    const [sx,sy,sz]=at(0,3.36,-1)
    board({...p,x:sx,y:sy,z:sz},'↓  '+a.exit)
    // The lower cross passage meets both pavements under the railway.
    const [west,,south]=at(-19,-rise,-16)
    reserve(west,south,-p.tz,p.tx,38,1.85)
    link(a.id,at(-3,-rise,-16),at(3,-rise,-16),3.7)
    for(const side of [-1,1]){
      const h=(lou?(side<0?32.36:31.22):(side<0?33.42:32.14))-a.y
      const [x,y,z]=at(side*17.1,h+3,-16)
      board({x,y,z,tx:-side*p.tz,tz:side*p.tx},a.name+' · '+a.sv)
      const [px,py,pz]=at(side*15.8,h+2.92,-16)
      board({x:px,y:py,z:pz,tx:side*p.tz,tz:-side*p.tx},lou?a.exit:side>0?a.exit:'Martinlaakso · Mårtensdal')
      // A low concrete bridge face at Louhela and a deeper, glazed
      // frontage with ribbon windows on Martinlaakso's terminal side.
      const bay=lou?5.4:8.4,base=h+3.46,band= -base-.62
      const facade=side*17
      m.axis(p,facade,base+band/2,-16,.46,band,2*bay+4.12,0xb7b8ac)
      m.axis(p,side*17.64,-.56,-16,1.92,.17,2*bay+4.52,steel)
      m.axis(p,side*18.36,-.67,-16,.12,.08,2*bay+4.2,light)
      for(const end of [-1,1]){
        const mid=-16+end*(2+bay/2)
        m.axis(p,facade,h+1.38,mid,.39,4.2,bay,lou?0x9b9792:0x426070)
        for(let j=0;j<6;j++){
          const s=-16+end*(2+(j+.5)*bay/6)
          if(!lou){
            m.axis(p,side*17.27,h+1.64,s,.14,3.54,.08,steel)
            m.axis(p,side*17.29,h+.37,s,.13,.69,bay/6,0x972d39)
            m.axis(p,side*17.29,h+2.67,s,.13,.1,bay/6,light)
          }
          const colors=lou?[0x29498b,0x178b9c,0x74a4b2,0xecad36]:[0x428e88,0xe29b60,0xa94178,0x665380]
          for(let k=0;k<4;k++){
            const along=s+end*(k-1.5)*bay/24
            const high=(lou?3.3:band)*(.47+.31*Math.sin(j+k*.32+end))
            m.axis(p,side*17.26,(lou?h:base)+high/2,along,.075,high,bay/24+.002,colors[(j+3+end)%4])
          }
        }
        if(!lou){
          m.axis(p,side*17.32,base+band*.61,mid,.09,.47,bay-.82,steel)
          m.axis(p,side*17.38,base+band*.61,mid,.04,.32,bay-1,0x547584)
        }
        if(!lou){
          const foot=at(side*18.15,h,-16+end*2.52)
          m.post(foot,.33,-h-.65,0xafb9b1)
          for(let k=0;k<8;k++)m.post([foot[0],foot[1]+.28*k,foot[2]],.34,.27,
            [0x468d88,0x296077,0xa94178,0xe29b60][Math.floor(k/2)])
        }
        m.axis(p,side*17,h+1.67,-16+end*1.87,.34,3.58,.27,blue)
        m.axis(p,side*17,h+.41,-16+end*1.87,.39,.82,.31,accent)
      }
      link(a.id,at(side*3,-rise,-16),at(side*21,h,-16),3.7)
      for(const end of [-1,1]){
        m.beam(at(side*3,1.7-rise,-16+end*1.96),at(side*17,h+1.7,-16+end*1.96),.22,3.8,0x94918b)
        m.beam(at(side*3,1-rise,-16+end*1.83),at(side*17,h+1,-16+end*1.83),.09,.28,accent)
      }
      for(let j=0;j<18;j++){
        const r=side*(3.46+j*.74),floor= -rise+(h+rise)*(Math.abs(r)-3)/18
        const height=1.1+.68*Math.sin(j*.68)
        m.axis(p,r,floor+height/2,-17.8,.72,height,.05,[accent,blue,0x2d8191,0x89b6b5][Math.floor(j/3)%4])
        m.axis(p,r,floor+height+.2,-17.8,.72,.28,.05,light)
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
  return {roofs,barriers,keepPlant,cut:(x?:number,z?:number,size?:number)=>cuts.map(f=>f(x,z,size)).join(''),
    lift(p:Position,apply=false){return near(p.x,p.z)?.contact.interaction?.(point(p),apply)??old?.lift(p,apply)},
    canSave(p:Position){return near(p.x,p.z)?.contact.canSave?.(point(p))!==false&&old?.canSave(p)!==false},
    advanceStreetLifts(p:Position,dt:number){
      clock+=dt
      for(const bank of banks)if(Math.abs(p.z-bank.group.position.z)<80)bank.update(clock)
      for(const ride of rides)ride(p,dt)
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
    dispose(){for(const bank of banks)bank.dispose();for(const car of cars)car.dispose();old?.dispose()}
  }
}
