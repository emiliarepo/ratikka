import {Group} from 'three'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {arcadeWindow,balconyTiles} from './paving.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'

// This is the recessed public arcade leading around the east side of the
// upper B flight, not a second station door. The packed façade blocks it
// entirely; the corridor is a provisional fit to the archived photograph
// and actual street heights, not a measured retail plan.
export const kaivotaloArcadeBuilding='b739684'
export const kaivotaloArcadeStart=[-303,4.08,-36.30] as const
export const kaivotaloArcadeBounds=[
  [-304.70,-301.30,-36.38,-23.55],
  [-311.30,-304.70,-25.62,-23.55],
  [-310.10,-306.98,-26.22,-25.62],
] as const
export const kaivotaloArcadeVertical=[3.86,7.24] as const

export function kaivotaloArcadeHeight(z:number){
  return 4.08+.12*Math.max(0,Math.min(1,(z+36.2)/10))
}
function arcadeContains(x:number,z:number,slop=0){
  return kaivotaloArcadeBounds.some(([a,b,c,d])=>x>=a-slop&&x<=b+slop&&z>=c-slop&&z<=d+slop)
}
export function centralKaivotaloArcadeContains([x,y,z]:Point){
  return arcadeContains(x,z,.025)&&Math.abs(y-kaivotaloArcadeHeight(z))<=.24
}
export function createKaivotaloArcade(){
  const group=new Group(),g=new Batch(p=>p)
  group.name='Kaivotalo · publicly walkable arcade to Metro B'
  const xs=[...new Set(kaivotaloArcadeBounds.flatMap(r=>[r[0],r[1]]))].sort((a,b)=>a-b)
  const zs=[...new Set(kaivotaloArcadeBounds.flatMap(r=>[r[2],r[3]]))].sort((a,b)=>a-b)
  const soffit=0x414442,light=0xf5ebd1
  const shop=arcadeWindow('PIZZA'),tiles=balconyTiles(),signs=concourseSigns(g,'Rautatientori','Järnvägstorget')
  signs.hanging([-303,-35.61],[0,1],kaivotaloArcadeHeight(-35.61),2.86,'platform',
    ['B','Kaivokatu','Brunnsgatan','↑'],2.74)
  const p=(x:number,z:number,h=0):Point=>[x,kaivotaloArcadeHeight(z)+h,z]
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
    const a=xs[i],b=xs[i+1],c=zs[j],d=zs[j+1],x=(a+b)/2,z=(c+d)/2
    if(!arcadeContains(x,z))continue
    tiles.floor.quad(p(a,c),p(b,c),p(b,d),p(a,d),0xcfcfca,[.69,.95,.78,.49])
    g.quad(p(a,c,2.74),p(b,c,2.74),p(b,d,2.74),p(a,d,2.74),soffit)
    const panel=(l:number,m:number,n:number,o:number)=>{
      if(l===a&&n===a&&a===-304.70&&d-c>1.17){
        shop.wall(p(n,o),p(l,m),2.68,g)
        return
      }
      g.quad(p(l,m,-.08),p(n,o,-.08),p(n,o,.32),p(l,m,.32),0x6d6761)
      for(const [low,high,tint] of [[.32,.81,0x597175],[.81,1.24,0x8e9f9a],[1.24,1.29,0x444749],
        [1.29,1.92,0x405257],[1.92,2.38,0x273431]])
        g.quad(p(l,m,low),p(n,o,low),p(n,o,high),p(l,m,high),tint,[.79,.65,.95,1.08])
      g.quad(p(l,m,2.38),p(n,o,2.38),p(n,o,2.74),p(l,m,2.74),0x6d6c6a)
      const count=Math.ceil(Math.hypot(n-l,o-m)/1.04)
      for(let j=0;j<count;j++){
        const [u,h,v]=p(l+(n-l)*j/count,m+(o-m)*j/count)
        g.box(u,h+.11,v,.038,2.42,.037,0x343233)
        g.box(u+.018,h+.11,v,.013,2.42,.043,0xa8a5a1)
      }
    }
    if(!arcadeContains(a-.02,z))panel(a,c,a,d)
    if(!arcadeContains(b+.02,z))panel(b,d,b,c)
    // The street opening and the B approach are open at their real mouths.
    if(!arcadeContains(x,c-.02)&&c!==-36.38&&c!==-26.22)panel(b,c,a,c)
    if(!arcadeContains(x,d+.02))panel(a,d,b,d)
    if(b-a>.44&&d-c>.45){
      for(let v=c;v<d-.03;v+=.145)g.box(x,kaivotaloArcadeHeight(v)+2.726,v,b-a,.017,.024,0x777977)
      for(let u=a+.05;u<b;u+=.138)
        g.quad(p(u,c,2.728),p(u+.024,c,2.728),p(u+.024,d,2.728),p(u,d,2.728),0x888684)
      for(const u of [a+(b-a)*.22,x,a+(b-a)*.78])
        g.quad(p(u-.044,c+.06,2.718),p(u+.044,c+.06,2.718),
          p(u+.044,d-.06,2.718),p(u-.044,d-.06,2.718),light)
    }
  }
  for(const z of [-34.85,-32.55,-30.45,-28.3,-26.45]){
    const y=kaivotaloArcadeHeight(z)
    g.box(-301.38,y,z,.125,2.74,.22,0xc3bdb3)
    g.box(-304.62,y+.17,z,.105,2.38,.14,0x444749)
  }
  const dispose=[shop.finish(group),g.finish(group),tiles.finish(group),signs.finish(group)],probe=eastMeshProbe(group)
  const contact:StationContact={
    floor(from,x,z){
      if(!centralKaivotaloArcadeContains([x,from[1],z]))return
      // Only the two authorized open ends receive overlap support when
      // the usual radius samples straddle the packed and authored floors.
      const support=(foot:Point,u:number,v:number)=>{
        const street=u>=-304.7&&u<=-301.3&&v>=-36.6&&v<=-36.38
        const vestibule=u>=-310.1&&u<=-306.98&&v>=-26.44&&v<=-26.22
        return (street||vestibule)&&Math.abs(foot[1]-kaivotaloArcadeHeight(v))<.2?
          kaivotaloArcadeHeight(v):undefined
      }
      return probe.contact(from,x,z,support)
    },
    obstructed(from,to){return probe.body(from,to,false)},
  }
  return {group,contact,renderedFloor:probe.renderedFloor,
    dispose(){dispose.forEach(f=>f());group.removeFromParent();group.clear()}}
}
