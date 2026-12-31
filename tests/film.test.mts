import test from 'node:test'
import assert from 'node:assert/strict'
import {exp2,float,vec3} from 'three/tsl'
import {WHITE,develop,exposedBeforeFilm,filmOf,plain,street,whiteIn} from '../web/render/film.js'
import {deepShade,mirrored,sunFacing,sunSlope} from '../web/render/optics/steps.js'
import {valueOf} from './tsl-value.mjs'

test('the film curve of a phone rises evenly from black to nearly white',()=>{
  let last=-1
  for(let x=0;x<8;x=x*1.1+.005){
    const [y]=valueOf(develop(vec3(x,x,x)))
    assert.ok((y>last||y===1)&&y<1.02,`${x} becomes ${y} after ${last}`)
    last=y
  }
})

const clear=street
test('signs keep their own colours through the film',()=>{
  for(const film of [plain,clear])for(const [r,g,b] of [[0,0,0],[.02,.02,.02],[.18,.21,.23],[.9,.1,.05],[.05,.3,.6],[.45,.47,.31],[.97,.97,.97],[.8,.7,.1]]){
    const seen=valueOf(develop(exposedBeforeFilm(vec3(r,g,b),film),film))
    // The film of a clear day has no light that would leave so little blue in a yellow. It pales a little.
    const near=film===clear&&r-b>.6?g>.5?.15:.06:.02
    for(const [i,want] of [r,g,b].entries())assert.ok(Math.abs(seen[i]-want)<near,`${[r,g,b]} becomes ${seen}`)
  }
})

const screen=(light:readonly number[],film=street)=>valueOf(develop(vec3(...light as [number,number,number]),film)).map(v=>255*(v<.0031308?v*12.92:1.055*v**(1/2.4)-.055)) as [number,number,number]
test('the one film leaves the evening as it was, and lets a white wall in the sun keep its joints and its cream',()=>{
  // Nearly all of dusk lies below middle grey. A lit window lies above it and may be brighter than it was, never darker.
  for(const l of [.005,.02,.06,.12,.18,.22])assert.ok(Math.abs(screen([l,l,l])[0]-screen([l,l,l],plain)[0])<3,`${l}`)
  for(const l of [.3,.5,1,2,5])assert.ok(screen([l,l,l])[0]>screen([l,l,l],plain)[0]-1&&screen([l,l,l])[0]<screen([l,l,l],plain)[0]+13,`${l}`)
  // A street in the noon sun lies above it and keeps the punch of the hard film that noon had: steps of 255 for a doubling of the light.
  const doubled=(l:number,film=street)=>screen([l*1.41,l*1.41,l*1.41],film)[1]-screen([l/1.41,l/1.41,l/1.41],film)[1]
  for(const [l,share] of [[.2,.86],[.3,.93],[.42,.98],[.55,1]] as const)assert.ok(doubled(l)>share*doubled(l,filmOf(1.9,.14))&&doubled(l)>1.02*doubled(l,plain),`${l}: ${doubled(l)}`)
  const hard=filmOf(1.9,.14),wall=(k:number,film=street)=>screen([1.05*k,.98*k,.8*k],film),lit=wall(1),joint=wall(.75),before=wall(1,hard)
  assert.ok(lit[1]-joint[1]>11&&lit[1]-joint[1]>1.15*(before[1]-wall(.75,hard)[1])&&lit[1]>225&&lit[1]<244,`${lit} and ${joint}`)
  assert.ok(lit[0]-lit[2]>1.25*(before[0]-before[2]),`${lit}, and in the film that noon had ${before}`)
  // Twice the light of that wall is still no blank white, and the evening film alone leaves less of its cream.
  const [r,g,b]=wall(2),paler=wall(2,plain)
  assert.ok(g<250&&r-b>1.3*(paler[0]-paler[2]),`${[r,g,b]} and ${paler}`)
  let last=-1
  for(let l=.001;l<60;l*=1.15){const [now]=screen([l,l,l]);assert.ok(now>last-1e-3&&now<=255);last=now}
  assert.ok(last>252,`a lamp is white: ${last}`)
})

test('what the film has shown comes back through it, at its edge too',()=>{
  for(const c of [[1,0,.07],[1,.03,.01],[.6,.03,0],[.3,.3,.02]]){
    const shown=screen(c),light=valueOf(develop(vec3(...c as [number,number,number]),street)) as [number,number,number]
    screen(valueOf(exposedBeforeFilm(vec3(...light),street))).forEach((v,i)=>assert.ok(Math.abs(v-shown[i]!)<8,`${c} is ${shown}`))
  }
})

