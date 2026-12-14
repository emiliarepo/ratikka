import {Group} from 'three'
import {civic,type Fabric} from '../civic/fabric.js'

export const anchor={x:4852,z:-296,radius:350}

type Front={
  name:string
  wall:readonly [number,number,number,number]
  base:number
  top:number
  brick:number
  bays:number
  doors:readonly number[]
  balconies:readonly number[]
  enclosed:boolean
}

const fronts:Front[]=[
  {name:'Koirasaarentie 21',wall:[4808.4,-247.6,4847.63,-287.9],base:12.68,top:32,
    brick:0x89796d,bays:16,doors:[13.612,46.072],balconies:[1,4,7,10,13,15],enclosed:false},
  {name:'Koirasaarentie 19',wall:[4863.15,-304.01,4896.89,-338.58],base:13.007,top:34.12,
    brick:0x67534c,bays:6,doors:[32.289],balconies:[0,1,2,3,4,5],enclosed:true},
  {name:'Koirasaarentie 19 · pääty',wall:[4896.89,-338.58,4885.83,-345.42],base:13.007,top:34.12,
    brick:0x67534c,bays:4,doors:[],balconies:[1],enclosed:false}
]

const frame=0x343638,stone=0xc9c5b9
const panes=[0x516270,0x758790,0x47535d,0x859195,0x566672,0x394550,0x737677]

function draw(f:Front,length:number,shell:Fabric,glass:Fabric,detail:boolean){
  const pitch=length/f.bays,h=(f.top-f.base-.45)/6
  shell.rect(.025,length-.025,f.base-1.6,f.top-.04,.055,f.brick)
  shell.block(.04,length-.04,.045,.24,f.top-.26,f.top-.05,stone)
  for(const x of f.doors){
    if(f.enclosed){
      shell.rect(x-4.9,x+4.9,f.base-.15,f.base+2.74,.07,frame)
      for(const sign of [-1,1]){
        for(let k=0;k<2;k++){
          const u=x+sign*(2.18+k*1.72)
          glass.rect(u-.78,u+.78,f.base+.23,f.base+2.48,.13,0x405058)
        }
      }
    }else{
      shell.rect(x-.71,x+.71,f.base+3,f.top-.34,.075,0x60554c)
      for(let j=1;j<6;j++){
        const y=f.base+j*h
        glass.rect(x-.52,x+.52,y+.27,y+h-.34,.112,0x657988)
        shell.rect(x-.53,x+.53,y+1.1,y+1.21,.145,stone)
      }
    }
    shell.rect(x-1.26,x+1.26,f.base-.15,f.base+2.78,.082,frame)
    shell.block(x-1.52,x+1.52,.07,1.22,f.base+2.79,f.base+2.96,frame)
    shell.rect(x-1.51,x+1.51,f.base+2.79,f.base+2.86,1.24,0xb18a57)
  }
  for(let i=0;i<f.bays;i++){
    const x=(i+.5)*pitch,balcony=f.balconies.includes(i)
    const width=f.enclosed?pitch*.72:balcony?2.36:i%3===0?1.18:1.88
    const l=x-width/2,r=x+width/2
    if(!f.enclosed&&f.doors.some(d=>Math.abs(x-d)<width/2+.76))continue
    if(f.enclosed){
      for(const side of [l-.19,r+.19]){
        shell.block(side-.18,side+.18,.06,1.37,f.base+3,f.top-.29,f.brick)
      }
    }
    for(let j=0;j<6;j++){
      const y=f.base+j*h,open=balcony&&j>0
      if(!j&&f.doors.some(d=>Math.abs(x-d)<width/2+1.3))continue
      const bottom=y+(open?.14:.74),top=y+h-.42
      const tint=panes[(i*3+j*5+i*j)%panes.length]
      shell.rect(l-.09,r+.09,bottom-.1,top+.1,.098,stone)
      glass.rect(l,r,bottom,top,.126,tint)
      if(detail||open){
        shell.rect(l+width*.34,l+width*.34+.085,bottom,top,.16,frame)
        shell.block(l-.1,r+.1,.08,.23,bottom-.12,bottom-.04,stone)
      }
      if(detail&&(i+j*3)%4===1){
        shell.rect(l+.025,r-.025,top-.58,top-.025,.145,0xbab5a5)
      }
      if(!open)continue
      const depth=f.enclosed?1.32:1.14
      shell.block(l,r,.065,depth,y-.06,y+.12,stone)
      const opaque=(i+2*j)%5===0
      shell.block(l,r,depth-.08,depth,y+.13,y+1.08,opaque?0xc1baaa:0x53646b)
      shell.block(l-.025,r+.025,depth-.12,depth+.045,y+1.09,y+1.18,frame)
      for(const side of [l,r]){
        shell.block(side-.035,side+.035,.15,depth-.1,y+.13,y+1.08,0x647177)
      }
      if(f.enclosed){
        shell.rect(l,r,y+1.19,y+h-.34,.18,(i+j)%3===0?0x80939e:0x657985)
        shell.rect(l,r,y+h-.59,y+h-.34,.205,0x46525b)
        glass.rect(l+.11,l+width*.29,y+1.19,y+h-.61,.215,tint)
      }
      if(detail){
        const count=f.enclosed?6:3
        for(let k=1;k<count;k++){
          const u=l+k*width/count
          shell.rect(u-.028,u+.028,y+.15,f.enclosed?y+h-.08:y+1.08,depth+.025,0xb2b5b2)
        }
      }
    }
  }
}

export function createReiheri(quality:number){
  const group=new Group()
  const models=fronts.map(f=>{
    const [x,z,u,v]=f.wall,length=Math.hypot(u-x,v-z)
    const model=civic(f.name,x,z,u-x,v-z,quality,(shell,glass,detail)=>draw(f,length,shell,glass,detail))
    group.add(model.group)
    return model
  })
  return {
    group,
    update(night:number){for(const model of models)model.update(night)},
    dispose(){for(const model of models)model.dispose()}
  }
}
