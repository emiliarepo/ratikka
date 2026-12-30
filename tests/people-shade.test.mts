import test from 'node:test'
import assert from 'node:assert/strict'
import {buildFigure,type Detail} from '../web/life/people/body/figure.js'
import {lookOf} from '../web/life/people/body/look.js'
import {UNIT,type Form} from '../web/life/people/body/clay.js'
import {shadeOf} from '../web/life/people/body/shade.js'
import {rooms} from '../web/life/people/skin.js'

const GRAIN=.075
/** Lowest and highest place along each axis of the corners that are named. */
const reach=({position}:Form,list:ArrayLike<number>)=>[0,1,2].flatMap(axis=>{
  let low=Infinity,high=-Infinity
  for(let i=0;i<list.length;i++){
    const v=position[list[i]*4+axis]/UNIT
    low=Math.min(low,v);high=Math.max(high,v)
  }
  return [low,high]
})

test('a body throws its shadow with a fifth of its triangles and is as large',()=>{
  for(const level of [0,1,2] as Detail[]){
    const most=Math.ceil(rooms[level].faces/5),counts:number[]=[]
    for(let i=0;i<40;i++){
      const form=buildFigure(lookOf(1000+i*37,i%2?'winter':'summer'),level),shade=shadeOf(form,GRAIN,most)
      counts.push(shade.length/3)
      assert.ok(shade.length<=most*3&&shade.length>90,`${shade.length/3}`)
      assert.ok(shade.every(v=>v<form.vertices))
      const a=reach(form,form.index),b=reach(form,shade)
      a.forEach((v,k)=>assert.ok(Math.abs(v-b[k])<GRAIN*2,`${level} ${i} ${k}: ${v} ${b[k]}`))
    }
    console.log(level,'most',most,'made',Math.min(...counts),Math.max(...counts))
  }
})
