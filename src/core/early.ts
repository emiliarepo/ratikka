interface Source {readonly roles:readonly string[],checked(name:string):Promise<ArrayBuffer>}

/** Ask a source for files that it is going to be asked for later. The first reader of each gets that answer.
 * It is not kept for a second reader, and after a failure the first one asks again. */
export function askEarly<S extends Source>(source:S,names:readonly string[]):S{
  const asked=new Map<string,Promise<ArrayBuffer>>()
  for(const name of names)if(source.roles.includes(name)){
    const answer=source.checked(name)
    // Whoever needs the file hears of the failure.
    answer.catch(()=>{})
    asked.set(name,answer)
  }
  return {...source,checked(name:string){
    const answer=asked.get(name)
    asked.delete(name)
    return answer?answer.catch(()=>source.checked(name)):source.checked(name)
  }}
}

/** Share verified startup reads across callers without retaining bytes after `stop()`. */
export function dedupeReads<S extends {checked(name:string):Promise<ArrayBuffer>}>(source:S){
  const seen=new Map<string,Promise<ArrayBuffer>>()
  let active=true
  return {
    source:{...source,checked(name:string){
      if(!active)return source.checked(name)
      const hit=seen.get(name)
      if(hit)return hit
      const answer=source.checked(name).catch(error=>{seen.delete(name);throw error})
      seen.set(name,answer)
      return answer
    }},
    stop(){
      active=false
      seen.clear()
    },
  }
}
