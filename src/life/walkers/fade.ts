import type {StreetPerson} from '../people/index.js'

/** Seconds in which somebody who comes into view takes shape, and in which somebody who leaves it dissolves. */
export const FADE=1

/** Lets nobody pop in or out. Newcomers on the street wait until whoever left has gone, so that the limit holds. */
export function createFade<P extends StreetPerson>(){
  const shown=new Map<number,{person:P;share:number}>()
  let previous=NaN
  return (people:readonly P[],clock:number,limit:number):P[]=>{
    const dt=clock-previous,step=dt/FADE,here=new Set(people.map(p=>p.id)),drawn:P[]=[]
    previous=clock
    // After a jump everybody is simply there.
    const cut=!(dt>=0&&dt<=1)
    if(cut)shown.clear()
    for(const [id,row] of shown)if(!here.has(id)){
      const {person}=row
      row.share-=step
      if(person.aboard||row.share<=0){shown.delete(id);continue}
      const way=Math.abs(person.speed)*dt
      row.person={...person,x:person.x-Math.sin(person.yaw)*way,z:person.z-Math.cos(person.yaw)*way}
    }
    for(const person of people){
      let row=shown.get(person.id)
      if(row){
        row.person=person
        row.share=person.aboard?1:Math.min(1,row.share+step)
      }else{
        if(!person.aboard&&shown.size>=limit)continue
        shown.set(person.id,row={person,share:cut||person.aboard?1:0})
      }
    }
    for(const {person,share} of shown.values())drawn.push(share<1?{...person,fade:share}:person)
    return drawn
  }
}
