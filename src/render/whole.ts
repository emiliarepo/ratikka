/** A shape is left out while its shader is being built ahead. Behind a loading cover, draw
 * until nothing is, or a player would see an empty platform fill with people. */
export async function untilWhole(display:{readonly missed:number},draw:()=>void,patience=8000,now=()=>performance.now()){
  for(const end=now()+patience;display.missed&&now()<end;draw())await new Promise(resolve=>setTimeout(resolve,20))
}