test('the orange of a sign stays orange where the film has no light for it',()=>{
  const [r,g,b]=valueOf(develop(exposedBeforeFilm(vec3(.98,.078,0),street),street)).map(v=>255*(v<.0031308?v*12.92:1.055*v**(1/2.4)-.055)) as [number,number,number]
  assert.ok(r>245&&g>70&&g-b>14,`253 79 0 becomes ${[r,g,b]}`)
})

test('red paint in ever stronger sun stays red and does not turn to orange or to pink',()=>{
  const hue=([r,g,b]:number[])=>Math.atan2(Math.sqrt(3)*(g!-b!),2*r!-g!-b!)*180/Math.PI
  for(const paint of [[.5,.05,.04],[.42,.03,.035]]){
    const seen=[.3,.6,1,1.6,2.5].map(k=>screen(paint.map(v=>v*k)))
    for(const c of seen){assert.ok(Math.abs(hue(c)-hue(seen[0]!))<8,seen.map(v=>v.map(Math.round).join()).join(' '));assert.ok(c[0]>2*c[1])}
  }
})

test('strong sunlit colours stay off the edge of the screen, and others and the sky stay as they were',()=>{
  const screen=(c:number[],film:ReturnType<typeof filmOf>)=>valueOf(develop(vec3(...c as [number,number,number]),film)).map(v=>255*(v<.0031?v*12.92:1.055*v**(1/2.4)-.055))
  for(const [contrast,meet,climb] of [[1.55,.27,0],[1.55,.2,.8]]){
    const hard=filmOf(contrast,meet,climb),soft=filmOf(contrast,meet,climb,1)
    for(const strong of [[.55,.02,.004],[1.2,.02,.01],[.02,.2,.07],[.8,.45,.02]]){
      const seen=screen(strong,soft)
      assert.ok(Math.min(...seen)>15,`${strong} becomes ${seen}`)
      assert.ok(Math.abs(Math.max(...seen)-Math.max(...screen(strong,hard)))<1)
    }
    for(const plain of [[.18,.18,.18],[.8,.6,.4],[.35,.75,1.6],[.17,.29,.62]])screen(plain,soft).forEach((v,i)=>assert.ok(Math.abs(v-screen(plain,hard)[i])<1.5,`${plain}`))
    let last=0
    for(let g=.3;g>=0;g-=.01){const [,now]=screen([.5,g,g/3],soft);assert.ok(!last||now<=last+.3);last=now}
  }
  // The wine red of a pub tram stays red, and the orange red of a metro train leans to orange.
  const [wine,orange]=[[.41,.006,.012],[.8,.06,.005]].map(([r,g,b])=>screen([r!*1.1,g!*.66,b!*.4],filmOf(1.55,.27,0,1)))
  assert.ok(Math.abs(wine![1]!-wine![2]!)<14&&wine![1]!<60,`${wine}`)
  assert.ok(orange![1]!-orange![2]!>25,`${orange}`)
  // The violet of a commuter train in the sun and in the shade, as the film left it before, and colours that must not follow it.
  const soft=filmOf(1.55,.27,0,1),light=(seen:number[])=>valueOf(exposedBeforeFilm(vec3(...seen.map(v=>((v/255+.055)/1.055)**2.4) as [number,number,number]),plain))
  const [sunny,shaded]=[[182,57,151],[150,55,145]].map(seen=>screen(light(seen),soft))
  assert.ok(sunny![0]!>150&&sunny![0]!<172&&sunny![1]!/sunny![0]!>.42&&sunny![1]!/sunny![0]!<.56&&sunny![2]!/sunny![0]!>.82,`${sunny}`)
  assert.ok(Math.abs(shaded![0]!-150)<14&&Math.abs(shaded![1]!-55)<14,`${shaded}`)
  for(const still of [[150,120,90],[110,163,220],[222,178,150],[120,120,120]])screen(light(still),soft).forEach((v,i)=>assert.ok(Math.abs(v-still[i]!)<2,`${still}`))
  for(let k=.1,last=0;k<6;k*=1.1){const [red]=screen(light([182,57,151]).map(v=>v*k),soft);assert.ok(red!>=last-.01,`${k}`);last=red!}
  for(const sign of [[.6,.12,.03],[.05,.3,.12],[.05,.3,.6],[.3,.07,.25]])valueOf(develop(exposedBeforeFilm(vec3(...sign as [number,number,number]),soft),soft)).forEach((v,i)=>assert.ok(Math.abs(v-sign[i])<.02,`${sign}`))
})

