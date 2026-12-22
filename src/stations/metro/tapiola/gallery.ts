import {add,normal,point,unit,dist,type Plan} from '../../parts/access/passage.js'
import type {Batch,Point} from '../../parts/platforms/frame.js'
import type {Gallery} from './layout.js'
import {cross} from './cells.js'

export function eastWall(room:Gallery,a:Point,b:Point){
  if(room.kind!=='east')return
  const [,turn,head]=room.waypoints
  const d=unit([turn[0],turn[2]],[head[0],head[2]])
  const along=(b[0]-a[0])*d[0]+(b[2]-a[2])*d[1]
  if(Math.abs(along)>20)return along>0?'rock':'glass'
}

export function galleryEdge(a:Point,b:Point,east=false){
  const origin:Plan=[a[0],a[2]],end:Plan=[b[0],b[2]],u=unit(origin,end),v=normal(u)
  const length=dist(origin,end),rock=east||u[0]<-.8,rail=rock?.36:.145
  const p=(s:number,h:number,inset=0)=>point(add(add(origin,u,s),v,inset),a[1]+h)
  return {length,rock,p,rail}
}

export function gallerySide(plain:Batch,stone:Batch,glass:Batch,a:Point,b:Point,platform:Point[],east=false){
  const [sw,se,ne,nw]=platform
  const overTrack=(q:Point)=>cross(sw,nw,q)>0&&cross(ne,se,q)>0
  const {length,rock,p,rail}=galleryEdge(a,b,east),roof=east?3.47:3.13
  const count=Math.ceil(length/1.53)
  for(let i=0;i<count;i++){
    const start=i*length/count,end=(i+1)*length/count
    const band=(l:number,h:number,d:number,tint:number,light?:number[])=>
      plain.quad(p(start,l,d),p(end,l,d),p(end,h,d),p(start,h,d),tint,light)
    if(rock){
      const samples=Math.max(2,Math.round((end-start)/.26))
      const q=(j:number,k:number)=>{
        const x=start+(end-start)*j/samples,h=k*roof/9
        const base=p(x,h),phase=base[0]*2.33+.65*Math.sin(h*2.7+base[2])+.23*Math.sin(base[0]*6.4-h)
        const rough=Math.sin(phase)+.63*Math.cos(phase*2.15+h*3)
        const d=.082+.039*rough+.38*(h/roof)**3
        const angle=(j/samples-.5)*3.95/(1+h*.24)+.34*rough
        const uplight=Math.exp(-(angle**2))
        return {p:p(x,h,d),l:.32+rough*.084+uplight*(.52+h*.097)+h*.048}
      }
      for(let j=0;j<samples;j++)for(let k=0;k<9;k++){
        const l=q(j,k),r=q(j+1,k),t=q(j+1,k+1),d=q(j,k+1)
        stone.quad(l.p,r.p,t.p,d.p,0xe1dbc7,[l.l,r.l,t.l,d.l],.097,.125)
        if(!i&&!j)stone.quad(p(0,k*roof/9),l.p,d.p,p(0,(k+1)*roof/9),0x726d64)
        if(i===count-1&&j===samples-1)stone.quad(r.p,p(length,k*roof/9),p(length,(k+1)*roof/9),t.p,0x726d64)
      }
      plain.quad(p(start,.012),p(end,.012),p(end,.012,rail),p(start,.012,rail),0x554f48)
      const x=(start+end)/2
      for(const [w,h,c] of [[.096,.016,0x909597],[.072,.022,0xfffcf6]]){
        plain.quad(p(x-w,h,.244-w),p(x+w,h,.244-w),p(x+w,h,.244+w),p(x-w,h,.244+w),c)
      }
      band(0,.084,rail,0x545450)
    }else{
      band(-.13,.089,0,0x383939)
      if(overTrack(p(start,0))&&overTrack(p(end,0))){
        glass.quad(p(start,.089),p(end,.089),p(end,3.027),p(start,3.027),0x8fa6ab,[.31,.48,.88,.71])
      }else{
        band(.089,2.85,0,0xf0f0ed,[.49,.62,.75,.7])
        band(2.85,3.027,0,0xf0f0ed,[.7,.75,1.34,1.29])
      }
      band(3.027,3.13,0,0x242525)
      const pipe=(j:number,h:number)=>p(start+.065*Math.sin(j*Math.PI/6),h,.083+.065*Math.cos(j*Math.PI/6))
      for(let j=0;j<12;j++){
        const light=.5+.4*Math.sin(j*Math.PI/6)
        plain.quad(pipe(j,0),pipe(j+1,0),pipe(j+1,3.122),pipe(j,3.122),0x6a6c68,[light*.8,light*.8,light,light])
      }
    }
    const [x,y,z]=p(start,0,rail)
    plain.box(x,y,z,.03,.992,.03,0x9ca5a8)
    for(const h of (rock?[.989]:[.784,.989])){
      band(h-.025,h+.018,rail+.019,0xb8b8b2,[.23,.23,1,1])
      plain.quad(p(start,h+.018,rail-.021),p(end,h+.018,rail-.021),
        p(end,h+.018,rail+.021),p(start,h+.018,rail+.021),0xd6d2c9)
    }
  }
}

export function galleryLights(plain:Batch,room:Gallery){
  const [a,b]=room.waypoints,{p,length}=galleryEdge(a,b)
  for(let i=0;i<Math.floor(length/2.5);i++){
    const s=i*2.5+1.25
    plain.quad(p(s-.039,3.104,-room.half),p(s+.039,3.104,-room.half),
      p(s+.039,3.104,room.half),p(s-.039,3.104,room.half),0x585955)
    for(const d of [-.95,.95])plain.quad(p(s-.041,3.091,d-.39),p(s+.041,3.091,d-.39),
      p(s+.041,3.091,d+.39),p(s-.041,3.091,d+.39),0xfdfefb)
  }
}

export function galleryGuards(boundary:{room:Gallery;a:Point;b:Point}[]){
  // Walls below the street have no doors in them, so each one keeps the eye clear of its face.
  const rails=boundary.filter(({a,room})=>room.kind==='overlook'||a[1]<0).map(({a,b,room})=>{
    const railed=room.kind==='overlook'||eastWall(room,a,b)==='rock',edge=galleryEdge(a,b,room.kind==='east')
    const {p,length}=edge,rail=railed?edge.rail:0
    const [x,y,z]=p(0,0,rail),[u,,v]=p(length,0,rail)
    return {x,y,z,u:u-x,v:v-z,length,behind:railed?.55:.15,clear:railed?.23:.3}
  })
  return ([x,y,z]:Point)=>rails.some(r=>{
    if(Math.abs(y-r.y)>.2)return false
    const along=((x-r.x)*r.u+(z-r.z)*r.v)/r.length
    const inward=((z-r.z)*r.u-(x-r.x)*r.v)/r.length
    return along>=-.14&&along<=r.length+.14&&inward<r.clear&&inward>-r.behind
  })
}
