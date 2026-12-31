/** Most cars whose two lamps shine each by itself, and the seconds in which one of them changes over. */
const MOST=6,CHANGE=1
interface Known {two:number;d:number;seen:boolean}
/** Close by, a car lights the road with two beams. Further off one lamp in its middle gives the light of both, which costs half as much. A car changes over slowly
 * and its light as a whole stays the same, so nobody sees one car take the place of another. */
export function createPairs(){
  const known=new Map<number,Known>()
  let last=0,step=0,edge=Infinity
  return {
    begin(time:number){
      step=Math.min(Math.abs(time-last),.25)/CHANGE
      last=time
      for(const one of known.values())one.seen=false
    },
    /** The share of the light of this car that comes from two lamps, `d` metres squared from the eye. */
    of(id:number,d:number){
      const one=known.get(id),goal=d<=edge?1:0
      if(!one){
        known.set(id,{two:goal,d,seen:true})
        return goal
      }
      one.d=d
      one.seen=true
      return one.two=one.two<goal?Math.min(goal,one.two+step):Math.max(goal,one.two-step)
    },
    finish(){
      for(const [id,{seen}] of known)if(!seen)known.delete(id)
      const all=[...known.values()].map(one=>one.d).sort((a,b)=>a-b)
      edge=all.length>MOST?all[MOST-1]:Infinity
    },
  }
}
