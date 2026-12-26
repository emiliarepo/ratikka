import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,HemisphereLight,type Color} from 'three'
import {airAt,beamAt,blankAir,blankBeam,streetDome,type Air} from '../web/render/daylight.js'
import {sunPosition} from '../web/render/weather.js'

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

test('the clear northern sky lights the ground at midsummer while autumn shade turns blue',()=>{
  const fill=(midnight:number,grey=0)=>beamAt(-7,{midnight,grey},blankBeam())
  const summer=fill(midsummer),fall=fill(autumn)
  assert.ok(bright(summer.sky)*summer.skyPower>2*bright(fall.sky)*fall.skyPower)
  assert.ok(fall.sky.b>4*fall.sky.r)
  assert.deepEqual(fill(midsummer,1),fill(autumn,1))
})

test('cloud takes the warm side and the rose band away',()=>{
  const {near,band}=at(2,autumn,1)
  assert.ok(band<.05)
  assert.ok(near.r-near.b<.12)
})

test('by day the sun is about three times as strong as the shade, and cloud evens them out',()=>{
  for(const degrees of [6,10,20,35,52]){
    const {sun,sky,sunPower,skyPower}=beamAt(degrees,{midnight:autumn,grey:0},blankBeam())
    assert.ok(sunPower>3*skyPower&&sunPower<4.5*skyPower,`${degrees}`)
    assert.ok(sun.r>sun.b&&sky.b>sky.r,'warm sun, cool shade')
    const dull=beamAt(degrees,{midnight:autumn,grey:1},blankBeam())
    assert.ok(dull.sunPower<2*dull.skyPower)
  }
})

test('the sun follows a real date, and each season has a typical day without one',()=>{
  const height=(hour:number,date?:string)=>Math.asin(sunPosition(hour,'autumn',undefined,date?new Date(date):undefined).y)*180/Math.PI
  const typical=height(13.34)
  assert.ok(Math.abs(height(12.34,'2026-11-20T10:00:00Z')-10.1)<.8,'winter time')
  assert.ok(Math.abs(height(13.34,'2026-06-21T10:00:00Z')-53.3)<.5,'summer time')
  assert.equal(height(13.34),typical)
})

test('snow cloud lights open shade from the same dome without changing the daylight tables',()=>{
  const sky=at(12,autumn,1),base=at(12,autumn,1)
  const sun=new DirectionalLight(),fill=new HemisphereLight()
  const before=fill.color.clone()
  streetDome(sky,sun,fill,0,.5)
  assert.deepEqual(fill.color,before.lerp(sky.mid,.71))
  assert.ok(fill.intensity<1&&sun.intensity>1)
  assert.ok(sky.mid.b>sky.mid.r)
  assert.deepEqual(at(12,autumn,1),base)
})
