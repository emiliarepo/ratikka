import type { Vector3Tuple as Point } from 'three'
import type { Batch } from '../artic/geometry.js'

type Face = (a:Point,b:Point,c:Point,d:Point,colour:number)=>void

export function panels(strip:Batch['strip'], finish:'paint'|'glow'):Face {
  return (a,b,c,d,colour)=>strip(colour,[a,b],[d,c],finish)
}

// Measure from the bottom of the knee panel, towards the driver's chair.
// The pressed faces have no backs against the console or the floor.
export function footwell(face:Face, x:number, floor:number, front:number, height:number, depth:number, direction=1){
  const at=(u:number,y:number,z:number):Point=>[x+direction*u,floor+y,front+direction*z]
  const rubber=0x1a2026, lip=0x808689, recess=0x0d1116
  function fascia(colour:number,u:number,y:number,w:number,h:number,z:number){
    const l=u-w/2,r=u+w/2
    face(at(l,y,z),at(r,y,z),at(r,y+h,z),at(l,y+h,z),colour)
  }
  function tread(colour:number,u:number,w:number,z:number,end:number,y:number,up=y){
    const l=u-w/2,r=u+w/2
    face(at(l,y,z),at(l,up,end),at(r,up,end),at(r,y,z),colour)
  }

  // Recessed heater with angled blades, and the folded cover over its loom.
  fascia(0x303940,0,0,.54,height,.002)
  fascia(recess,0,height-.224,.447,.177,.005)
  for(let i=0;i<6;i++){
    const y=height-.21+i*.026
    tread(0x737d80,0,.417,.007,.021,y,y-.008)
    fascia(0x46525a,0,y-.014,.417,.006,.021)
  }
  for(const s of [-1,1]){
    fascia(recess,s*.245,0,.046,height,.006)
    fascia(0x48525c,s*.245,0,.038,height,.026)
    const edge=s*.226,fold=s*.222
    face(at(edge,0,.026),at(fold,0,.006),at(fold,height,.006),at(edge,height,.026),lip)
    for(const y of [.054,height-.053])fascia(0x13181a,s*.245,y,.01,.01,.028)
  }
  // Brushed kick plate. Short heel marks cluster over the two shoes.
  fascia(0x626969,0,.036,.436,.191,.007)
  fascia(0x959b99,0,.222,.435,.005,.009)
  for(const s of [-1,1])for(let i=0;i<8;i++){
    const u=s*.113+.046*Math.sin(i*17),y=.078+.017*i+.002*Math.cos(i*23+s),v=u+.035+.022*Math.cos(i*9)
    face(at(u,y,.01),at(v,y+.012,.01),at(v,y+.015,.01),at(u,y+.001,.01),i%3?0x484e50:0xa1a3a0)
  }

  // A ribbed rubber runner with a polished threshold and a raked footboard.
  tread(rubber,0,.54,0,depth,.006)
  for(let i=-11;i<=11;i++)tread(0x333a40,i*.021,.009,.21,depth-.024,.008)
  tread(0x505859,0,.528,depth-.022,depth-.006,.009)
  tread(0x94948b,-.093,.204,depth-.015,depth-.009,.011)
  const slope=(z:number)=>.154-.49*z
  tread(recess,0,.43,.033,.272,slope(.033),slope(.272))
  fascia(0x343d41,0,.007,.43,slope(.272)-.007,.272)
  for(const s of [-1,1]){
    const u=s*.11
    tread(lip,u,.173,.046,.255,slope(.046)+.002,slope(.255)+.002)
    tread(0x272d31,u,.16,.054,.247,slope(.054)+.004,slope(.247)+.004)
    for(let i=0;i<7;i++){
      const z=.067+.025*i
      tread(0x535c60,u,.144,z,z+.012,slope(z)+.008,slope(z+.012)+.008)
    }
  }
}
