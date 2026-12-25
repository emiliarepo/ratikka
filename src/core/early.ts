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
