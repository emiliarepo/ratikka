import type {Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {exitBoard,hallStrip,metroRed,stationName} from '../stations/wayfinding.js'
import type {StreetThreshold} from './street-portal.js'
import {add,normal,point,type Plan} from './passage.js'

type Plate={letter:string;fascia?:boolean}|'name'|'metro'|'platform'|'tickets'|'lift'|readonly [string,string,string,Parameters<typeof exitBoard>[4]]
const light=0xf5f2e7,metal=0xa2abae,ink=0x262a31
export function concourseSigns(art:Batch,fi:string,sv:string){
  const rows=new Map<string,Plate>()
  const signs:{plate:Plate;a:Point;b:Point;h:number}[]=[]
  function face(p:Plan,axis:Plan,y:number,w:number,h:number,plate:Plate){
    const lateral=normal(axis),a=point(add(p,lateral,-w/2),y),b=point(add(p,lateral,w/2),y)
    rows.set(JSON.stringify(plate),plate)
    signs.push({plate,a,b,h})
  }
  function hanging(p:Plan,axis:Plan,y:number,w:number,front:Plate,back:Plate,top=2.95){
    const side=normal(axis),bottom=y+2.28,height=.39
    for(const k of [-1,1]){
      const q=add(p,side,k*w*.36)
      art.box(q[0],bottom+height,q[1],.026,top-2.67,.026,metal)
      const a=add(p,axis,k*.059),b=add(p,axis,k*.066)
      const u=add(a,side,w/2+.033),v=add(a,side,-w/2-.033)
      art.quad(point(u,bottom-.027),point(v,bottom-.027),point(v,bottom+height+.026),point(u,bottom+height+.026),ink)
      face(b,[-k*axis[0],-k*axis[1]],bottom,w,height,k===1?back:front)
      const lo=add(p,side,k*(w/2+.033)),l=add(lo,axis,-.059),r=add(lo,axis,.059)
      art.quad(point(l,bottom-.027),point(r,bottom-.027),point(r,bottom+height+.026),point(l,bottom+height+.026),metal)
    }
    const a=add(p,side,-w/2-.033),b=add(p,side,w/2+.033)
    art.quad(...[add(a,axis,-.059),add(b,axis,-.059),add(b,axis,.059),add(a,axis,.059)]
      .map(q=>point(q,bottom-.027)) as [Point,Point,Point,Point],ink)
  }
  function entrance(door:StreetThreshold,letter:string,open=false){
    const {point:[x,y,z],outward,halfWidth:w}=door
    const axis:Plan=[-Math.sin(outward),Math.cos(outward)],side=normal(axis)
    const world=([s,h,v]:Point)=>point(add(add([x,z],axis,s),side,v),y+h)
    const box=(s:number,h:number,v:number,length:number,height:number,width:number,colour:number)=>{
      const a=world([s-length/2,h,v-width/2]),b=world([s+length/2,h,v-width/2])
      const c=world([s+length/2,h,v+width/2]),d=world([s-length/2,h,v+width/2])
      const up=([x,y,z]:Point):Point=>[x,y+height,z]
      const corners=[a,b,c,d]
      corners.forEach((p,i)=>{
        const q=corners[(i+1)%4]
        art.quad(p,q,up(q),up(p),colour,i%2?[.65,.65,.96,.96]:[.34,.34,.76,.76])
      })
      art.quad(up(a),up(b),up(c),up(d),colour)
      art.quad(a,b,c,d,ink)
    }
    const post=add([x,z],side,w+.18),pole=open?post:add(post,axis,-.36)
    const high=open?3.14:3.31
    if(open)box(0,-.14,w+.18,.105,high+.2,.105,metal)
    else{
      box(-.07,2.38,0,.39,.61,w*2+.62,metal)
      box(-.19,2.99,0,.9,.085,w*2+.84,metal)
      box(-.355,3.06,w+.18,.083,.69,.083,metal)
      face(add([x,z],axis,-.273),axis,y+2.416,2*w+.49,.514,{letter,fascia:true})
      for(const k of [-1,1]){
        box(-.06,-.12,k*(w+.085),.31,2.61,.192,ink)
        box(-.23,-.12,k*(w+.087),.065,2.58,.135,metal)
        box(-.043,0,k*(w-.094),.14,2.415,.067,metal)
        box(.029,1,k*(w-.053),.14,.043,.202,light)
        box(.05,.074,k*(w-.045),.1,.134,.137,metal)
        box(-.15,2.31,k*w*.53,.26,.061,w-.1,light)
      }
    }
    art.box(pole[0],y+high,pole[1],.628,1.077,.628,0xd91f20)
    for(const dir of [[1,0],[0,1],[-1,0],[0,-1]] as const)
      face(add(pole,dir,-.317),dir,y+high+.43,.628,.628,'metro')
    if(open)face(add(post,axis,-.063),axis,y+2.64,.41,.41,{letter})
  }
  function finish(group:Group){
    const plates=[...rows.values()],n=plates.length
    if(!n||typeof document==='undefined')return ()=>{}
    const h=144
    const map=paint(1024,h*n,c=>plates.forEach((plate,i)=>{
      const y=(n-i-1)*h
      if(plate==='platform')return hallStrip(c,y,h,fi,sv)
      if(plate==='name')return stationName(c,y,h,fi,sv)
      if(typeof plate==='object'&&'letter' in plate){
        if(plate.fascia)return hallStrip(c,y,h,fi,sv,plate.letter)
        c.fillStyle='#0077bb'
        c.fillRect(0,y,1024,h)
        c.save()
        c.scale(1024/h,1)
        c.fillStyle='#fff'
        c.textBaseline='middle'
        c.textAlign='center'
        c.font='bold 124px Arial'
        c.fillText(plate.letter,h/2,y+76)
        c.restore()
        return
      }
      if(typeof plate!=='string')return exitBoard(c,y,h,[plate[0],plate[1],plate[2]],plate[3])
      c.fillStyle=plate==='metro'?metroRed:'#0077bb'
      c.fillRect(0,y,1024,h)
      c.textBaseline='middle'
      c.fillStyle='#fff'
      if(plate==='metro'){
        c.save()
        c.scale(1024/h,1)
        c.textAlign='center'
        c.font='900 131px Arial'
        c.fillText('M',h/2,y+78,h*.87)
        c.restore()
      }else{
        const label=plate==='lift'?'Hissi   Hiss   Lift':'Liput   Biljetter   Tickets'
        c.textAlign='left'
        c.fillStyle='#fff'
        c.fillRect(h,y,1024-h,h)
        c.fillStyle='#0077bb'
        c.fillRect(h+14,y+11,h-22,h-22)
        c.fillStyle='#fff'
        c.font='bold 104px Arial'
        c.fillText('↑',45,y+h/2-3,72)
        c.fillText(plate==='lift'?'↕':'i',h+32,y+h/2+6,91)
        c.fillStyle='#142c40'
        c.font='bold 75px Arial'
        c.fillText(label,h*2+9,y+h/2+4,703)
      }
    }))
    const panels=new Batch(p=>p,map)
    for(const {a,b,h,plate} of signs){
      const offset=plates.indexOf(rows.get(JSON.stringify(plate))!)
      panels.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,undefined,1,1/n,offset/n)
    }
    const dispose=panels.finish(group)
    return ()=>{dispose();map.dispose()}
  }
  return {entrance,hanging,face,finish}
}