test('dark rail and paving remain distinct below middle grey',()=>{
  const grey=(x:number)=>valueOf(develop(vec3(x,x,x)))[0]
  // Out of 255 steps on the screen.
  const step=(x:number)=>255*(1.055*grey(x)**(1/2.4)-.055)
  assert.equal(grey(0),0)
  assert.ok(step(.025)>20)
  assert.ok(step(.05)-step(.025)>20)
  assert.ok(Math.abs(grey(.18)-.18)<.001)
})

test('the brightest light reaches the white of the paper, and a strong colour pales on the way without turning',()=>{
  assert.equal(valueOf(develop(vec3(9,9,9)))[0],1)
  const hue=([r,g,b]:number[])=>(g-b)/(r-b)
  const dim=valueOf(develop(vec3(.3,.12,.03))),bright=valueOf(develop(vec3(3,1.2,.3)))
  assert.ok(bright[2]/bright[0]>2*dim[2]/dim[0])
  assert.ok(Math.abs(hue(bright)-hue(dim))<.45,`${hue(dim)} becomes ${hue(bright)}`)
})

test('sunlit white stone comes close to the white of the paper and keeps its shape',()=>{
  const grey=(x:number)=>valueOf(develop(vec3(x,x,x)))[0]
  // The brightest hundredth of a noon in the city gets some 1.7 times the light of white.
  assert.ok(grey(1.7)>.93&&grey(1.7)<.99,String(grey(1.7)))
  assert.ok(grey(1.7)-grey(.85)>.17,String(grey(.85)))
  assert.ok(grey(2)-grey(1)>.13&&grey(4)-grey(2)>.03)
  assert.ok(grey(4)<1)
})

const shownBy=(white:ReturnType<typeof whiteIn>,film=clear)=>([r,g,b]:number[])=>valueOf(develop(vec3(r,g,b).mul(exp2(white)),film)).map(v=>255*(1.055*v**(1/2.4)-.055))
const blueness=([r,g,b]:number[])=>2*b/(r+g)
test('in a shaded street stone is grey and a little cool, white paint is white and the sunny end a little warm',()=>{
  // What sky and houses give in such a street in October, what grey setts, white paint and a white wall in the sun far off make of the light there.
  const shade=vec3(.86,1,1.32),steps=shownBy(whiteIn(shade,WHITE[0]),street)
  for(const [name,light,least,most] of [['setts',[.077,.087,.113],1,1.1],['paint',[.215,.244,.307],.96,1.08],['wall',[.494,.466,.401],.78,.92]] as const){
    const seen=steps([...light]),blue=blueness(seen)
    assert.ok(blue>least&&blue<most,`${name} ${seen.map(Math.round)}`)
    assert.ok(Math.abs(seen[1]-(seen[0]+seen[2])/2)<.06*seen[1],`${name} is neither green nor violet: ${seen.map(Math.round)}`)
  }
  assert.ok(valueOf(whiteIn(shade,0)).every(stops=>Math.abs(stops)<1e-9),'a low sun and a grey day keep the white of the paper')
})

test('asphalt beside a car parked under trees is grey also where half of the view lies in the sun',()=>{
  const seen=shownBy(whiteIn(vec3(.95,1,1.4),(WHITE[0]+WHITE[1])/2))([.095,.1,.14])
  assert.ok(blueness(seen)>1&&blueness(seen)<1.2,seen.map(Math.round).join())
})

test('at noon paving, a fair face, white cloth and a cloud lie apart, and cloth keeps its folds',()=>{
  // The eye opens to .75 of what it did in such a view when all of these lay between 192 and 229 of 255.
  const shown=(light:number)=>shownBy(vec3(0,0,0))([.75*light,.75*light,.75*light])[0],[shade,paving,face,cloth,cloud]=[.09,.45,.9,1.4,3].map(shown)
  for(const [name,seen,least,most] of [['shade',shade,45,75],['paving',paving,145,175],['a face',face,200,228],['cloth',cloth,224,246],['a cloud',cloud,246,254]] as const)
    assert.ok(seen>least&&seen<most,`${name} ${seen}`)
  assert.ok(cloth-shown(1.4*.75)>10,'a fold that gets a quarter less light shows')
})

