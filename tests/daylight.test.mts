import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {Color} from 'three'
import {airAt,blankAir,type Air} from '../web/render/daylight.js'

const autumn=-33.4,midsummer=-7.5
const at=(degrees:number,midnight=autumn,grey=0)=>airAt(degrees,{midnight,grey},blankAir())
const bright=({r,g,b}:Color)=>.2126*r+.7152*g+.0722*b
const colours=({top,mid,away,near,belt,cloudLight,cloudShade}:Air)=>[top,mid,away,near,belt,cloudLight,cloudShade]

test('the sky never jumps as the sun moves, under any cloud and on any date',()=>{
  for(const midnight of [autumn,-11,midsummer])for(const grey of [0,.5,1]){
    let last=at(-40,midnight,grey)
    for(let degrees=-39.9;degrees<60;degrees+=.1){
      const next=at(degrees,midnight,grey)
      colours(next).forEach((c,i)=>{
        const old=colours(last)[i]
        assert.ok(Math.max(Math.abs(c.r-old.r),Math.abs(c.g-old.g),Math.abs(c.b-old.b))<.022,`${degrees.toFixed(1)} at ${midnight}, cloud ${grey}`)
      })
      last=next
    }
  }
})

test('only the side of a low sun is warm',()=>{
  for(const degrees of [-5,-2,2,8]){
    const {near,away}=at(degrees)
    assert.ok(near.r>near.b,'below the sun')
    assert.ok(away.b>away.r,'opposite it')
  }
})

test('a white night stays light where an autumn evening with the same sun is dark',()=>{
  assert.ok(bright(at(-7,midsummer).top)>3*bright(at(-7).top))
  assert.deepEqual(at(12,midsummer),at(12))
})

test('cloud takes the warm side and the rose band away',()=>{
  const {near,band}=at(2,autumn,1)
  assert.ok(band<.05)
  assert.ok(near.r-near.b<.12)
})
