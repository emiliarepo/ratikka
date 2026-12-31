import {growth} from '../../town/flora/seasons.js'
import {species,widthOf} from '../../town/flora/trees.js'
import type {Tile} from '../../town/ground/spatial.js'
import type {Passer} from '../../render/stir/air.js'

type Plants=Pick<Tile,'plants'>
interface Tree {x:number;y:number;z:number;height:number;/** Metres from the trunk to the tips. */wide:number;evergreen:boolean;/** What still lies on it, from 0 to 1, and how much had fallen from the sky by then. */load:number;since:number;/** Whether something heavy is passing it now. */met:boolean}
export type Let=(kind:'crust'|'flour'|'drop',when:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,from:number,to:number,alpha:number)=>void
/** Metres from the eye to the last tree that answers, metres a second from which a vehicle shakes one, and how heavy it has to be: a bus or a tram. */
const REACH=46,FAST=4,HEAVY=.8
/** The share of its load that a bough lets go at once, drops of a full one, and seconds of rain or snowfall that load it again. */
const GIVES=.7,MANY=620,AGAIN=240
/** Seconds for which it goes on falling, and metres above the ground of the lowest bough over a street. */
const LASTS=1.9,CLEAR=4.4
/** How loud one tree falls on the roof above the ears, next to steady rain, and seconds until that has faded to a third. */
const PATTER=.5,FADES=.9
/** Seconds in which the trees of one stretch let go, one after the other as the tram goes by, and at least how long all is quiet after that. So it stays something that one sees two or three times on a ride. */
const CURTAIN=6,HUSH=780
/** How full a bough has to be. */
const FULL=.6
/** As many trees in a row, within so many metres, make a curtain. One alone would only drip. */
const ROW=3,ALONG=30
/** Seconds that something needs to the ground from `high` metres, if it falls `fast` in the end. As the shader of the crumbs has it. */
export function fallsFor(high:number,fast:number){
  let t=high/fast
  for(let i=0;i<4;i++)t=high/fast+(1-Math.exp(-9.8*t/fast))*fast/9.8
  return t
}

/** Metres between a tree and a vehicle, along its way, and whether the boughs reach it. */
const along=(tree:{x:number;z:number},{x,z,tx,tz}:Passer)=>Math.abs((tree.x-x)*tx+(tree.z-z)*tz),beside=(tree:Tree,{x,z,tx,tz,wide}:Passer)=>Math.abs((tree.x-x)*tz-(tree.z-z)*tx)<tree.wide+wide
/** Rain and snow that lie on the boughs beside a track or over it, until a tram or a bus shakes them down. The next one finds little left, until more has fallen. */
export function createBoughs(drop:Let,random:()=>number=Math.random){
  let groves=new WeakMap<Plants,Tree[]>(),fallen=0,due=HUSH*(.15+.4*random()),open=0,patter=0
  const grove=(tile:Plants)=>{
    let all=groves.get(tile)
    if(!all)groves.set(tile,all=tile.plants.flatMap(([x,y,z,height,name,seed])=>{
      const id=species.indexOf(name as typeof species[number])
      return height>5&&id>=0&&!(id>3&&id<7)?[{x,y,z,height,wide:height*widthOf(id)*growth(id,seed)[0]*.5,evergreen:id===2||id===3,load:1,since:-Infinity,met:false}]:[]
    }))
    return all
  }
  function shed(clock:number,tree:Tree,{x,z,tx,tz,wide,speed,bulk}:Passer,wet:number,snow:number){
    // Out of the trunk towards the vehicle.
    const across=(x-tree.x)*-tz+(z-tree.z)*tx,side=Math.sign(across)||1,off=Math.abs(across),over=Math.min(1,Math.max(.5,(tree.wide-off+wide)/2.5))
    const load=Math.min(1,tree.load+(fallen-tree.since)/AGAIN)
    if(load<FULL)return false
    const gives=load*GIVES*Math.min(1,speed/11)*bulk
    tree.load=load-gives
    tree.since=fallen
    const heavy=snow>0?snow*(tree.evergreen?1:.5):wet,n=Math.round(gives*over*heavy*MANY)
    for(let i=0;i<n;i++){
      // Most comes down in the first moment. The pool wants them in the order in which they start.
      const when=clock+LASTS*((i+random())/n)**1.6,far=tree.wide*(.2+.8*random()),u=Math.min(far,off+wide)*side,v=(random()*2-1)*Math.sqrt(Math.max(0,tree.wide**2-u*u))*.8
      const px=tree.x-tz*u+tx*v,pz=tree.z+tx*u+tz*v,high=Math.max(CLEAR,tree.height*(.4+.45*random()*(1-Math.abs(u)/tree.wide)))
      const drift=()=>(random()-.5)*.5
      if(snow>0){
        // Pieces are fewer than drops.
        if(i%3===0)drop('crust',when,px,tree.y+high,pz,drift(),0,drift(),fallsFor(high,7),.03+.07*random()**2,.025,.95)
        if(i%2===0)drop('flour',when,px,tree.y+high-.2,pz,tx*.5+drift(),0,tz*.5+drift(),1.8+1.6*random(),.18,.6+.7*random(),.1)
      }else drop('drop',when,px,tree.y+high,pz,0,0,0,fallsFor(high,9),.008+.005*random(),.009,.75)
    }
    return n>0
  }
  return {
    /** Once a picture. `wet` says how much water is on the leaves, `snow` how much of the last snowfall lies there, both from 0 to 1, and `falls` how hard it rains or snows now. */
    update(clock:number,step:number,eye:{x:number;z:number},passers:readonly Passer[],tiles:Iterable<Plants&Pick<Tile,'x'|'z'>>,wet:number,snow:number,falls:number){
      if(!(step>0&&step<.5))return
      fallen+=step*falls
      due-=step
      open-=step
      patter*=Math.exp(-step/FADES)
      if(wet<.4&&snow<.25)return
      const heavy=passers.filter(one=>one.bulk>=HEAVY&&one.speed>FAST)
      for(const tile of tiles){
        if(eye.x<tile.x-REACH||eye.z<tile.z-REACH||eye.x>tile.x+192+REACH||eye.z>tile.z+192+REACH)continue
        for(const tree of grove(tile)){
          if(!heavy.length){tree.met=false;continue}
          if(Math.hypot(tree.x-eye.x,tree.z-eye.z)>REACH)continue
          const one=heavy.find(by=>along(tree,by)<by.half+1.5&&beside(tree,by))
          const shaken=one&&!tree.met&&(open>0||due<=0&&grove(tile).filter(other=>along(other,one)<ALONG&&beside(other,one)).length>=ROW)&&shed(clock,tree,one,wet,snow)
          // Snow lands without a sound.
          if(shaken&&!snow&&heavy.some(by=>beside(tree,by)&&along(eye,by)<by.half&&Math.abs((eye.x-by.x)*by.tz-(eye.z-by.z)*by.tx)<by.wide))patter=Math.min(1,patter+PATTER*wet)
          if(shaken&&open<=0){
            open=CURTAIN
            due=HUSH*(1+random()*.5)
          }
          tree.met=!!one
        }
      }
    },
    /** How hard drops fall on the roof of the car that the ears are in, from 0 to 1. */
    get patter(){return patter},
    /** After a jump in time everything has its load again. */
    clear(){groves=new WeakMap();open=patter=0}
  }
}
