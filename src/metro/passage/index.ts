import {drawKeilaPassage} from '../keilaniemi/interior.js'
import {createAaltoPassage} from '../aalto/passage.js'
import {harbourBranch} from '../west/branch.js'
import { lobbyApproach } from '../central/gallery.js'
import { concourseStone } from '../central/paving.js'
import { asematunneli } from '../central/arcade.js'
import { compassFrame } from '../central/kompassi.js'
import { centralAtlas,centralHall } from '../central/hall.js'
import { centralShaft,isCentral } from '../central/shaft.js'
import { westPanels } from '../west/panels.js'
import { westGallery } from '../west/gallery.js'
import { harbourClock } from '../west/clock.js'
import { isWestern, RUOHOLAHTI } from '../west/layout.js'
import { westernShaft } from '../west/shaft.js'
import { buildWesternHall } from '../west/hall.js'
import { kurviClock, kurviGallery } from '../east/kurvi-bank.js'
import { hakaniemiBank, isHakaniemiNorth } from '../east/hakaniemi-bank.js'
import { islandStairwell } from '../east/island.js'
import { eastLining } from '../east/lining.js'
import { isEastHall } from '../east/halls.js'
import { CanvasTexture, Group, SRGBColorSpace } from 'three'
import { createEscalator } from '../escalator/index.js'
import { finishes } from '../stations/finishes.js'
import { Batch, type Point } from '../stations/frame.js'
import { concourseFor } from '../stations/profiles.js'
import { buildTicketHall, hallSignageAtlas, type TicketHall } from './hall.js'
import { passage } from './layout.js'

export { passage, type TicketHall }
type Layout = ReturnType<typeof passage>

