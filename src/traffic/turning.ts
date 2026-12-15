// A collision-free placement can still leave both drivers unable to
// start. Match the first two body samples in request() and the two-metre
// stopping buffer in tick(). A one-way queue is safe to admit.
export function trapsPair<P,A extends {p:P}>(a:A,b:A,sample:(actor:A,d:number)=>P,
  overlaps:(p:P,q:P,margin:number)=>boolean){
  function blocked(driver:A,other:A){
    return overlaps(sample(driver,1),other.p,.32)||overlaps(sample(driver,2),other.p,.32)
  }
  return blocked(a,b)&&blocked(b,a)
}
