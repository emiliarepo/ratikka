import type {StreetPerson} from '../people/index.js'

/** Seconds in which somebody who comes into view takes shape, and in which somebody who leaves it dissolves. */
export const FADE=1

/** Whoever is this many metres further on in the next update has not walked or ridden there. */
export const JUMP=25

/** Metres beside the picture from which neither a person nor their shadow is seen. */
export const UNSEEN=2.5

type Spot={x:number;y:number;z:number}
/** How many metres a point lies outside the picture of an eye that looks along `forward`. `half` is half the width of the picture at a distance of one. */
export function besideOf(eye:Spot,forward:Spot,half:number){
  const flat=Math.hypot(forward.x,forward.z)||1
  return (p:Spot)=>{
    const dx=p.x-eye.x,dz=p.z-eye.z,depth=dx*forward.x+(p.y-eye.y)*forward.y+dz*forward.z
    return depth<-UNSEEN?Infinity:Math.abs(dx*forward.z-dz*forward.x)/flat-half*Math.max(0,depth)
  }
}

/** Lets nobody pop in or out. Newcomers on the street wait until whoever left has gone, so that the limit holds.
 * Beside the picture they come and go at once. */
export function createFade<P extends StreetPerson>(){
  const shown=new Map<number,{person:P;share:number}>()
  let previous=NaN,x=NaN,z=NaN
  return (people:readonly P[],clock:number,limit:number,beside?:(p:Spot)=>number,eye?:{x:number;z:number}):P[]=>{
    const unseen=(p:Spot)=>!!beside&&beside(p)>UNSEEN
    const dt=clock-previous,step=dt/FADE,here=new Set(people.map(p=>p.id)),drawn:P[]=[]
    previous=clock
    // After a jump everybody is simply there.
    const cut=!(dt>=0&&dt<=1)||!!eye&&Math.hypot(eye.x-x,eye.z-z)>JUMP
    if(eye){x=eye.x;z=eye.z}
    if(cut)shown.clear()
    for(const [id,row] of shown)if(!here.has(id)){
      const {person}=row
      row.share-=step
      if(person.aboard||row.share<=0||unseen(person)){shown.delete(id);continue}
      const way=Math.abs(person.speed)*dt
      row.person={...person,x:person.x-Math.sin(person.yaw)*way,z:person.z-Math.cos(person.yaw)*way}
    }
    for(const person of people){
      let row=shown.get(person.id)
      if(row){
        row.person=person
        row.share=person.aboard||unseen(person)?1:Math.min(1,row.share+step)
      }else{
        if(!person.aboard&&shown.size>=limit)continue
        shown.set(person.id,row={person,share:cut||person.aboard||unseen(person)?1:0})
      }
    }
    for(const {person,share} of shown.values())drawn.push(share<1?{...person,fade:share}:person)
    return drawn
  }
}
