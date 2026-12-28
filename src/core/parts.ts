/** Adds up how long the parts of a longer step take, for one line in the game's log. */
export function createParts(now=()=>performance.now()){
  const spent=new Map<string,number>()
  const add=(name:string,ms:number)=>{spent.set(name,(spent.get(name)??0)+ms)}
  return {
    /** Do some work that does not wait for anything. */
    of<T>(name:string,work:()=>T):T{
      const began=now()
      try{return work()}finally{add(name,now()-began)}
    },
    /** Wait for something. Others may work meanwhile. */
    async wait<T>(name:string,work:Promise<T>):Promise<T>{
      const began=now()
      try{return await work}finally{add(name,now()-began)}
    },
    /** The parts so far, to go behind the name of a step. Starts over. */
    told(){
      const line=[...spent].map(([name,ms])=>name+' '+Math.round(ms)).join(', ')
      spent.clear()
      return line&&' · '+line+' ms'
    },
  }
}
export type Parts=ReturnType<typeof createParts>
