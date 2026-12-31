import {standing} from '../../render/standing.js'
import {DoubleSide} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,If,atan,attribute,cameraPosition,cameraViewMatrix,clamp,cos,cross,dFdx,dFdy,distance,dot,exp,faceDirection,float,floor,fract,instanceColor,length,max,min,mix,normalFlat,normalGeometry,normalize,
  output,positionGeometry,positionView,property,referenceAttribute,round,select,sign,sin,smoothstep,step,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {raised} from '../../render/dress.js'
import {initialLevel} from '../../render/levels.js'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {steady} from '../../render/gpu/nodes.js'
import {rime} from '../../render/frost.js'
import {SUNKEN,cleared,laden,laidBy} from '../../render/winter-day.js'
import {NEEDLES,frosts} from '../../render/rime.js'
import {lays,rush,stirs} from '../../render/stir/air.js'
import {blow,wind} from '../../render/wind.js'
import {grit} from '../../render/grit.js'
import {bark,byKind,deepest,relieved} from './bark.js'
import {leafMap,shootMap} from './leaf-maps.js'
import {SNOWY} from './portrait.js'
import {LeafLight,MARK,bareTrade,gale,needled,spray,sunk,wood,type FloraUniforms} from './shader.js'
import {BARE_TOP} from './seasons.js'
import {boughOf,freshOf,keptOf,leafTone,seasonOf,sheerOf} from './leaves.js'
import {FAR_FULL} from './portrait.js'
import {NEEDLE,TWIG,WHITE_FROM,WHITE_TO} from './habits.js'
import {BESIDE,BROADEN,CAST,CASTS,CAST_FAR,COARSE,FINER,GRAIN,LEAF,LINE,PIXEL,RINGS,SMALL,SPREAD} from './timber.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** How much of the last snowfall still lies on the boughs, from 0 to 1. */
const piled=laden.sub(SUNKEN).div(1-SUNKEN).max(0)
/** The trunk warms the snow off its own foot. */
const foot=(height:F)=>smoothstep(.45,1.1,height)
/** How high the bark stands, in metres. */
const relief=property('float','woodRelief')
/** How wet the bark is. */
const soak=property('float','woodSoak')
/** 1 on the veins of a leaf nearby. */
const vein=property('float','woodVein')
/** How a leaf on the card of a shoot leans, as the eye sees it. */
const tilt=property('vec3','woodTilt')

/** A grown tree, from the trunk to the last twig, with its leaves or needles and the snow that lies on it. With `close` every leaf stands
 * for itself, and without it one card shows all leaves of a shoot. */
