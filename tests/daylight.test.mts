import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,HemisphereLight,type Color} from 'three'
import {airAt,beamAt,blankAir,blankBeam,metered,sheer,streetDome,type Air} from '../web/render/daylight.js'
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
        assert.ok(Math.max(Math.abs(c.r-old.r),Math.abs(c.g-old.g),Math.abs(c.b-old.b))<.03*Math.max(.75,old.r,old.g,old.b),`${degrees.toFixed(1)} at ${midnight}, cloud ${grey}`)
      })
      last=next
    }
  }
})

test('at noon in January clouds are white and the pale air lies low, and a sunset keeps its glow',()=>{
  const {heap}=at(8)
  // Photographs of Helsinki in January have 203 214 220. The sun itself is still golden.
  assert.ok(heap.b/heap.r>.6&&heap.r>=heap.b)
  assert.ok(at(2).heap.b/at(2).heap.r<.35)
  // A midsummer evening at half past nine has the sun 6 degrees up and keeps its peach clouds.
  assert.ok(at(5.8).heap.b/at(5.8).heap.r<.35)
  assert.equal(sheer(9),1)
  assert.equal(sheer(2),0)
})

test('only the side of a low sun is warm',()=>{
  for(const degrees of [-5,-2,2,8]){
    const {near,away}=at(degrees)
    assert.ok(near.r>near.b,'below the sun')
    assert.ok(away.b>away.r,'opposite it')
  }
})

test('the clouds of a rainy night are deep blue, whether they hang thick or thin',()=>{
  const {cloudShade:shade,town,mid}=at(-30,autumn,1)
  for(const open of [0,.4,.8]){
    const [r,g,b]=(['r','g','b'] as const).map(c=>shade[c]*(open*.8+.3)+town[c]*(1-open)) as [number,number,number]
    assert.ok(b>1.8*r&&g>r,`${[r,g,b].map(n=>n.toFixed(3)).join()} through ${open} is mauve`)
    assert.ok(b<mid.b*1.1,'they are no lamp over the street')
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

test('the sun of a crisp day is about seven times as strong as the whole sky, and cloud evens them out',()=>{
  for(const degrees of [6,10,20,35,52]){
    const {sun,sky,sunPower,skyPower}=beamAt(degrees,{midnight:autumn,grey:0},blankBeam()),ratio=bright(sun)*sunPower/(bright(sky)*skyPower)
    assert.ok(degrees<18?ratio>3&&ratio<8:ratio>6&&ratio<8,`${ratio} at ${degrees}`)
    assert.ok(sun.r>sun.b&&sky.b>sky.r,'warm sun, cool shade')
    const dull=beamAt(degrees,{midnight:autumn,grey:1},blankBeam())
    assert.ok(dull.sunPower<2*dull.skyPower)
  }
})

test('a high sun lights open ground between two and three stops above open shade as blue as a photographed one',()=>{
  const {sun,sky,sunPower,skyPower}=beamAt(50,{midnight:midsummer,grey:0},blankBeam())
  const stops=Math.log2(1+bright(sun)*sunPower*Math.sin(50*Math.PI/180)/(bright(sky)*skyPower))
  assert.ok(stops>2&&stops<3,`${stops}`)
  // Pavement in the shade of Kaisaniemenkatu, July 2011: 86, 104, 130.
  assert.ok(Math.abs(sky.r/sky.b-.42)<.1)
})

test('without an eye, paving in the sun keeps its tone from morning to noon',()=>{
  const tone=(degrees:number)=>{
    const beam=beamAt(degrees,{midnight:autumn,grey:0},blankBeam()),{sun,sky,sunPower,skyPower}=beam
    return (bright(sun)*sunPower*Math.sin(degrees*Math.PI/180)+bright(sky)*skyPower)*metered(beam)
  }
  for(const degrees of [25,35,45])assert.ok(Math.abs(tone(degrees)/tone(52)-1)<.03,`${tone(degrees)} at ${degrees}, ${tone(52)} at noon`)
  assert.equal(metered(beamAt(12,{midnight:autumn,grey:0},blankBeam())),1,'a low sun leaves the film open')
})

test('a clear sky is pale at the edge, deeper overhead and brightest around the sun, with clouds above all walls',()=>{
  for(const degrees of [20,35,50]){
    const {top,mid,away,near,close,cloudLight}=at(degrees),blue=({r,b}:Color)=>1-(r/b)**(1/2.2)
    assert.ok(blue(away)<.15&&blue(mid)>.35&&blue(mid)<.52&&blue(top)<.5,`${degrees}`)
    assert.ok(bright(away)>bright(top)&&bright(near)>bright(away)&&bright(close)>bright(away))
    assert.ok(bright(cloudLight)>2*bright(away))
  }
  assert.deepEqual(at(5).wide.toArray(),[0,0,0],'a low sun keeps the painted sky')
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
  streetDome(sky,sun,fill,.5)
  assert.deepEqual(fill.color,before.lerp(sky.mid,.71))
  assert.ok(fill.intensity<1&&sun.intensity>1)
  assert.ok(sky.mid.b>sky.mid.r)
  assert.deepEqual(at(12,autumn,1),base)
})
