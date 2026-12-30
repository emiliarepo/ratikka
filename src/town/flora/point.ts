/** A point or a direction. A worker cannot load Three without a bundler, so what grows trees has this one, with the names that Three uses. */
export class Point {
  constructor(public x=0,public y=0,public z=0){}
  set(x:number,y:number,z:number){this.x=x;this.y=y;this.z=z;return this}
  copy(p:Point){return this.set(p.x,p.y,p.z)}
  clone(){return new Point(this.x,this.y,this.z)}
  add(p:Point){return this.set(this.x+p.x,this.y+p.y,this.z+p.z)}
  sub(p:Point){return this.set(this.x-p.x,this.y-p.y,this.z-p.z)}
  multiplyScalar(k:number){return this.set(this.x*k,this.y*k,this.z*k)}
  addScaledVector(p:Point,k:number){return this.set(this.x+p.x*k,this.y+p.y*k,this.z+p.z*k)}
  lerp(p:Point,t:number){return this.set(this.x+(p.x-this.x)*t,this.y+(p.y-this.y)*t,this.z+(p.z-this.z)*t)}
  crossVectors(a:Point,b:Point){return this.set(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x)}
  dot(p:Point){return this.x*p.x+this.y*p.y+this.z*p.z}
  lengthSq(){return this.dot(this)}
  length(){return Math.sqrt(this.lengthSq())}
  distanceTo({x,y,z}:Point){return Math.hypot(this.x-x,this.y-y,this.z-z)}
  normalize(){return this.multiplyScalar(1/(this.length()||1))}
  toArray(){return [this.x,this.y,this.z]}
}
