interface Spot {x:number;y:number;z:number;radius:number}
let spots:readonly Spot[]=[]
/** Places that a scene needs to itself. Bystanders there are not drawn until it ends. */
export function keepClear(next:readonly Spot[]):void {spots=next}
export function cleared(x:number,y:number,z:number):boolean {
  return spots.some(s=>Math.abs(y-s.y)<2.5&&(x-s.x)**2+(z-s.z)**2<s.radius**2)
}
