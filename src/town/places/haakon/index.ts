import {Batch,linePose,paint,xyz,type LinePose} from '../../../render/mesh.js'
import {finite,list} from '../../../core/rc.js'
import type {Tile} from '../../ground/spatial.js'

type Detail = [kind:string,id:string,x:number,y:number,z:number,u:number,v:number,w:number,value:number]
const kinds = new Set(['guard','stone','storage','seat','shade','fence','flats','base','school'])
const iron=0x354b50, silver=0x9ca6a4, oak=0xb58054, stone=0xb4ada4, chalk=0xe6e1d5

function detail(row:unknown):row is Detail{
  if(!list(row)||row.length!==9||typeof row[0]!=='string'||!kinds.has(row[0])||typeof row[1]!=='string')return false
  for(let i=2;i<9;i++){
    const n=row[i]
    if(!finite(n)||Math.abs(n)>10000)return false
  }
  return true
}

// Local u runs along the municipal wall, positive depth faces the street.
// Keep the original lit windows visible behind open-sided balcony stacks.
function frontage(m:Batch,p:LinePose,len:number,end:number,roof:number,kind:string,id:string,near:boolean){
  const at=(u:number)=>p.y+(end-p.y)*u/len
  const box=(u:number,y:number,d:number,width:number,h:number,depth:number,ink:number)=>{
    m.axis(p,d,y-p.y,u,depth,h,width,ink)
  }
  const school=kind==='school',turuma=id.startsWith('b877000/')
  const bays=Math.max(1,Math.round(len/(school?3.5:turuma?3.29:3.16))),pitch=len/bays
  const seed=Math.round(p.x*.31+p.z*.29)
  const trim=school?0x986346:turuma?0x47575a:0x606966
  for(let k=0;k<bays;k++){
    const u=(k+.5)*pitch
    const y=at(u), lintel=y+2.78
    const door=(k+seed)%6===2,accent=(k+seed)%5===0
    // A continuous foundation below the lowest sample on the sloping side.
    box(u,y+.99,.047,pitch,3.54,.135,school?0xb18369:0x9c9488)
    box(u,y+.13,.118,pitch,.32,.052,0x776e64)
    box(u,lintel,.12,pitch,.16,.29,trim)
    const width=pitch*(door?.64:.84), bottom=door?-.11:.36
    box(u,y+1.25+bottom*.5,.135,width+.17,2.50-bottom,.085,iron)
    const glass=accent?0x778783:school?0x52636c:turuma?0x415963:0x49535a
    box(u,y+1.25+bottom*.5,.189,width,2.35-bottom,.041,glass)
    // Reflected skyline, open blinds and a timber-lined transom.
    if(near){
      const cut=1.38+((seed+k*7)%5)*.11
      const pane=(t:number,h:number)=>xyz(p,.212,y+h-p.y,u+width*t)
      m.quad(pane(-.5,cut-.17),pane(.5,cut+.07),pane(.5,2.12),pane(-.5,2.12),
        accent?0x959b8e:0x718189)
      box(u,y+2.28,.217,width,.235,.025,door?0xc99c68:0x839294)
      if(!door)box(u,y+.32,.225,width+.2,.085,.136,stone)
    }
    box(u,y+2.13,.221,width,.064,.047,silver)
    if(near){
      box(u,y+1.21+bottom*.5,.231,.059,2.44-bottom,.054,silver)
      if(door){
        box(u,lintel+.09,.49,width+.62,.14,.98,iron)
        box(u,lintel-.003,.53,width+.43,.054,.81,oak)
        box(u-.18,y+1.08,.283,.045,.58,.063,chalk)
        box(u+width*.5+.22,y+1.44,.14,.19,.33,.044,iron)
      }else if(accent){
        for(let i=0;i<5;i++)box(u,y+1.91-i*.12,.24,width,.063,.07,0xd3c3a9)
      }
    }
    if(school){
      // Copper-brown reveals and an unfinished frame on the Helmi site.
      const h=roof-y
      if(h>3.5){
        box(u-pitch/2+.11,y+h/2,.21,.23,h,.43,0xc79976)
        if(near)box(u-pitch/2+.27,y+h/2,.17,.055,h,.35,0x995841)
      }
    }
  }
  if(school){
    box(len/2,roof-.14,.13,len,.36,.48,0x705952)
    if(near){
      for(let u=.5;u<len;u+=2.75)box(u,roof+.48,.1,.049,1.05,.049,0xcb6934)
      for(const h of [.46,.94])box(len/2,roof+h,.1,len,.046,.048,0xe68c43)
    }
  }
  if(kind!=='flats')return
  const step=3.8586
  const width=pitch*1.48
  for(let k=1;k+1<bays;k+=4){
    const u=(k+.5)*pitch
    const start=Math.ceil((at(u)+3.36-4.49)/step)
    const last=Math.floor((roof-4.49+.02)/step)
    const low=4.49+step*start,top=4.49+step*last
    if(top<=low)continue
    for(const side of [-1,1]){
      box(u+side*(width/2-.078),(top+low)/2,.59,.131,top-low,1.22,stone)
      box(u+side*(width/2-.075),(top+low)/2,1.24,.104,top-low,.094,trim)
    }
    for(let i=start;i<=last;i++){
      const y=4.49+step*i
      box(u,y,.65,width,.185,1.35,chalk)
      if(i===last)break
      box(u,y+.56,1.21,width-.15,.97,.091,0xa58067)
      box(u,y+1.11,1.22,width,.078,.115,iron)
      if(near){
        for(const t of [-1,0,1])box(u+width*t*.25,y+step/2,1.22,.044,step-.18,.055,silver)
        box(u,y+step-.155,.62,width-.17,.078,1.17,oak)
        if((k+i)%3===1){
          box(u+.74,y+1.12,1.32,.93,.21,.23,0xa76449)
          box(u+.74,y+1.31,1.32,.86,.22,.21,0x617042)
        }
      }
    }
  }
}