test('on a clear day shade is a little blue next to the sun, and cream plaster keeps its colour',()=>{
  const steps=shownBy(whiteIn(vec3(.95,1,1.22),WHITE[1]))
  // Grey setts at noon: the sun on them, and what the sky and a cream wall across the street give them in its shade.
  const sun=steps([.605,.557,.474]),shade=steps([.12,.124,.125])
  assert.ok(blueness(sun)>.8&&blueness(sun)<.95,`${sun}`)
  assert.ok(blueness(shade)>.95&&blueness(shade)<1.1,`${shade}`)
  // Cream walls in the shade, measured on a north side at noon, low and high up. They stay grey or cream, and never turn to mint.
  for(const wall of [[.153,.157,.13],[.219,.226,.193],[.276,.28,.234]]){
    const [r,g,b]=steps(wall)
    assert.ok(g-r<=3&&g>=b-3,`${wall} becomes ${[r,g,b]}`)
  }
  const plaster=steps([1.42,1.3,.97].map(light=>.75*light))
  assert.ok(plaster[0]>220&&plaster[0]<247,String(plaster[0]))
  assert.ok(plaster[0]-plaster[2]>11,String(plaster))
  assert.ok(steps([4,4,4])[1]>240,String(steps([4,4,4])))
})

test('the sunlight estimate follows the curve of a cheek and stops at its outline',()=>{
  const r=.014
  const slope=(a:number,b:number)=>valueOf(sunSlope(vec3(r,0,a),vec3(r,0,b),float(r)))[2]
  // Equal and opposite depths on either side of the crown of the curve.
  assert.ok(Math.abs(slope(-.002,.002))<1e-7)
  assert.ok(Math.abs(slope(.004,.004)-.004)<1e-7)
  // Neither a wall behind the ear nor a pole in front can tilt the face.
  for(const jump of [-.4,.4]){
    assert.ok(Math.abs(slope(jump,.004)-.004)<1e-7)
    assert.ok(Math.abs(slope(.004,jump)-.004)<1e-7)
  }
})

test('sunlight fades through the turn of a curved surface without lighting its back',()=>{
  const light=(cosine:number,near=1)=>valueOf(sunFacing(float(cosine),float(near)))[0]
  assert.equal(light(-.5),0)
  assert.equal(light(.5),.5)
  assert.ok(light(0)>0&&light(0)<.1)
  assert.ok(Math.abs((light(.01)-light(0))-(light(0)-light(-.01)))<.0002)
  for(const x of [-.3,0,.2])assert.ok(Math.abs(light(x,0)-Math.max(0,x))<1e-7)
  // A trunk of 18 cm turns by .12 within the patch and is drawn without sun on its dark side. A cloud must find none there.
  for(const x of [-.2,0,.2])assert.ok(Math.abs(valueOf(sunFacing(float(x),float(1),float(.12)))[0]-Math.max(0,x))<1e-7)
})

test('a camera opens the wide shade below a railway further than that of a street',()=>{
  const more=(known:number,lift=2,flat=1)=>valueOf(deepShade(float(known),float(lift),float(flat)))[0]
  assert.ok(more(.1)>1.9&&more(.1)<2.1)
  assert.ok(more(.25)<more(.1)&&more(.25)>1)
  // The side of a tram mirrors the bright end of the bridge and turned pale.
  assert.ok(more(.1,2,0)<1.35)
  // The shaded side of an ordinary street stays as it was, and so do night, snow and grey days, which lift nothing.
  for(const known of [.45,.7,1])assert.ok(Math.abs(more(known)-1)<1e-6)
  for(const known of [0,.2,1])assert.ok(Math.abs(more(known,1)-1)<1e-6)
})

test('a wall mirrors as much sky at the side of the picture as in its middle',()=>{
  // Graphics cards disagree about a power of a number below zero, and a cloud then shaded only a part of a wall.
  for(const across of [-1.1,-.8,0,.4,.83,1.1])for(const up of [-.6,0,.6])for(const turn of [0,.4,.76,1.2,1.5]){
    const p=[across*7,up*7,-7] as const,n=[Math.sin(turn),0,Math.cos(turn)] as const
    const straight=-(n[0]*p[0]+n[2]*p[2])/Math.hypot(...p)
    const [share]=valueOf(mirrored(vec3(...n),vec3(...p))),want=.04+.96*(1-Math.max(0,straight))**5
    assert.ok(Math.abs(share-want)<1e-6,`${share} instead of ${want}, ${across} across and turned by ${turn}`)
  }
})