function wayfinding({station,label}:Layout) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 384
  const c = canvas.getContext('2d')!
  for (const exit of [false,true]) {
    const y = exit ? 0 : 192
    c.fillStyle = exit ? '#ffe256' : '#192834'
    c.fillRect(0,y,1024,192)
    c.fillStyle = exit ? '#192834' : '#ed431b'
    c.fillRect(20,y+18,156,156)
    c.fillStyle = exit ? '#ffe256' : '#ffffff'
    c.font = 'bold 128px Arial'
    c.textAlign = 'center'
    c.fillText(exit ? label : 'M',98,y+142,140)
    c.fillStyle = exit ? '#192834' : '#ffffff'
    c.textAlign = 'left'
    c.font = 'bold 72px Arial'
    c.fillText(exit ? 'Ulos' : station.fi,208,y+89,652)
    c.font = '52px Arial'
    c.fillText(exit ? 'Utgång' : station.sv,210,y+153,650)
    c.font = 'bold 138px Arial'
    c.fillText('↑',899,y+137)
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function createPassage(layout:Layout, quality:'light'|'high') {
  if(layout.keila)return drawKeilaPassage(layout.keila,layout.station,quality)
  if(layout.aalto)return createAaltoPassage(layout,layout.aalto,quality)
  const {sample,length,flights,breaks,hall} = layout
  const group = new Group()
  const west = !!hall && isWestern(layout.station.id)
  const wideFlight = (f:{run:number;rise:number}) => west || Math.abs(f.rise) >= 6 && f.run >= 15
  const central = isCentral(layout.station.id)
  const banks = flights.map(f => {
    const {s,run,rise} = f
    const wide = wideFlight(f)
    const lanes = wide ? (central && hall?.hasCompass ? 4 : 3) : 2
    const bank = createEscalator({run,rise:Math.abs(rise),width:1.8*lanes,lanes,quality})
    const foot = sample(rise > 0 ? s : s+run)
    bank.group.position.set(foot.x,foot.y,foot.z)
    bank.group.rotation.y = Math.sign(rise)*Math.PI/2 - foot.bearing
    group.add(bank.group)
    return bank
  })

  const world = ([s,h,d]:Point):Point => {
    const p = sample(s,d)
    return [p.x,p.y+h,p.z]
  }
  const {floor,stone,tactile} = finishes(), signs = wayfinding(layout)
  const plain = new Batch(world), tiles = new Batch(world,floor), lining = new Batch(world,stone)
  const studs = new Batch(world,tactile), letters = new Batch(world,signs)
  const accent = concourseFor(layout.station.id).accent
  const steel = 0x879497, dark = 0x293239
  const high = quality === 'high'
  const skins = west ? westPanels(world,layout.station,layout.harbour?'A':layout.label,high) : undefined
  const east = hall&&isEastHall(hall)?hall:undefined
  const hakBank=isHakaniemiNorth(east)?flights[1]:undefined
  const island=east?.stationId==='1000108'
  const kurvi=east?.stationId==='1000106'?east:undefined
  const wallClock=kurvi?kurviClock(flights.at(-1)!,sample):undefined
  if(kurvi&&wallClock){
    kurviGallery(kurvi,flights.at(-1)!,length,plain,tiles)
    group.add(wallClock.hands)
  }
  const sides = [-1,1]
  const joins = flights.flatMap(f => [f.s,f.s+f.run])
  const atrium = central && hall?.hasCompass
  const hallStart = atrium ? flights[1].s-1.6 : hall?.start??0
  const hallCuts = hall ? [hallStart,hall.end] : []
  const endHak=hakBank?hakBank.s+hakBank.run:0
  const inHak=(s:number)=>!!hakBank&&s>=hallStart-1e-6&&s<=endHak+1e-6
  const kuloFoot=island?flights[0].s+flights[0].run:0
  const inKulo=(s:number)=>island&&s>=hall!.end-1e-6&&s<=kuloFoot+1e-6
  const cuts = [...breaks,...joins,...hallCuts].sort((a,b) => a-b)
  const bays = Math.round(length/3.6), spacing = length/bays
  const light = (s:number) => .81-.19*Math.cos(s*2*Math.PI/spacing)
  for (let j=1; j<cuts.length; j++) {
    const start = cuts[j-1], span = cuts[j]-start
    if (span < 1e-6 || (inHak(start)&&inHak(cuts[j])) || (inKulo(start)&&inKulo(cuts[j]))) continue
    if (hall && start >= hallStart-1e-6 && cuts[j] <= (kurvi?length:hall.end)+1e-6) continue
    const count = Math.ceil(span/(high ? .34 : .48))
    const midS = start+span/2
    const finish = east&&eastLining(east,midS)
    const belt = sample(midS).carry > 0
    const wideShaft = belt && flights.some(f => wideFlight(f) && midS >= f.s && midS <= f.s+f.run)
    if (atrium && start < hallStart) {
      asematunneli(layout,plain,tiles,start,cuts[j],belt)
      continue
    }
    if (central && hall && start<hallStart) {
      lobbyApproach(layout,hall,plain,tiles,lining,start,cuts[j],belt)
      continue
    }
    if (central && hall && wideShaft) {
      centralShaft(hall,plain,lining,start,cuts[j],high)
      continue
    }
    if (wideShaft && hall && skins) {
      westernShaft(layout.station.id,plain,start,cuts[j],high,sample,hall,skins)
      continue
    }
    if (!belt && hall && skins) {
      westGallery(hall,plain,tiles,skins,start,cuts[j],high)
      continue
    }
    const wallHalf = wideShaft ? 3.6 : 1.8
    const ceilHalf = wideShaft ? 2.65 : 1.21
    const ceilY = wideShaft ? 3.88 : 3.54
    for (let i=0; i<count; i++) {
      const a = start+span*i/count, b = start+span*(i+1)/count
      const l = light(a), r = light(b)
      function strip(batch:Batch,d:number,y:number,e:number,h:number,color:number,lo=1,hi=1) {
        batch.quad([a,y,d],[a,h,e],[b,h,e],[b,y,d],color,
          [lo*l,hi*l,hi*r,lo*r],Math.hypot(h-y,e-d)/3.6,(b-a)/3.6,a/3.6)
      }
      if (!belt) {
        tiles.quad([a,0,-1.8],[a,0,1.8],[b,0,1.8],[b,0,-1.8],0xcac7be,
          [l,l,r,r],1,(b-a)/3.6,a/3.6)
      } else {
        strip(plain,-wallHalf,-.29,wallHalf,-.29,dark)
      }
      strip(plain,-ceilHalf,ceilY,ceilHalf,ceilY,finish?.ceiling??0x596066)
      for (const side of sides) {
        const d = wallHalf*side
        strip(plain,d,-.29,d,.24,steel,.14,.67)
        if(finish)finish.bay(plain,a,b,d,high,wideShaft)
        else {
          strip(lining,d,.24,d,1.4,0xe7dfd0,.68,1.31)
          strip(plain,d,1.4,d,1.8,accent,.88,1.23)
          strip(lining,d,1.8,d,2.95,0xfffcf6,1.25,1.7)
        }
        strip(plain,d,2.95,ceilHalf*side,ceilY,0xd2d8d9,.74,.36)
        strip(plain,(ceilHalf+.02)*side,ceilY-.1,(ceilHalf+.02)*side,ceilY-.01,dark)
        strip(plain,(ceilHalf+.02)*side,ceilY-.1,(ceilHalf-.08)*side,ceilY-.1,0xffecc9,1.54,1.54)
        if (!belt) {
          strip(plain,d,.89,d-side*.08,.92,dark,.42,.8)
          strip(plain,d-side*.08,.92,d-side*.08,.97,steel,.6,1.2)
          strip(plain,d-side*.08,.97,d,.98,0xe7ebeb)
          strip(plain,d,.002,side*1.52,.002,dark,.26,.84)
          strip(plain,side*.11,.003,side*.15,.003,0xe6b857)
        }
        if (high&&!east) {
          strip(plain,d-side*.006,1.48,d-side*.006,1.51,0xfff0d7)
          strip(plain,side*(wideShaft ? 1.15 : .52),ceilY-.05,side*(wideShaft ? 1.15 : .52),ceilY,dark)
        }
      }
    }
    if (wideShaft) {
      // Close the wider escalator shaft bulkheads cleanly where it meets the 3.6 m landings.
      for (const [edge,sign] of [[start,1],[cuts[j],-1]] as const) {
        for (const side of sides) {
          const lo = side > 0 ? 1.8 : -3.6, hi = side > 0 ? 3.6 : -1.8
          if (sign > 0) {
            plain.quad([edge,-.29,lo],[edge,-.29,hi],[edge,ceilY,hi],[edge,ceilY,lo],0xd8d3c9)
          } else {
            plain.quad([edge,-.29,hi],[edge,-.29,lo],[edge,ceilY,lo],[edge,ceilY,hi],0xd8d3c9)
          }
        }
      }
      // Flanking yellow inclined lift (vinohissi) shafts and tracks on both sides of the 3-escalator bank.
      for (const side of sides) {
        const railD = side * 3.35
        for (let i = 0; i < count; i++) {
          const a = start + span * i / count, b = start + span * (i + 1) / count
          plain.quad([a,.28,railD],[a,2.58,railD],[b,2.58,railD],[b,.28,railD],0xe8b51a,[.72,.92,.92,.72])
          plain.quad([a,.95,railD-side*.03],[a,2.15,railD-side*.03],[b,2.15,railD-side*.03],[b,.95,railD-side*.03],0x9ab0bc,[.55,.72,.72,.55])
        }
        for (let s = start + 2; s < cuts[j] - 1; s += 3.5) {
          plain.box(s,.25,railD-side*.04,.1,2.45,.1,0xd49c10)
        }
      }
    }
  }

  for (let i=0; i<bays; i++) {
    const s = (i+.5)*spacing
    if (west||inHak(s)||inKulo(s)) continue
    if (central && (sample(s).carry || s < hallStart)) continue
    if (hall && s > hallStart-.5 && s < (kurvi?length:hall.end)+.5) continue
    if(east) {
      // The public galleries use thin transverse strips, not the hanging
      // casing and aisle poles of the old tunnel template.
      const wide=flights.some(f=>wideFlight(f)&&s>=f.s&&s<=f.s+f.run)
      const y=wide?3.77:3.446,d=wide?2.45:1.16
      plain.box(s,y,0,.12,.065,d*2,steel)
      plain.quad([s-.04,y-.004,-d],[s+.04,y-.004,-d],[s+.04,y-.004,d],[s-.04,y-.004,d],
        0xfffaeb,[1.34,1.34,1.34,1.34])
      continue
    }
    plain.box(s,3.37,0,.51,.17,2.18,dark)
    plain.box(s,3.35,0,.42,.022,2.06,steel)
    for (const d of sides) {
      const left = d*.51-.47, right = d*.51+.47
      plain.quad([s-.17,3.349,left],[s+.17,3.349,left],[s+.17,3.349,right],[s-.17,3.349,right],0xfffaeb)
      plain.box(s,.24,d*1.79,.035,2.71,.025,steel)
      if (high) {
        plain.box(s,2.96,d*1.73,.55,.09,.13,dark)
        plain.quad([s-.22,2.959,d*1.68],[s+.22,2.959,d*1.68],
          [s+.22,2.959,d*1.78],[s-.22,2.959,d*1.78],0xffedcd)
      }
    }
  }

  const boards:number[] = []
  for (const [i,s] of joins.entries()) {
    if(kurvi&&s>kurvi.end)continue
    if(hakBank&&Math.abs(s-hakBank.s)<1e-6){
      studs.quad([s-.47,.008,-2.62],[s-.47,.008,2.62],[s-.18,.008,2.62],[s-.18,.008,-2.62],
        0xffffff,undefined,10,1)
      continue
    }
    const sign = i%2 ? 1 : -1
    const d = s+sign*.53
    studs.quad([d-.15,.008,-1.58],[d-.15,.008,1.58],[d+.15,.008,1.58],[d+.15,.008,-1.58],
      0xffffff,undefined,6,1)
    // Kulosaari's glazed street sightline reaches its bank; don't hang
    // a generic tunnel sign across the bank mouth.
    if(!island)boards.push(s+sign*.82)
  }
  for (let s=10; s<length-6; s+=18) {
    if (inHak(s)) continue
    if (west && hall && s >= hall.start-7 && s <= hall.end+7) continue
    if (hall && s >= hallStart-.8 && s <= (kurvi?length:hall.end)+.8) continue
    if (!island&&!sample(s).carry && boards.every(b => Math.abs(b-s)>8)) boards.push(s)
  }
  for (const s of boards) {
    if (inHak(s)) continue
    if (central && s < hallStart && !(atrium && layout.label==='B' && Math.abs(s-flights[0].s+.82)<.01)) continue
    if (hall && s >= hallStart-.5 && s <= (kurvi?length:hall.end)+.5) continue
    plain.box(s,2.44,0,.16,.56,2.76,dark)
    for (const sign of sides) {
      plain.box(s,3,sign*.91,.06,.54,.055,steel)
      const x = s-sign*.082, d = sign*1.34
      letters.quad([x,2.47,-d],[x,2.47,d],[x,2.97,d],[x,2.97,-d],0xffffff,
        undefined,1,.49,sign>0 ? .005 : .505)
    }
  }
  const textures = [floor,stone,tactile,signs]
  const batches = [plain,tiles,lining,studs,letters]
  if (hall) {
    const hallAtlas = central ? centralAtlas(hall) : hallSignageAtlas(layout.harbour?{...hall,exits:['A']}:hall)
    const projection = atrium ? compassFrame(sample(hall.end),hall.end) : world
    const hallSigns = new Batch(projection,hallAtlas)
    const surfaces = { plain, tiles, lining }
    if (central) {
      const pavement = concourseStone(hall,high)
      surfaces.tiles = new Batch(projection,pavement)
      batches.push(surfaces.tiles)
      textures.push(pavement)
    }
    if (atrium) {
      surfaces.plain = new Batch(projection)
      surfaces.lining = new Batch(projection,stone)
      batches.push(surfaces.plain,surfaces.lining)
    }
    const hallBatches = {...surfaces,studs,hallSigns}
    if (skins) buildWesternHall(hall,hallBatches,high,skins)
    else if (central) centralHall(hall,hallBatches,high)
    else buildTicketHall(hall,hallBatches,high)
    if(hakBank)hakaniemiBank(hall,hakBank,breaks,plain,tiles,hallSigns,high)
    if(island)islandStairwell(hall,flights[0],sample,plain,tiles,hallSigns)
    textures.push(hallAtlas)
    batches.push(hallSigns)
  }
  const clock = skins && hall?.stationId===RUOHOLAHTI ? harbourClock(hall,plain,skins,world,group) : wallClock
  const release = batches.map(batch => batch.finish(group))
  if (skins) release.push(skins.finish(group))
  if (layout.harbour) release.push(harbourBranch(group,layout.harbour,layout.station,floor,high))
  return {group,update(seconds:number) {
    clock?.update(seconds)
    for (const bank of banks) bank.update(seconds)
  },dispose() {
    group.removeFromParent()
    clock?.dispose()
    for (const bank of banks) bank.dispose()
    for (const free of release) free()
    for (const map of textures) map.dispose()
  }}
}
