const compact=new Set(['1','1T','2','3','4','5','5T','6','7','8','9','10'])
export function shortPlatforms(line:string|undefined){
  return line!==undefined&&compact.has(line)
}
