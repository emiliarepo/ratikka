import type { Batch, Point } from '../stations/frame.js'
import type { FlightSpan, TicketHall } from '../passage/hall.js'

export const HAK_APRON_HALF=3.10
const SHAFT_HALF=3.60
const copper=0x594037, copperLip=0x9b6b52, kick=0x3c3936, steel=0x989d99
const soffit=0x312c29, diffuser=0xfffaf0

export const isHakaniemiNorth=(h:TicketHall|undefined):h is TicketHall&{stationId:'1000105';activeExit:'A'} =>
  h?.stationId==='1000105'&&h.activeExit==='A'

function fade(t:number){
  const u=Math.max(0,Math.min(1,t))
  return u*u*(3-2*u)
}

// The furnished hall meets this width at its north-bank opening. The inner
// radius of the turn is 3.45 m; widening beyond it would fold the inner wall.
export function hakaniemiApronHalf(s:number,bank:FlightSpan){
  return HAK_APRON_HALF+(SHAFT_HALF-HAK_APRON_HALF)*fade((s-(bank.s-1.42))/1.42)
}

export function hakaniemiBank(h:TicketHall,bank:FlightSpan,breaks:readonly number[],
                            plain:Batch,tiles:Batch,hallSigns:Batch,high:boolean){
  const start=h.end, lip=bank.s, foot=bank.s+bank.run
  // Follow the same swept geometry and elevations as the walker. Keep the
  // bright ceiling beyond the bend, then switch to narrow shaft strips.
  const cuts=[...new Set([start,lip-1.42,lip,lip+2.55,foot,
    ...breaks.filter(s=>s>start&&s<foot)])].sort((a,b)=>a-b)
  const rungs=high?.09:.17
  for(let k=1;k<cuts.length;k++){
    const a=cuts[k-1],end=cuts[k]
    const n=Math.ceil((end-a)/(high?.32:.44))
    for(let i=0;i<n;i++){
      const s=a+(end-a)*i/n,t=a+(end-a)*(i+1)/n, onBelt=s>=lip
      const w=hakaniemiApronHalf(s,bank),v=hakaniemiApronHalf(t,bank)
      const y=(s:number)=>h.ceiling+.2*fade((s-lip)/2.55)
      const top=y(s), nextTop=y(t)
      const glazed=s<lip+2.55
      const luminous=glazed?2.08+(.58*fade((s-start)/1.4)):.76
      const litNext=glazed?2.08+(.58*fade((t-start)/1.4)):.76
      const roof=(x:number,d:number,dy=0):Point=>[x,y(x)+dy,d]
      const floor=(x:number,d:number):Point=>[x,onBelt?-.31:0,d]
      const p=onBelt?plain:tiles
      p.quad(floor(s,-w),floor(s,w),floor(t,v),floor(t,-v),
        onBelt?kick:0xd9d3c8,[.81,.81,.81,.81],2*w/3.7,(t-s)/3.7,s/3.7)
      plain.quad(roof(s,-w),roof(s,w),roof(t,v),roof(t,-v),soffit)

      if(glazed){
        // Use the same backlit perforated panel as the Lyyra hall, but
        // continue it over the open landing rather than putting in a door.
        const panelDrop=.149
        hallSigns.quad(roof(s,-luminous,-panelDrop),roof(s,luminous,-panelDrop),
          roof(t,litNext,-panelDrop),roof(t,-litNext,-panelDrop),diffuser,
          [.98,1.05,1.08,1.01],1,.196,.202)
      }else{
        plain.quad(roof(s,-luminous,-.11),roof(s,luminous,-.11),
          roof(t,litNext,-.11),roof(t,-litNext,-.11),0xadadab)
      }

      for(const side of [-1,1]){
        const edge=w*side, next=v*side
        const part=(x:number,j:number):Point=>[x,j,(x===s?edge:next)]
        plain.quad(part(s,onBelt?-.31:0),part(t,onBelt?-.31:0),
          part(t,.145),part(s,.145),kick)
        plain.quad(part(s,.145),part(t,.145),part(t,nextTop),part(s,top),
          copper,[.56,.59,.9,.98])
        for(let l=Math.ceil((s-1e-8)/rungs)*rungs;l<t-1e-8;l+=rungs){
          const width=(x:number)=>hakaniemiApronHalf(x,bank)*side
          const d=Math.min(t,l+rungs*.42)
          const b=[l,.15,width(l)-side*.023] as Point
          const e=[d,.15,width(d)-side*.023] as Point
          plain.quad(b,e,[d,y(d),e[2]],[l,y(l),b[2]],copperLip,[.34,.3,.85,.96])
        }
        if(!glazed){
          const d=side*(luminous+.072)
          plain.quad(roof(s,d-.033,-.126),roof(s,d+.033,-.126),
            roof(t,d+.033,-.126),roof(t,d-.033,-.126),diffuser,[1.45,1.45,1.45,1.45])
        }
      }
    }
  }

  // The combline faces the hall without the template's fake flank lifts.
  // Keep the side floors of the landing clear and no low lightbox hangs
  // across the view. A restrained bilingual panel is mounted beside it.
  for(const side of [-1,1]){
    plain.box(lip-.74,.004,side*3.1,.14,.006,.56,0xb0a38b)
    plain.box(foot,.04,side*2.7,.06,3.54,1.80,steel)
    plain.box(foot,.75,side*2.7,.08,.51,1.8,soffit)
  }
  plain.quad([foot,3.54,-1.8],[foot,3.54,1.8],[foot,3.88,1.8],[foot,3.88,-1.8],soffit)
  const p=lip-.25
  const side=2.84
  hallSigns.quad([p-1.27,2.18,side],[p+.96,2.18,side],
    [p+.96,2.62,side],[p-1.27,2.62,side],0xffffff,[1.15,1.15,1.15,1.15],1,.196,.602)
}
