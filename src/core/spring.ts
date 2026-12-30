/** A value that follows its goal without overshoot, exact for any step length. */
export class Spring{
  value=0
  speed=0
  constructor(private readonly rate:number){}
  set(value:number){this.value=value;this.speed=0}
  step(goal:number,dt:number){
    const x=this.value-goal,e=Math.exp(-this.rate*dt),v=this.speed+this.rate*x
    this.value=goal+(x+v*dt)*e
    this.speed=(this.speed-this.rate*v*dt)*e
  }
}
