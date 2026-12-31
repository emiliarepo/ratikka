import * as T from 'three'
import {packSurface} from '../../../render/packed.js'
import {Batch,group,paint,xyz,type Point,type LinePose} from '../../../render/mesh.js'
import {Wall,site,stone,brick,shade,bronze,brass,clay,copper,ivory} from './site.js'
import {arcade,entrance} from './shops.js'
import {clock,sign} from './clock.js'
import {onMains} from '../../../render/dress.js'

export const replacedIds:string[]=['b739700']

// First bay on Aleksi immediately west of Keskuskatu. Centre of glazing,
// outward normal and +x of a display as viewed from the pavement.
const aleksi=new Wall(new Batch(),new Batch(),site[1],site[2])
const bays=8,pitch=(aleksi.length-1.6)/bays,centre=.8+pitch/2
const bottom=aleksi.ground(centre)+.39,top=site[2][2]+3.66-.13
export const jouluikkuna={
  center:aleksi.point(centre,(bottom+top)/2,0),
  normal:[aleksi.pose.tx,0,aleksi.pose.tz] as Point,
  right:[aleksi.pose.tz,0,-aleksi.pose.tx] as Point,
  width:pitch-.9,height:top-bottom
}

function bay(w:Wall,x:number,width:number,lights:number,id:number){
  w.panel(x,width,10.94,25.9,-.31,shade)
  const pane=width/lights
  for(let i=0;i<lights;i++){
    const u=x-width/2+(i+.5)*pane
    for(let row=0;row<4;row++){
      const lo=11.14+row*3.65,hi=lo+2.67,k=(id*7+i+row*11)%13
      const lit=(k===3||k===4||k===9)&&row!==3
      w.panel(u,pane-.074,lo,hi,-.264,lit?0x976849:[0x39464d,0x535e60,0x465661][k%3],lit?w.glow:w.shell)
      w.panel(u,pane-.087,hi-.65,hi-.09,-.25,lit?0xe8b573:[0x829397,0x768584,0x596869][k%3],lit?w.glow:w.shell)
      if(lit)w.panel(u,pane*.64,hi-.44,hi-.36,-.23,ivory,w.glow)
    }
    if(i>0)w.box(u-pane/2,.095,11,25.26,-.013,-.31,bronze)
  }
  for(const s of [-1,1])w.jamb(x+s*width/2,11,25.77,.05,-.36,clay)
  for(let j=0;j<4;j++){
    const y=13.93+j*3.65
    w.panel(x,width,y,y+.63,-.223,0x503b35)
    w.panel(x,width,y+.05,y+.116,-.206,0x896150)
  }
}

function upper(w:Wall,count:number,portal:boolean,marker:boolean){
  const L=w.length
  w.box(L/2,L,10.78,11.02,.16,-.51,stone)
  w.panel(L/2,L,11,28.46,-.37,clay)
  w.box(L/2,L,25.26,28.45,.019,-.37,brick)
  if(portal){
    bay(w,L/2,10.32,7,10)
    // Two projecting, copper-banded lanterns flank the principal window.
    for(const s of [-1,1]){
      const x=L/2+s*7.61
      w.box(x,(L-10.32)/2,10.98,25.84,.045,-.41,brick)
      for(let j=0;j<19;j++){
        const y=11.07+j*.758
        for(const side of [-1,1]){
          const a=x+side*.41
          w.glow.quad(w.point(a,y,.065),w.point(x,y,.5),w.point(x,y+.67,.5),w.point(a,y+.67,.065),j%3===0?0xc39556:0x9f7047)
          w.shell.beam(w.point(a,y,.065),w.point(x,y,.5),.117,.12,copper)
        }
      }
      w.box(x,.076,11,25.68,.54,.42,bronze)
      w.box(x,1.19,25.54,25.8,.58,-.06,copper)
    }
  }else if(marker){
    w.box(L/2,L,11,25.47,.05,-.36,brick)
    w.box(L/2,1.99,11.09,25.99,.23,.015,bronze)
    for(const s of [-1,1]){
      w.box(L/2+s*1.03,.075,11.03,26,.28,.02,brass)
      for(let j=0;j<10;j++)w.panel(L/2+s*1.34,.28,11.3+1.48*j,12.41+1.48*j,.07,clay)
    }
    sign(w,L/2,18.55,.37,1.285,true)
  }else{
    const step=L/count
    for(let i=0;i<count;i++){
      const u=(i+.5)*step
      bay(w,u,step-1.16,4,i)
      for(const s of [-1,1])w.box(u+s*(step/2-.29),.58,10.95,25.43,.045,-.38,brick)
      w.box(u,.19,11,25.42,.09,-.29,brick)
      w.box(u-step/2+.065,.132,11,25.46,.096,-.06,clay)
      for(let j=0;j<4;j++)w.panel(u-step/2+.17+j*.095,.05,23.79,25.13,.062,shade)
    }
  }
  w.box(L/2,L,25.41,25.61,.14,-.2,clay)
  const n=Math.floor(L/1.26)
  for(let i=0;i<n;i++){
    const x=(i+.5)*L/n
    w.panel(x,.82,26.39,27.87,.046,shade)
    w.panel(x,.69,26.48,27.69,.06,i%7===0?0xb49565:0x76898e)
  }
  for(const [y,h,d,c] of [[28,28.19,.18,shade],[28.19,28.39,.38,stone],[28.39,28.55,.53,copper]]){
    w.box(L/2,L,y,h,d,-.5,c)
  }
}

