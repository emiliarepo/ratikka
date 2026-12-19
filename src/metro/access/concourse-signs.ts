import type {Batch,Point} from '../stations/frame.js'
import {signPanels} from '../stations/finishes.js'
import {exitBoard,fitText,hallStrip,signSymbol,stationName} from '../stations/wayfinding.js'
import type {StreetThreshold} from './street-portal.js'
import {add,normal,point,type Plan} from './passage.js'

type Plate={letter:string;fascia?:boolean;lift?:boolean;shelter?:boolean}|'name'|'metro'|'platform'|'tickets'|'lift'|'liftPair'|'wc'|readonly [string,string,string,Parameters<typeof exitBoard>[4]]
const light=0xf5f2e7,metal=0xa2abae,ink=0x262a31
export function concourseSigns(art:Batch,fi:string,sv:string){
  const panels=signPanels(draw)
  function face(p:Plan,axis:Plan,y:number,w:number,h:number,plate:Plate){
    const lateral=normal(axis)
    panels.face(point(add(p,lateral,-w/2),y),point(add(p,lateral,w/2),y),h,plate)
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
  function draw(c:CanvasRenderingContext2D,plate:Plate,h:number){
    if(plate==='platform')return hallStrip(c,0,h,fi,sv)
    if(plate==='liftPair'){
      const cell=h*.5
      stationName(c,0,cell,fi,sv,1024,undefined,false,false)
      c.fillStyle='#fffcf4'
      c.fillRect(0,cell,1024,cell)
      for(const mid of [256,768]){
        signSymbol(c,'M',mid-1.5*cell,cell,cell)
        signSymbol(c,'lift',mid-.5*cell,cell,cell)
        signSymbol(c,'access',mid+.5*cell,cell,cell)
      }
      signSymbol(c,'escape',1024-cell,cell,cell)
      return
    }
    if(plate==='wc'){
      c.fillStyle='#174887';c.fillRect(0,0,1024,h)
      signSymbol(c,'access',0,0,h)
      c.fillStyle='#fff'
      c.font='600 '+h*.55+'px Manrope,Arial'
      c.textBaseline='middle'
      fitText(c,'WC',h*1.14,h*.52,h*1.38)
      c.font='500 '+h*.34+'px Manrope,Arial'
      fitText(c,'Esteetön   Tillgänglig   Accessible',h*2.7,h*.52,1003-h*2.7)
      return
    }
    if(plate==='name')return stationName(c,0,h,fi,sv)
    if(typeof plate==='object'&&'letter' in plate){
      if(plate.fascia)return hallStrip(c,0,h,fi,sv,plate.letter,plate)
      c.fillStyle='#007ac9'
      c.fillRect(0,0,1024,h)
      c.fillStyle='#fff'
      c.textBaseline='middle'
      c.textAlign='center'
      c.font='bold '+h*.86+'px Arial'
      fitText(c,plate.letter,512,h*.53,963)
      return
    }
    if(typeof plate!=='string')return exitBoard(c,0,h,[plate[0],plate[1],plate[2]],plate[3])
    if(plate==='metro')return signSymbol(c,'M',0,0,1024,h)
    c.fillStyle='#f9fbff'
    c.fillRect(0,0,1024,h)
    const cell=Math.min(h,254)
    signSymbol(c,'↑',0,(h-cell)/2,cell)
    signSymbol(c,plate,cell+2,(h-cell)/2,cell)
    if(plate==='lift'&&cell*12<1024){
      signSymbol(c,'access',1024-3*cell,0,cell)
      signSymbol(c,'escapeUp',1024-2*cell,0,cell)
      signSymbol(c,'escape',1024-cell,0,cell)
    }
    const titles=plate==='lift'?['Hissi','Hiss','Lift']:['Liput','Biljetter','Tickets']
    c.fillStyle='#101419'
    c.textBaseline='middle'
    c.textAlign='left'
    const sized=(i:number,px:number)=>['650 ','450 ','italic 450 '][i]+px+'px Manrope,Arial,sans-serif'
    const size=h*.43
    const widths=titles.map((word,i)=>{
      c.font=sized(i,size)
      return c.measureText(word).width
    })
    let x=cell*2+32
    const scale=Math.min(1,(1024-x-60)/widths.reduce((sum,w)=>sum+w,0))
    titles.forEach((word,i)=>{
      c.font=sized(i,size*scale)
      c.fillText(word,x,h*.52)
      x+=widths[i]*scale+20
    })
  }
  return {entrance,hanging,face,finish:panels.finish}
}
