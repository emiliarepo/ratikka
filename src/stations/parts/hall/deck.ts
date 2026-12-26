import {ShapeUtils,Vector2} from 'three'
import type {Batch,Point} from '../platforms/frame.js'

export const planTriangles=(plan:readonly (readonly [number,number])[])=>ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])

/** The floor of a plan and the flat ceiling above it. `at` places a corner at a height above the floor. */
export function layDeck(plan:readonly (readonly [number,number])[],at:(corner:number,height?:number)=>Point,roof:number,
  floor:Batch,floorTone:number,ceiling:Batch,ceilingTone:number){
  for(const [a,b,c] of planTriangles(plan)){
    floor.quad(at(a),at(b),at(c),at(c),floorTone)
    ceiling.quad(at(a,roof),at(b,roof),at(c,roof),at(c,roof),ceilingTone)
  }
}

export interface HallFloor {y:number;plan:[number,number][];open:number[]}

export interface PanelledFloor extends HallFloor {
  windows?:readonly number[]
  guards?:readonly number[]
}

type Panel={
  edge:number
  y:number
  window:boolean
  guard:boolean
  n:number
  count:number
  x:number
  z:number
  face:(batch:Batch,low:number,high:number,color:number)=>void
}

/** Use the same edges for the room drawn here and the openings people walk through. */
export function* panelledHall(floors:readonly PanelledFloor[],roof:number,
  floor:Batch,floorTone:number,ceiling:Batch,ceilingTone:number,
  spacing:{wall:number,glass:number},finish:(panel:Panel)=>void){
  for(const {plan,y,open,windows,guards} of floors){
    yield
    const at=(i:number,h=0):Point=>[plan[i][0],y+h,plan[i][1]]
    layDeck(plan,at,roof,floor,floorTone,ceiling,ceilingTone)
    for(let edge=0;edge<plan.length;edge++){
      yield
      if(open.includes(edge))continue
      const [x,z]=plan[edge],[u,v]=plan[(edge+1)%plan.length]
      const window=windows?.includes(edge)??false,guard=guards?.includes(edge)??false
      const count=Math.ceil(Math.hypot(u-x,v-z)/(window||guard?spacing.glass:spacing.wall))
      const p=(n:number,h:number):Point=>[x+(u-x)*n/count,y+h,z+(v-z)*n/count]
      for(let n=0;n<count;n++){
        const [a,,b]=p(n,0)
        finish({edge,y,window,guard,n,count,x:a,z:b,face(batch,low,high,color){
          batch.quad(p(n,low),p(n+1,low),p(n+1,high),p(n,high),color,[.62,.65,1,1])
        }})
      }
    }
  }
}
