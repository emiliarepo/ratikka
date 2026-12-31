import {Group,type PerspectiveCamera} from 'three'
import {readHouses,FarHouses} from '../../town/far/houses.js'
import {FarLand} from '../../town/far/ground.js'
import {GAPS,paintRegion} from './region.js'
import {shoreLight} from '../../town/far/shore.js'
import {inflate} from '../../town/ground/skyline-squares.js'
import {readLight} from '../../ui/map/light.js'
import {createLampDots} from '../../render/optics/lamp-dots.js'
import type {Stage} from '../stage.js'

/** The file with every house of the region. A city without it has no view from above. */
export const HOUSES='houses.rc'
/** Metres between two points of the picture of the ground, and how far the city and the far city overlap. */
const TEXEL=8,SOFT=160
const TILE=192
/** Milliseconds of a picture that the building of the far city may take. */
const SLICE=6

/** Everything beyond the streets that the city has in detail: all houses, the ground and every street lamp. Nobody loads it before the first look from above. */
export class FarCity {
  readonly group=new Group()
  private houses?:FarHouses
  private land?:FarLand
  private dots?:ReturnType<typeof createLampDots>
  private shore?:ReturnType<typeof shoreLight>
  /** All of it stands. */
  ready=false
  private over=false
  readonly loading:Promise<void>
  constructor(private readonly stage:Stage){
    this.group.name='Far city'
    this.group.visible=false
    this.loading=this.load()
  }
  private async load(){
    const {stage}=this,{far,meta,sky,places}=stage,{u}=sky
    let due=performance.now()+SLICE
    const rest=async()=>{
      if(performance.now()<due)return
      await new Promise(requestAnimationFrame)
      due=performance.now()+SLICE
    }
    const [bytes,light]=await Promise.all([far.stored(HOUSES).then(inflate),readLight(GAPS)])
    const lamps:(readonly [x:number,z:number,power:number])[]=[],heads:Parameters<ReturnType<typeof createLampDots>['add']>[0][]=[]
    const [left,top,right,bottom]=meta.bounds,shine=places()
    if(shine)for(let i=Math.floor(left/TILE);i<right/TILE;i++){
      for(let k=Math.floor(top/TILE);k<bottom/TILE;k++)for(const lamp of shine(i+'_'+k)??[]){lamps.push([lamp[0],lamp[2],1]);heads.push(lamp)}
      await rest()
      if(this.over)return
    }
    const paint=paintRegion(light.ways,meta.bounds,lamps,TEXEL)
    let step=paint.next()
    while(!step.done){
      await rest()
      if(this.over)return
      step=paint.next()
    }
    const land=this.land=new FarLand(step.value,far.land,u)
    this.group.add(land.mesh)
    const list=readHouses(new Uint8Array(bytes).slice().buffer),houses=this.houses=new FarHouses(u,land.map,meta.bounds)
    for(const square of list.squares){
      houses.add(list,square)
      await rest()
      if(this.over)return
    }
    this.group.add(houses.group)
    const {data,width}=land.map.image as {data:Uint8Array;width:number},shore=this.shore=shoreLight(lamps.map(([x,z])=>[x,z] as const),(x,z)=>data[4*(Math.floor((z-top)/TEXEL)*width+Math.floor((x-left)/TEXEL))]>128,u)
    this.group.add(shore.mesh)
    await rest()
    if(this.over)return
    const dots=this.dots=createLampDots(heads.length,u.haze)
    dots.begin()
    for(const head of heads)dots.add(head)
    dots.end()
    this.group.add(dots.mesh)
    stage.scene.add(this.group)
    this.ready=true
  }
  /** `reach` is how far the city itself stands around `middle`, and `up` how far the eye has left the street, from 0 to 1. */
  show(eye:PerspectiveCamera,height:number,middle:{x:number;z:number},reach:number,up:number,night:number){
    const {houses,land,dots}=this
    this.group.visible=this.ready&&up>0
    if(!houses||!land||!dots||!this.group.visible)return
    houses.look(eye.position,2*Math.tan(eye.fov*Math.PI/360)/height)
    houses.leave(middle.x,middle.z,Math.max(0,reach-SOFT),SOFT)
    land.middle.value.set(middle.x,middle.z)
    land.inner.value=Math.max(0,reach-SOFT)
    dots.night.value=night*.85*up
    if(this.shore){this.shore.pixel.value=2*Math.tan(eye.fov*Math.PI/360)/height;this.shore.time.value=performance.now()/1000}
  }
  dispose(){
    this.over=true
    this.stage.scene.remove(this.group)
    this.houses?.dispose()
    this.land?.dispose()
    this.dots?.dispose()
    this.shore?.dispose()
    this.ready=false
  }
}