export class WoodMaterial extends SheenMaterial {
  /** While years go by, it grows and is never cut. See render/standing.ts. */
  readonly grows=true
  readonly dry=true
  /** The trunk is solid. */
  readonly translucent=step(.5,varyingProperty('float','woodNeedle'))
  constructor(private readonly _u:FloraUniforms,close=false){
    super()
    // `lay` is, on wood, how far it looks up, the snow on it, where it is around the stem and along it. On a leaf it is the place on the leaf.
    const u=_u,facing=varyingProperty('vec3','woodNormal'),lay=varyingProperty('vec4','woodLay'),kind=varyingProperty('vec2','woodKind')
    const body=varyingProperty('vec4','woodBody'),needle=varyingProperty('float','woodNeedle'),blade=varyingProperty('vec4','woodBlade'),crown=varyingProperty('vec4','woodCrown')
    this.positionNode=Fn(()=>{
      const matrix=standing,own=referenceAttribute('instanceColor','vec3') as unknown as V3
      const grain=attribute<'vec4'>('grain','vec4').mul(vec4(...GRAIN)).toVar(),origin=matrix.mul(vec4(0,0,0,1)).xyz.toVar(),phase=dot(origin.xz,vec2(.43,.29)).toVar()
      instanceColor.assign(vec3(1))
      // A copy that only throws a shadow has -1 for its green. One for panes has its green taken from that, and both look as if they stood far away.
      const glimpsed=step(own.z,-1.001).toVar()
      const kept=floor(own.x),light=fract(own.x).mul(2),leaf=step(3.5,grain.w).toVar(),place=positionGeometry
      const wide=length(matrix.mul(vec4(1,0,0,0)).xyz).toVar(),tall=length(matrix.mul(vec4(0,1,0,0)).xyz).toVar()
      const away=distance(origin.xz,u.eye.xz).toVar(),range=max(length(vec2(away,tall.mul(.4))).mul(float(SMALL).div(tall.max(1)).clamp(1,2.5)).mul(mix(1,u.sparing,initialLevel.deep?smoothstep(BESIDE/2,BESIDE,away):1)),step(own.z,-.5).mul(mix(mix(RINGS[CAST],RINGS[CAST_FAR],step(CASTS,away)),RINGS[CAST-1],glimpsed))).toVar()
      // Leaves, twigs and last the trunk go one by one while the picture for far away comes in. Needles wait until it stands behind them, or they are dots before the sky.
      const lot=select(grain.y.lessThanEqual(0),1,fract(grain.y.mul(91.7))).toVar(),trade=bareTrade(u,phase,away).toVar(),goes=mix(trade,smoothstep(.4,1,trade),step(1.5,grain.w.abs()).mul(step(3.5,grain.w).oneMinus())).toVar(),still=smoothstep(goes.mul(1.12).sub(.12),goes.mul(1.12),lot.add(.0001)).toVar()

      // The gust runs through the crown. The trunk leans, boughs swing, twigs tremble, and each is faster than the last.
      const {sway}=gale(u,origin,phase,tall,place.y),out=matrix.mul(vec4(place.x,0,place.z,0)).xyz.toVar(),blows=blow(origin.xz.add(out.xz)).toVar(),arm=length(out.xz).toVar()
      const slow=sin(u.time.mul(1.9).add(phase).add(dot(place,vec3(9,5,7)))).toVar(),quick=sin(u.time.mul(5.3).add(phase.mul(3)).add(dot(place,vec3(31,17,23)))).toVar()
      const p=matrix.mul(vec4(place,1)).xyz.toVar()
      p.xz.addAssign(sway.add(wind.way.mul(arm.mul(blows).mul(slow.mul(.016).add(quick.mul(.005)).add(.022)))))
      p.y.addAssign(arm.mul(blows).mul(slow.mul(.017).add(quick.mul(.007))))
      // What passes below only reaches the low boughs.
      if(stirs()){
        const height=p.y.sub(origin.y).toVar()
        If(height.lessThan(6.5).and(away.lessThan(32)),()=>{
          const gale=rush(origin.xz.add(out.xz)).toVar(),reached=smoothstep(3,6.5,height).oneMinus().mul(arm)
          p.xz.addAssign(lays(gale).mul(reached).mul(quick.mul(.35).add(1)).mul(.17))
          p.y.addAssign(gale.z.min(4).mul(quick).mul(reached).mul(.022))
        })
      }

      // Which leaf it is, and which corner of it.
      const code=round(grain.w.div(GRAIN[3]).mul(32767)).sub(LEAF.first).max(0).toVar()
      const which=floor(code.div(LEAF.corners).add(.0001)).toVar(),corner=code.sub(which.mul(LEAF.corners)).toVar(),along=step(2.5,corner),across2=corner.sub(along.mul(3)).sub(1)
      const shape=floor(which.div(LEAF.tones).add(.0001)).toVar(),tone=which.sub(shape.mul(LEAF.tones)).toVar()
      const own2=fract(grain.y.mul(57.3)).toVar(),bough=boughOf(place,phase).toVar(),share=u.leaves.mul(mix(1,mix(BARE_TOP.low,BARE_TOP.high,smoothstep(BARE_TOP.from,BARE_TOP.to,place.y)),u.autumn)).mul(mix(1,keptOf(kept,phase,bough),u.autumn))
      // The shadow has larger leaves and fewer of them, and is as full.
      const big=mix(range.mul(SPREAD),range.sub(RINGS[1]).max(0).mul(initialLevel.deep?FINER:BROADEN),mix(step(-.5,own.z),1,glimpsed)).add(1).toVar(),stays=smoothstep(grain.y.mul(.85),grain.y,share.div(big.mul(big))).mul(still).toVar()
      // No light finds its way through many layers, but one layer of small leaves would let the boughs through. The shadow keeps its gaps.
      big.mulAssign(mix(smoothstep(18,45,away).mul(step(-.5,own.z)),1,glimpsed).mul(FAR_FULL-1).add(1))
      const c=matrix.mul(vec4(normalGeometry.mul(grain.x.mul(big).mul(stays).mul(u.leafSize).mul(leaf)),0)).xyz.toVar()
      // Wind lifts a leaf about its stalk, away from where it comes from, and lets it tremble. In a gust the whole crown shows its pale side.
      const lift=min(blows.mul(blows).mul(own2.add(.35)).mul(.6).add(sin(u.time.mul(own2.mul(5).add(5.5)).add(own2.mul(60))).mul(blows).mul(.42)),1.9).toVar()
      const axis=vec3(wind.way.y.negate(),0,wind.way.x),cosine=cos(lift).toVar()
      p.addAssign(c.mul(cosine).add(cross(axis,c).mul(sin(lift))).add(axis.mul(dot(axis,c)).mul(cosine.oneMinus())))

      // Snow lies around the foot of a trunk as a low round heap that ends in the ground, and the roots are below it. The copy that throws the shadow has neither roots nor heap, or it would speckle the snow.
      const plain=attribute<'vec4'>('position','vec4').w.toVar(),rises=place.y.mul(tall).toVar(),drift=sin(atan(normalGeometry.z,normalGeometry.x).add(phase.mul(9))).mul(.025).add(.105).toVar()
      const snowed=step(.01,plain).mul(step(.04,grain.x.mul(wide))).mul(u.broadleaf.oneMinus()).toVar(),mound=snowed.mul(smoothstep(drift.add(.5),drift.add(.03),rises)).toVar()

      const flat=step(.95,grain.w.abs()),needles=step(1.5,grain.w.abs()).sub(leaf).toVar(),side=clamp(grain.w,-1,1),way=normalize(matrix.mul(vec4(normalGeometry.add(vec3(0,leaf.mul(.01),0)),0)).xyz).toVar()
      // A twig never gets thinner than a line that the picture can hold. So that the crown stays as open as it is, the
      // fewer of them are there the further away it stands.
      const radius=grain.x.mul(wide).mul(mix(1,plain,mound)).add(drift.sub(rises).clamp(0,.4).mul(1.7).mul(mound).mul(max(step(-.5,own.z),glimpsed))).add(frosts()?rime.mul(flat.sub(needles).sub(leaf)).mul(.0032):0).toVar(),least=range.mul(range.mul(LINE[1]).add(LINE[0])).mul(PIXEL).mul(needles.mul(range).mul(COARSE).add(1)).toVar()
      const there=smoothstep(grain.y.mul(.8).sub(.01),grain.y.add(.01),radius.div(least)).mul(still)
      // A needle ends in a point.
      // From afar it stands for those beside it, so that the cushions close as they do in the picture. It gets longer more than wider: short wide ones are dots.
      const full=max(radius,least.mul(flat)).mul(there).mul(step(2.5,grain.w).oneMinus()).mul(needles.mul(smoothstep(26,52,away)).mul(mix(1.7,1.6,step(6.5,kept))).add(1)).toVar()
      p.addAssign(way.mul(step(2.5,grain.w)).mul(needles).mul(tall).mul(smoothstep(12,45,away).mul(.0075)))
      const toEye=normalize(cameraPosition.sub(p)),across=normalize(cross(way,toEye)).toVar()
      const edge=across.mul(side)
      p.addAssign(mix(way,edge,flat).mul(full))
      const front=cross(across,way),n=normalize(mix(mix(way,edge.mul(.9).add(front.mul(.45)),flat),way.mul(.7).add(front.mul(.5)).add(edge.mul(.25)),needles)).toVar()
      const height=place.y.mul(tall).toVar()
      // Roots run out over the ground, so their backs look up.
      n.assign(normalize(n.add(vec3(0,exp(height.max(0).mul(-5)).mul(.8).mul(step(.02,radius)).mul(flat.oneMinus()),0))))
      n.assign(normalize(mix(n,n.mul(rises.div(drift).clamp(0,1).mul(.5)).add(vec3(0,1,0)),smoothstep(drift.add(.05),drift.sub(.04),rises).mul(mound))))
      // A leaf far away looks where the light of its place comes from.
      const lit=attribute<'vec4'>('shade','vec4').mul(2).toVar(),from=matrix.mul(vec4(lit.xyz,0)).xyz.div(tall).toVar()
      n.assign(mix(n,normalize(from.add(vec3(0,.05,0))),leaf))
      crown.assign(vec4(cameraViewMatrix.mul(vec4(from,0)).xyz,lit.w))
      // Snow lies where the wood is flat enough, more of it in the forks. Wind has shaken some of it off.
      const at=grain.z.mul(tall),lumps=sin(at.mul(5.3).add(phase.mul(3)).add(place.x.mul(90))).mul(.3).add(sin(at.mul(13.7).add(place.y.mul(170))).mul(.2)).add(.62)
      const load=lumps.add(exp(at.mul(-3.4)).mul(.6)).mul(u.broadleaf.oneMinus()).mul(foot(height)).toVar()
      const above=smoothstep(.2,.8,n.y)
      // After a snowfall even a twig carries more than its own width. A gust takes it off the crown in patches.
      const heap=cleared?min(.13,radius.mul(mix(.8,1.7,piled)).add(mix(.007,.019,piled))):min(.075,radius.mul(.8).add(.007))
      p.y.addAssign(above.mul(needles.add(leaf).oneMinus()).mul(load).mul(heap).mul(there))
      facing.assign(cameraViewMatrix.mul(vec4(n,0)).xyz)
      lay.assign(mix(vec4(mix(n.y,way.y,needles),mix(load,grain.z,needles),grain.w,at),vec4(along,grain.z,across2,close?floor(shape.div(LEAF.shoots).add(.0001)):shape),leaf))
      needle.assign(needles.add(leaf.mul(2)))
      kind.assign(vec2(kept,light))
      body.assign(vec4(radius,height,place.y,n.z))

      // No two leaves have the same green. Those inside see others and little of the sky.
      const tree=vec3(floor(own.y).div(255),select(own.z.lessThan(-.5),own.z.negate().sub(1),own.z),fract(own.y)).toVar(),fresh=seasonOf(u,tree,kept,phase,grain.z,place.y,own2,bough).toVar()
      // Far off the side of a leaf cannot be told. In a hard gust many of them are pale there too.
      const turnedOver=smoothstep(.85,1.6,blows).mul(smoothstep(12,42,range)).mul(smoothstep(.25,.6,own2)).mul(leaf).mul(.6)
      fresh.assign(mix(fresh,vec3(dot(fresh,vec3(.3,.59,.11))).mul(vec3(1.75,1.95,1.6)),turnedOver))
      // On needles red says which tuft they are in, from -1 to 1.
      blade.assign(vec4(mix(leafTone(fresh,tone.div(LEAF.tones-1),grain.z),vec3(sin(place.y.mul(210).add(place.x.mul(130))).mul(sin(place.z.mul(170).add(place.y.mul(90)).add(phase.mul(6))))),needles),smoothstep(12,42,range)))
      return select(trade.greaterThanEqual(1),origin,p)
    })()
    const seen=faceDirection as unknown as F
    this.colorNode=Fn(()=>{
      const leaf=step(1.5,needle),leafy=step(.5,needle).sub(leaf).toVar(),sky=lay.y,{x:radius,y:height,z:share,w:south}=body
      vein.assign(0)
      tilt.assign(vec3(0))
      // The place in the picture of the leaf or of the shoot.
      const spot=vec2(lay.x,lay.z.mul(.5).add(.5)).toVar(),ddx=dFdx(spot).toVar(),ddy=dFdy(spot).toVar()
      wood.assign(step(needle,.5))
      spray.assign(mix(.02,.12,sky))
      const thick=smoothstep(.012,.04,radius).toVar()
      // Metres around the stem from the side across from its seam. Every tree wears another piece of the bark of its kind.
      const turn=lay.z.div(.9).toVar(),girth=radius.max(.02).mul(Math.PI).toVar(),place=vec2(turn.mul(girth),lay.w.add(kind.y.mul(37))).toVar(),right=dFdx(place).toVar(),down=dFdy(place).toVar()
      const out=normalize(facing).toVar(),px=dFdx(positionView).toVar(),py=dFdy(positionView).toVar()
      sunk.assign(1)
      soak.assign(0)
      const colour=vec3(0).toVar()
      relief.assign(0)
      needled.assign(1)
      // Most of a crown is leaves, and they need nothing of what follows for the bark.
      If(leaf.greaterThan(.5),()=>{
        // The underside of a leaf is paler, greyer and matt. Veins are lighter than the green between them.
        const drawn=(texture(close?leafMap:shootMap,spot).depth(floor(lay.w.add(.5)) as unknown as Node<'int'>).grad(ddx,ddy) as unknown as Node<'vec4'>).toVar()
        drawn.w.lessThan(close?.5:.4).discard()
        const own=blade.rgb.mul(kind.y).toVar()
        if(close){
          vein.assign(drawn.x.mul(blade.w.mul(2).oneMinus().max(0)))
          own.mulAssign(drawn.y.mul(.14).add(.9))
          own.assign(mix(own,vec3(.13,.13,.03),drawn.z.mul(.7)))
          // The two halves of a blade fall from its middle vein like a low roof.
          const wide=dFdx(positionView).mul(ddy.x).sub(dFdy(positionView).mul(ddx.x)).mul(sign(ddx.y.mul(ddy.x).sub(ddy.y.mul(ddx.x)))).toVar()
          tilt.assign(wide.div(length(wide).max(1e-9)).mul(clamp(lay.z.mul(5),-1,1)).mul(.27))
        }else{
          own.mulAssign(leafTone(vec3(1),drawn.x,float(.5)).mul(drawn.y))
          tilt.assign(cameraViewMatrix.mul(vec4(drawn.z.sub(.5).mul(2.2),0,drawn.x.sub(.5).mul(1.6),0)).xyz)
        }
        const fresh=freshOf(u,own).toVar(),under=mix(fresh,vec3(dot(fresh,vec3(.3,.59,.11))),.3).mul(vec3(1.2,1.26,1.3))
        fresh.assign(mix(mix(fresh,under,step(seen,0)),fresh,blade.w))
        colour.assign(fresh.mul(vein.mul(.5).add(1)))
      }).Else(()=>{
        const skin=vec3(0).toVar(),stands=float(0).toVar(),rough=float(0).toVar()
        If(needle.lessThan(.5),()=>{
          if(initialLevel.deep&&close){
            const deep=deepest(kind.x,height).mul(smoothstep(.04,.12,radius)).mul(smoothstep(9,17,positionView.z.negate()).oneMinus()).toVar()
            If(deep.greaterThan(.001),()=>{
              // Which way lies around the trunk and which along it, as the eye sees them.
              const a=cross(py,out).toVar(),b=cross(out,px).toVar(),area=dot(px,a).toVar(),flat=sign(area).div(max(area.abs(),1e-9))
              const around=a.mul(right.x).add(b.mul(down.x)).mul(flat).toVar(),up=a.mul(right.y).add(b.mul(down.y)).mul(flat).toVar()
              const slant=(to:V3)=>vec2(dot(to,around),dot(to,up)).div(max(dot(to,out),.28)).toVar()
              const toSun=u.sky?cameraViewMatrix.mul(vec4(u.sky.sunDir,0)).xyz:out
              const {place:seenAt,lit}=relieved({kind:kind.x,round:place.x,along:place.y,right,down},deep,slant(normalize(positionView.negate())),slant(toSun))
              place.assign(seenAt)
              sunk.assign(lit)
            })
          }
          const at=(round:F)=>bark({kind:kind.x,round,along:place.y,high:height,right,down,share,radius,north:south.negate()})
          const one=at(place.x)
          skin.assign(one.colour);stands.assign(one.height);rough.assign(one.rough)
          // At the seam the bark of one side runs on into that of the other.
          const near=smoothstep(.86,1,turn.abs()).mul(.5).toVar()
          If(near.greaterThan(0),()=>{
            const two=at(place.x.sub(sign(turn).mul(girth).mul(2)))
            skin.assign(mix(skin,two.colour,near));stands.assign(mix(stands,two.height,near));rough.assign(mix(rough,two.rough,near))
          })
        })
        relief.assign(stands.mul(thick))
        // Rain comes with the wind, so one side of a trunk is dark for hours, and long tongues of water run down from it.
        if(u.sky){
          const towards=dot(vec4(out,0).mul(cameraViewMatrix).xyz.xz,wind.way).negate(),runs=sin(place.x.mul(23).add(kind.y.mul(50))).mul(.22).add(sin(place.x.mul(61).add(place.y.mul(1.3))).mul(.13))
          soak.assign(u.sky.rain.mul(smoothstep(-.35,.3,towards.add(runs))).mul(thick))
          skin.mulAssign(soak.mul(mix(.3,.52,step(.5,kind.x))).oneMinus())
        }
        // Only the trunk of a birch is white. Its boughs are dark.
        const barked=mix(smoothstep(WHITE_FROM,WHITE_TO,radius),thick,step(.5,kind.x))
        colour.assign(mix(byKind(TWIG,kind.x),skin,barked).mul(kind.y))
        // Little light finds the foot of a tree.
        colour.mulAssign(exp(height.mul(-2.2)).mul(-.3).add(1))
        const up=lay.x.add(lay.y.sub(.62).mul(.62)).sub(rough.mul(.1).mul(thick)),fine=smoothstep(.004,.02,radius).oneMinus()
        const lies=smoothstep(.36,.56,cleared?up.sub(fine.mul(mix(.34,.02,piled))).add(piled.mul(.1)):up.sub(fine.mul(.34)))
        colour.assign(mix(colour,vec3(.8,.85,.92),lies.mul(step(.12,lay.y)).mul(foot(height)).mul(u.broadleaf.oneMinus())))
        // Snow is blown against one side of the trunk, unevenly, and melts back from the bark elsewhere.
        const heaped=height.sub(south.negate().max(0).mul(.05)).add(sin(lay.z.mul(7).add(kind.y.mul(90))).mul(.014)).add(sin(lay.z.mul(17).add(kind.y.mul(40))).mul(.006)).sub(.09).toVar(),blown=smoothstep(.02,-.02,heaped).toVar()
        // Along its edge the trunk has melted a narrow hollow, where the bark is wet.
        colour.mulAssign(smoothstep(.09,.01,heaped).mul(thick).mul(u.broadleaf.oneMinus()).mul(-.4).add(1))
        colour.assign(mix(colour,vec3(.76,.79,.83),blown.mul(thick).mul(u.broadleaf.oneMinus())))
        // The furrows of the bark throw no shade on it.
        sunk.assign(mix(sunk,1,blown.mul(thick).mul(u.broadleaf.oneMinus())))
        // It is a heap and shows none of the bark below it.
        relief.assign(mix(relief,smoothstep(0,-.05,heaped).mul(.03),blown.mul(thick).mul(u.broadleaf.oneMinus())))
        if(cleared){
          // The storm pressed clumps of it into the bark of the side that it met, more of them low down. They fall off within hours.
          const world=vec4(out,0).mul(cameraViewMatrix).xyz.toVar(),beside=vec2(world.x.mul(laidBy.y).sub(world.z.mul(laidBy.x)).mul(radius).add(kind.y.mul(61)),place.y).toVar()
          const speck=(x:number,y:number)=>(texture(grit).sample(beside.mul(vec2(x,y)).div(256)) as unknown as TextureNode).grad(right.mul(vec2(x,y)).div(256),down.mul(vec2(x,y)).div(256)) as unknown as Node<'vec4'>
          const fine=speck(27,17).toVar(),clump=speck(7,3.1).x.mul(.65).add(fine.y.mul(.35)),meets=dot(world.xz,laidBy).negate()
          const deep=meets.mul(.75).add(clump.mul(1.8)).add(exp(height.mul(-.35)).mul(.35)).sub(rough.mul(.25)).add(piled.mul(.55)).sub(2.1).toVar()
          const stuck=smoothstep(0,.12,deep).mul(thick).mul(u.broadleaf.oneMinus()).toVar()
          // It thins out towards its rim, where the bark shows through, and is lumpy in the middle.
          const body=smoothstep(0,.5,deep).toVar()
          colour.assign(mix(colour,vec3(.8,.85,.92).mul(body.mul(.3).add(.7)).mul(fine.z.sub(.5).mul(.22).add(1)),stuck))
          relief.addAssign(stuck.mul(body.mul(.03).add(fine.z.mul(.012)).add(.006)))
          sunk.assign(mix(sunk,1,stuck))
        }
        // Blades of grass and fallen leaves lean against its foot.
        const tip=place.x.mul(46).toVar(),each=floor(tip),tuft=fract(sin(each.mul(12.99).add(kind.y.mul(78))).mul(43758.5)).toVar()
        const reach=fract(tip).sub(.5).abs().mul(2).oneMinus().mul(tuft.mul(.1).add(.035)).add(rough.mul(.012)).sub(.012)
        const grass=mix(vec3(.05,.085,.018),vec3(.1,.13,.035),tuft),litter=mix(vec3(.3,.17,.03),vec3(.13,.07,.028),tuft)
        colour.assign(mix(colour,mix(grass,litter,u.autumn.mul(step(.45,tuft))),smoothstep(-.004,.004,reach.sub(height)).mul(smoothstep(.05,.09,radius)).mul(u.broadleaf)))
        // Needles are dark inside the crown. Snow lies on those that see the sky.
        // Far needles are drawn wide, and a white one among dark ones would look like a petal. There the snow lies on whole tufts.
        const facesSky=mix(lay.x.mul(.55),SNOWY,blade.w).add(sky),holds=smoothstep(-.12,.2,blade.x.add(cleared?piled.mul(.5):0)).mul(.8).add(.12)
        // Wind has bared more than half of them, most of all at the top, and there a conifer is green.
        const snow=smoothstep(.74,1,cleared?facesSky.add(piled.mul(.16)):facesSky).mul(holds).mul(u.broadleaf.oneMinus())
        const green=mix(vec3(...NEEDLE[2]),vec3(...NEEDLE[3]),step(6.5,kind.x)).mul(sky.mul(.25).add(.75)).mul(kind.y)
        needled.assign(snow.oneMinus())
        colour.assign(mix(colour,mix(green,vec3(.74,.8,.88),snow),leafy))
        // Needles of ice cover a thin twig all around, and the outer needles of a conifer. On boughs and trunks they fill the furrows of the bark, from the side of the sky.
        if(frosts())colour.assign(mix(colour,NEEDLES,rime.mul(mix(1,smoothstep(.2,.9,sky).mul(.7),leafy)).mul(mix(.94,smoothstep(.1,.9,lay.x.mul(.35).add(rough.mul(-.3)).add(.75)).mul(smoothstep(.04,.17,radius).mul(-.5).add(.85)),thick))))
      })
      return vec4(colour,1)
    })()
    this.normalNode=mix(raised(relief,normalize(facing)),normalize(mix(normalFlat,normalize(facing),blade.w.mul(.4).add(.5))),step(1.5,needle))
    this.roughnessNode=mix(soak.mul(-.34).add(.92),mix(.44,.9,max(step(seen,0),blade.w)),step(1.5,needle))
    this.outputNode=vec4(output.rgb,MARK)
    this.side=DoubleSide
    steady(this,close?leafMap:shootMap)
  }
  override setupLightingModel(){
    const needle=varyingProperty('float','woodNeedle'),far=varyingProperty('vec4','woodBlade').w,seen=faceDirection as unknown as F,is=step(.5,needle),needles=is.sub(step(1.5,needle)),crown=varyingProperty('vec4','woodCrown')
    return new LeafLight(this._u,mix(15,mix(1,2,needles),is),float(.7),true,false,{is,upper:normalize(normalFlat.mul(seen).add(tilt)),seen,far:max(far,needles),vein,crown:{from:crown.xyz,mean:crown.w,alone:.5,needles,sheer:sheerOf(varyingProperty('vec2','woodKind').x)}})
  }
}
