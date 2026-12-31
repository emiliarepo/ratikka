import {BLOCK,Band,Low,Noise,db,ramp} from './dsp.js'

/** Streets away at most so many cars are heard at once. */
const CARS=3
interface Far {left:number;long:number;loud:number;side:number;heavy:boolean;readonly road:Band;readonly haze:Low;readonly wheels:Low;readonly thud:Low;bump:number;fall:number}

/** The city that nobody sees. A car crosses two streets away, a lorry thuds over a manhole, and then it is still for a while: a street is never one even noise.
 * It has a chance of its own, so that everything else sounds as it did. */
export class Beyond{
  private readonly noise=new Noise(90917)
  private readonly cars:readonly Far[]
  private wait=1
  constructor(private readonly rate:number){
    this.cars=Array.from({length:CARS},()=>({left:0,long:1,loud:0,side:0,heavy:false,road:new Band(rate,420,.7),haze:new Low(rate,600),wheels:new Low(rate,120),thud:new Low(rate,85),bump:0,fall:0}))
  }
  /** `city` is how busy it is, from 0 to 1. */
  run(left:Float32Array,right:Float32Array,city:number,still=1){
    const {noise,rate}=this,dt=BLOCK/rate
    this.wait-=dt*(.25+.75*city)
    if(this.wait<=0){
      this.wait=noise.between(1.5,8)
      const car=this.cars.find(({left})=>left<=0)
      if(car){
        car.heavy=noise.chance(.22)
        car.left=car.long=noise.between(4.5,11)
        car.loud=db(noise.between(58,70)+(car.heavy?3:0))
        car.side=noise.next()
        car.road.to(noise.between(260,620)*(car.heavy?.6:1),.6)
      }
    }
    if(city<=0)return
    for(const car of this.cars){
      if(car.left<=0)continue
      // It comes from one side and leaves on the other, and is loudest between two houses.
      const shape=(u:number)=>ramp(u,0,.45)*(1-ramp(u,.5,1)),was=shape(1-car.left/car.long)
      car.left-=dt
      const u=1-car.left/car.long,step=(shape(u)-was)/BLOCK,side=car.side*(1-2*u),l=Math.sqrt(.5-.35*side),r=Math.sqrt(.5+.35*side)
      if(car.heavy&&noise.chance(dt*.9)){car.bump=noise.between(.4,1);car.fall=Math.exp(-1/(rate*noise.between(.03,.09)))}
      let e=was
      for(let i=0;i<BLOCK;i++){
        const x=noise.next(),s=still*car.loud*Math.sqrt(city)*(e+=step)*(2.2*car.haze.run(car.road.run(x))+2.6*car.wheels.run(x)+22*car.thud.run(x*(car.bump*=car.fall)))
        left[i]+=l*s
        right[i]+=r*s
      }
    }
  }
}