function build(m:Batch,row:Detail,near:boolean){
  const [kind,id,x,y,z,u,v,w,value]=row
  const length=Math.hypot(u-x,w-z)
  if(length<.1||length>75||value<0||value>40)throw Error('Invalid Haakoninlahti span')
  const p=linePose(x,y,z,Math.atan2(w-z,u-x))
  const bar=(h:number,depth:number,height:number,color:number,side=0)=>
    m.beam(xyz(p,side,h),xyz(p,side,h+v-y,length),depth,height,color)
  if(kind==='guard'){
    bar(value,.086,.078,iron)
    bar(.47,.055,.05,silver)
    m.axis(p,0,.61,0,.074,1.49,.07,iron)
    if(near){
      for(let i=1;i<8;i++)m.axis(p,0,.90+(v-y)*i/8,length*i/8,.029,.86,.029,silver)
    }
  }else if(kind==='stone'){
    bar(value*.5-.17,.46,value+.29,0x837f78)
    bar(value,.52,.128,0xc6beb1)
    if(near){
      bar(value*.44,.47,.03,0x595753)
      m.axis(p,0,value/2,.08,.473,value-.14,.038,0x686661)
    }
  }else if(kind==='fence'){
    const n=Number(id.split('/').pop())
    const color=n%7===2?0x47757b:n%3===0?0xa9b8ba:0xc2cbca
    bar(value*.46,.075,value+.12,color)
    bar(.11,.18,.22,0x7d817f)
    bar(value-.04,.088,.08,iron)
    m.axis(p,0,.95,0,.124,2.1,.084,iron)
    if(near){
      for(const s of [-1,1]){
        bar(.78,.018,.052,0xe7d5ad,s*.046)
        if(n%7===2){
          const h=1.27+(v-y)/2
          m.axis(p,s*.052,h,length/2,.034,.64,.84,chalk)
          for(const j of [-1,0,1])m.axis(p,s*.075,h+j*.122,length/2,.023,.058,.61,iron)
        }
      }
    }
  }else if(kind==='seat'){
    const mid=value+(v-y)/2
    for(const t of [.18,length-.18]){
      m.axis(p,0,mid/2-.09,t,.41,mid+.18,.083,iron)
      m.axis(p,-.22,mid+.22,t,.052,.48,.052,iron)
    }
    for(let i=0;i<4;i++)m.axis(p,-.15+i*.109,mid,length/2,.095,.065,length,oak)
    for(let i=0;i<3;i++)m.axis(p,-.195,mid+.17+i*.107,length/2,.05,.093,length,oak)
  }else if(kind==='storage'){
    const base=Math.max(0,v-y)
    m.axis(p,0,base-.29,length/2,2.48,.65,length,0x847970)
    m.axis(p,0,base+1.25,length/2,2.42,2.5,length,value%2?0x94543d:0x467280)
    m.axis(p,0,base+2.52,length/2,2.49,.09,length+.08,stone)
    if(near)for(const side of [-1,1]){
      for(let i=.15;i<length;i+=.49)m.axis(p,side*1.22,base+1.25,i,.048,2.48,.07,iron)
      for(const t of [.72,1.62])m.axis(p,side*t*.5,base+1.23,-.025,.053,2.36,.052,silver)
    }
  }else if(kind==='shade'){
    m.post(xyz(p,0,-.18,.08),.09,3.26,oak)
    m.post(xyz(p,0,2.59,.08),2.43,.57,value===1?0x528994:0xdda04e,.034,8)
    if(near)for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      m.beam(xyz(p,0,3.09,.08),xyz(p,Math.cos(a)*2.42,2.56,.08+Math.sin(a)*2.42),.049,.068,oak)
    }
  }else frontage(m,p,length,v,value,kind,id,near)
}

export function createHaakon(){
  const material=paint()
  function makeTile(tile:Tile,level:number){
    if(level>1||tile.haakon===undefined)return null
    if(!list(tile.haakon))throw Error('Invalid Haakoninlahti tile')
    const m=new Batch()
    for(const row of tile.haakon){
      if(!detail(row))throw Error('Invalid Haakoninlahti feature')
      build(m,row,level===0)
    }
    return m.mesh(material,'Haakoninlahdenpuisto '+tile.key,level===0)
  }
  return {makeTile,update(){},dispose(){material.dispose()}}
}
