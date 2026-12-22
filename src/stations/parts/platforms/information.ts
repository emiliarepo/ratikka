import type {Group} from 'three'
import {Batch,type Point,type Station} from './frame.js'
import {batchArtwork} from './finishes.js'
import {exitBanks,fitText} from './wayfinding.js'

export function stationDirectory(station:Station,line:readonly Station[]){
  return batchArtwork(512,832,p=>{
    p.fillStyle='#f6fbff';p.fillRect(0,0,512,832)
    p.fillStyle='#006da9';p.fillRect(0,0,512,103)
    p.fillStyle='#fff';p.font='bold 34px Arial';fitText(p,station.fi,22,44,455)
    p.font='28px Arial';fitText(p,station.sv,22,80,455)
    p.fillStyle='#e25225';p.fillRect(20,128,62,54)
    p.fillStyle='white';p.font='bold 40px Arial';p.fillText('M',34,170)
    p.fillStyle='#023454';p.font='bold 23px Arial';p.fillText('Metroasemat    Metrostationer',102,163)
    const gap=425/Math.max(1,line.length-1)
    p.fillStyle='#eb5327';p.fillRect(43,213,6,425)
    line.forEach((s,i)=>{
      const y=213+gap*i,here=s.id===station.id
      if(here){p.fillStyle='#ccedf6';p.fillRect(69,y-13,415,26)}
      p.fillStyle=here?'#20272b':'#ec5426';p.beginPath();p.arc(46,y,here?11:8,0,Math.PI*2);p.fill()
      p.fillStyle='#fff';p.beginPath();p.arc(46,y,5,0,Math.PI*2);p.fill()
      p.font=here?'bold 20px Arial':'20px Arial'
      p.fillStyle='#162d41';fitText(p,s.fi,84,y+7,188)
      p.fillStyle='#38556e';fitText(p,s.sv,285,y+7,198)
    })
    p.fillStyle='#216d9b';p.fillRect(0,676,512,39)
    p.fillStyle='#fff';p.font='bold 21px Arial';p.fillText('Ulos    Ut    Exit',24,704)
    exitBanks(station).forEach((exit,i)=>{
      if(!exit)return
      const [letter,fi,sv]=exit,y=726+i*49
      p.fillStyle='#036da9';p.fillRect(21,y,73,40)
      p.fillStyle='#fff';p.font='bold 26px Arial';fitText(p,letter,46,y+29,41)
      p.fillStyle='#1b3d51';p.font='21px Arial';fitText(p,fi,110,y+27,175);fitText(p,sv,294,y+27,192)
    })
  })
}

export function islandDirectory(group:Group,world:(at:Point)=>Point,station:Station,line:readonly Station[],places:readonly number[]){
  const map=stationDirectory(station,line)
  const info=new Batch(world,map)
  for(const x of places)for(const d of [-1,1]){
    const face=x+d*.109,p=(z:number,y:number):Point=>[face,y,-z*d]
    info.quad(p(-.447,.53),p(.447,.53),p(.447,1.98),p(-.447,1.98),0xffffff)
  }
  const free=info.finish(group)
  return ()=>{free();map.dispose()}
}