function roof(walls:Wall[]){
  const shell=walls[0].shell,mid:Point=[-217,42.7,161]
  // Step back the attic and carry the hips to the flat roof at +42.7.
  const ledge:Point[]=[[-178.5,28.52,192.35],[-181.5,28.52,127],[-222.6,28.52,128.61],
    [-241.7,28.52,134.25],[-266.9,28.52,154.3],[-262.4,28.52,160.4],
    [-227.8,28.52,207.4],[-210.82,28.52,194.66],[-205.14,28.52,193.64]]
  const rim:Point[]=[[-185.5,42.7,192.6],[-188.2,42.7,134.9],[-222.7,42.7,136.2],
    [-238.1,42.7,142.6],[-257.1,42.7,156.6],[-250.3,42.7,165.8],
    [-222.3,42.7,203.3],[-210.82,42.7,194.66],[-205.14,42.7,193.64]]
  for(const [i,w] of walls.entries()){
    const j=(i+1)%walls.length,a=ledge[i],b=ledge[j],c=rim[j],d=rim[i]
    const attic=new Wall(shell,w.glow,[a[0]+300,200-a[2],0],[b[0]+300,200-b[2],0])
    const L=attic.length
    shell.quad(w.point(0,28.52,0),w.point(w.length,28.52,0),b,a,copper)
    attic.panel(L/2,L,28.51,33.78,0,brick)
    if(i<6){
      const count=Math.max(2,Math.round(L/3.8))
      for(let k=0;k<count;k++){
        const x=(k+.5)*L/count
        attic.box(x,2.06,28.56,31.89,.44,-.05,shade)
        attic.panel(x,1.84,28.7,31.76,.46,0x71858c)
        attic.panel(x,.12,28.7,31.76,.48,bronze)
        attic.panel(x,1.85,30.9,31,.49,bronze)
        attic.box(x,2.47,31.89,32.07,.6,-.04,stone)
        for(const s of [-1,1])shell.beam(attic.point(x+s*1.25,32.03,.54),attic.point(x,32.39,.54),.31,.14,copper)
        for(let l=-1;l<=1;l++)attic.panel(x+l*.93,.54,32.59,33.54,.02,0x634741)
      }
    }
    attic.box(L/2,L,33.59,33.83,.24,-.12,copper)
    const p=attic.point(0,33.77,0),q=attic.point(L,33.77,0)
    shell.quad(p,q,c,d,copper)
    if(i<6)for(let k=1;k<L;k+=1.36){
      const t=k/L
      shell.beam(attic.point(k,33.79,.02),[d[0]+(c[0]-d[0])*t,42.75,d[2]+(c[2]-d[2])*t],.055,.084,0x749088)
    }
    const idx=shell.p.length/3
    for(const v of [mid,d,c])shell.vertex(v,0x516561)
    shell.i.push(idx,idx+1,idx+2)
  }
  // Surveyed chimney and lantern on the sheltered roof, visible from the west.
  const tower:LinePose={x:-222.35,y:0,z:179.65,tx:.232,tz:-.973}
  for(const [a,b,r,col] of [[42.55,54,6,clay],[54,59.58,5.62,brick],[59.58,60.12,6.18,shade],[60.12,60.5,6.35,copper]])
    shell.axis(tower,0,(a+b)/2,0,r,b-a,r*.88,col)
  for(const s of [-1,1])for(let i=-1;i<=1;i++){
    shell.axis(tower,i*1.33,57,s*2.5,.7,3.54,.13,shade)
    shell.axis(tower,s*2.82,57,i*1.29,.15,3.54,.67,shade)
  }
  shell.axis(tower,9,44,7,20,2.73,6.6,0x697975)
  for(let i=0;i<12;i++){
    const x=i*1.61+.15
    for(const side of [-1,1]){
      shell.beam(xyz(tower,x,48.7,7),xyz(tower,x,45.36,7+side*3.3),1.53,.1,0x829a9e)
    }
  }
}

export function createStocka(){
  const root=group('Stockmann'),shell=new Batch(),lit=new Batch()
  const walls=site.map((a,i)=>new Wall(shell,lit,a,site[(i+1)%site.length]))
  const counts=[12,bays,1,6,1,10]
  for(const [i,w] of walls.entries()){
    if(i>=6){
      w.panel(w.length/2,w.length,3.65,28.53,0,shade)
      continue
    }
    if(i===2)entrance(w)
    else arcade(w,counts[i],[5,4,-1,2,0,5][i],i*5)
    upper(w,counts[i],i===2,i===4)
  }
  roof(walls)
  const time=clock(walls[2])
  const surface=paint(),light=onMains(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  const body=shell.add(root,surface,'Frosterus',true)
  if(body)packSurface(body.geometry)
  const windows=lit.add(root,light,'Näyteikkunat')
  if(windows)windows.geometry.deleteAttribute('normal')
  root.add(time.mesh)
  function update(night:number,clockSeconds:number){
    const t=T.MathUtils.clamp(night,0,1)
    light.color.setRGB(.89+.41*t,.89+.18*t,.91-.21*t)
    time.update(clockSeconds)
  }
  update(0,0)
  return {group:root,update,dispose(){
    root.userData.dispose()
    time.dispose()
    surface.dispose()
    light.dispose()
  }}
}
