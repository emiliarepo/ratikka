/** Looks for clothes that poke through others. `node qa/clothes.mjs [level]` lists every outfit in every pose. */
import {pathToFileURL} from 'node:url'
import {buildFigure,hip,type Detail} from '../web/life/people/body/figure.js'
import {bones,limb,UNIT,type Form} from '../web/life/people/body/clay.js'
import {lookOf,type Look,type Role} from '../web/life/people/body/look.js'
import {poseSize,strike} from '../web/life/people/body/pose.js'
import {gaitOf,stepping} from '../web/life/people/steps.js'
import type {StreetPerson} from '../web/life/people/index.js'

/** One look for each pair of top and bottom that the wardrobe gives, thin, heavy and small. */
function wardrobe(){
  const kinds:Role[]=[{},{},{},{officer:true},{robe:true},{towel:true},{cycling:true},...(['work','jersey','gown','formal','kit','vest','overall'] as const).map(kind=>({dress:{kind}}))]
  const found=new Map<string,Look[]>()
  for(let id=1;id<2600;id++)for(const season of ['summer','autumn','winter']){
    const look=lookOf(id*7919,season,kinds[id%kinds.length]),key=`${look.top} ${look.bottom} ${look.vest?'vest':''}`
    const list=found.get(key)??[look,look,look]
    if(look.girth<list[0].girth&&look.age>16)list[0]=look
    if(look.girth>list[1].girth)list[1]=look
    if(look.age<list[2].age)list[2]=look
    found.set(key,list)
  }
  return found
}

const arms=new Set([-1,1].flatMap(s=>(['upper','fore','hand','shoulder','elbow','fingers','tips','thumb'] as const).map(k=>limb(s,k))))
interface Layers {under:Uint8Array;body:Uint8Array}
/** Mark each point that lies under other clothes while the person stands straight. */
function layers(look:Look,level:Detail,seated:boolean):{form:Form}&Layers{
  // Colours tell the layers apart: nothing else in a body names them.
  const plain:Look={...look,topInk:0x804020,second:0x804020,bottomInk:0x204080,skin:0x208040,pattern:'plain',bag:'none',scarf:undefined,gloves:undefined}
  const make=(change:Partial<Look>)=>buildFigure({...plain,...change},level,{head:true},seated)
  const form=make({}),n=form.vertices
  const at=(v:number)=>form.position[v*4+1]/UNIT-hip[1],arm=(v:number)=>arms.has(form.skin[v*4])||arms.has(form.skin[v*4+1])
  const differs=(change:Partial<Look>)=>{
    const {color}=make(change)
    return (v:number)=>[0,1,2].some(k=>color[v*4+k]!==form.color[v*4+k])
  }
  const top=differs({topInk:0x10c0f0,second:0x10c0f0}),bottom=differs({bottomInk:0xf0c010})
  let start=0
  while(!top(start))start++
  let hem=Infinity,end=Infinity
  for(let v=0;v<n;v++){
    if(v>=start&&!arm(v)&&top(v))hem=Math.min(hem,at(v))
    if(v<start&&bottom(v))end=Math.min(end,at(v))
  }
  const skirt=look.bottom==='skirt'||look.bottom==='midi'||look.bottom==='gown',whole=look.top==='dress'||look.top==='robe'||look.top==='towel'
  const under=new Uint8Array(n),body=new Uint8Array(n)
  for(let v=0;v<n;v++){
    body[v]=Number(!arm(v)&&form.skin[v*4]!==bones.head&&form.skin[v*4]!==bones.neck&&at(v)<.4&&at(v)>-.7)
    if(v>=start)under[v]=Number(skirt&&!whole&&hem>-.12&&!arm(v)&&top(v)&&at(v)<.05)
    else if(bottom(v))under[v]=Number(!(skirt&&!whole&&hem>-.12)&&at(v)>hem+.015)
    else under[v]=Number(at(v)>Math.min(end,whole?hem:Infinity)+.015&&(skirt||look.bottom==='shorts'||whole))
  }
  return {form,under,body}
}

