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