const poses:[string,Partial<StreetPerson>,number][]=[
  // The last number is the moment of the stride.
  ...[0,.25,.5,.75].map((d):[string,Partial<StreetPerson>,number]=>['walk',{pose:'walk',speed:1.4},d]),
  ...[0,.25,.5,.75].map((d):[string,Partial<StreetPerson>,number]=>['run',{pose:'walk',speed:3},d]),
  ['stand',{pose:'stand'},0],['sit',{pose:'sit'},0],['chair',{pose:'sit',aid:'chair'},0],['bow',{pose:'stand',bow:.5},0],
]
const W=150,H=330,STEP=.006
const depth=new Float32Array(W*H),first=new Float32Array(W*H),cover=new Float32Array(W*H),seen=new Uint8Array(W*H)
export const canvas={W,H,seen,face:new Int32Array(W*H)}
/** How many pixels of a body show what should be covered, and how many look into a hole. */
export function faults({form,under,body}:{form:Form}&Layers,look:Look,actor:Partial<StreetPerson>,distance:number,views=8){
  const pose=new Float32Array(poseSize),n=form.vertices,p=new Float32Array(n*3),q=new Float32Array(n*3)
  const person={id:41,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',...actor} as StreetPerson,gait=gaitOf(41,look,person)
  if(person.pose!=='sit')gait.follow(person,{walked:0,time:0,speed:person.speed,run:person.speed>2?1:0,chance:distance})
  strike(person,look,3,0,pose,0,person.pose==='sit'?undefined:stepping(gait,0),undefined,form.fit)
  for(let v=0;v<n;v++){
    const [x,y,z]=[0,1,2].map(k=>form.position[v*4+k]/UNIT),a=form.skin[v*4]*12,b=form.skin[v*4+1]*12,t=form.skin[v*4+2]/65535
    for(let r=0;r<3;r++){
      const at=(o:number)=>pose[o+r*4]*x+pose[o+r*4+1]*y+pose[o+r*4+2]*z+pose[o+r*4+3]
      p[v*3+r]=at(a)*(1-t)+at(b)*t
    }
  }
  let through=0,holes=0
  for(let view=0;view<views;view++){
    const a=view*2*Math.PI/views,c=Math.cos(a),s=Math.sin(a),down=view%2?.45:.1,cd=Math.cos(down),sd=Math.sin(down)
    for(let v=0;v<n;v++){
      const x=c*p[v*3]-s*p[v*3+2],z=s*p[v*3]+c*p[v*3+2],y=p[v*3+1]
      q[v*3]=x/STEP+W/2;q[v*3+1]=(y*cd-z*sd)/STEP+20;q[v*3+2]=z*cd+y*sd
    }
    depth.fill(-Infinity);first.fill(-Infinity);cover.fill(-Infinity);seen.fill(0)
    for(let i=0;i<form.index.length;i+=3){
      const [i0,i1,i2]=form.index.subarray(i,i+3),[ax,ay,az]=q.subarray(i0*3,i0*3+3),[bx,by,bz]=q.subarray(i1*3,i1*3+3),[cx,cy,cz]=q.subarray(i2*3,i2*3+3)
      const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
      if(Math.abs(area)<1e-6)continue
      const inside=area<0,kind=under[i0]&&under[i1]&&under[i2]?1:3,trunk=body[i0]&&body[i1]&&body[i2]
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(W-1,Math.floor(Math.max(ax,bx,cx))),y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(H-1,Math.floor(Math.max(ay,by,cy)))
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const u=((bx-x)*(cy-y)-(by-y)*(cx-x))/area,w=((cx-x)*(ay-y)-(cy-y)*(ax-x))/area,t=1-u-w
        if(u<0||w<0||t<0)continue
        const d=u*az+w*bz+t*cz,o=y*W+x
        // The game draws no inside. Where one is in front, something must lie close behind it.
        if(inside){if(trunk&&d>first[o])first[o]=d}
        else{
          if(kind===3&&trunk&&d>cover[o])cover[o]=d
          if(d<=depth[o])continue
          depth[o]=d;seen[o]=kind;canvas.face[o]=i
        }
      }
    }
    for(let o=0;o<seen.length;o++){
      if(first[o]>depth[o]+.08)seen[o]=2
      // Under the open end of a skirt no cloth lies just behind the leg.
      if(seen[o]===1&&cover[o]<depth[o]-.08)seen[o]=3
      through+=Number(seen[o]===1);holes+=Number(seen[o]===2)
    }
  }
  return {through,holes}
}
export {layers,poses,wardrobe}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const only=process.argv[2]
  for(const level of [0,1,2] as const)if(!only||Number(only)===level){
    const sums:Record<string,[number,number]>={},rows:[string,number,number,string][]=[]
    for(const [name,looks] of wardrobe()){
      let through=0,holes=0,worst=0,where=''
      looks.forEach((look,i)=>{for(const seated of [false,true]){
        const made=layers(look,level,seated)
        for(const [pose,actor,distance] of poses)if((actor.pose==='sit')===seated){
          const f=faults(made,look,actor,distance),sum=sums[pose]??=[0,0]
          through+=f.through;holes+=f.holes;sum[0]+=f.through;sum[1]+=f.holes
          if(f.through+f.holes>worst){worst=f.through+f.holes;where=`${pose} ${['thin','heavy','small'][i]}`}
        }
      }})
      rows.push([name,through,holes,where])
    }
    rows.sort((a,b)=>b[1]+b[2]-a[1]-a[2])
    console.log(`level ${level}: ${rows.reduce((n,r)=>n+r[1],0)} through, ${rows.reduce((n,r)=>n+r[2],0)} holes, ${rows.length} outfits`,JSON.stringify(sums))
    for(const r of rows.slice(0,Number(process.env.ROWS??14)))console.log('  ',...r)
  }
}
