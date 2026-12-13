import * as T from 'three'

/** @typedef {{positions:number[],colors:number[]}} Batch */
/** @typedef {{x:number,y:number,z:number,tint:number}} Vertex */

// East-facing, starboard +Z. One flat-shaded batch and one luminous batch.
// Dimensions in metres, relative to still water.
/**
 * @param {string} kind
 * @param {number} variant
 * @param {T.Material} paint
 * @param {T.Material} light
 */
export function vessel(kind, variant, paint, light) {
  const ferry = kind === 'ferry', sail = kind === 'sloop'
  const length = ferry ? 23 : sail ? 9.2 : 7.4
  const beam = ferry ? 6 : sail ? 2.86 : 2.54
  const deck = ferry ? 1.53 : sail ? .86 : .82
  const white = 0xfff6df, navy = 0x173445, rubber = 0x20262b, teak = 0xaa7545
  const accent = ferry ? 0x14697a : [0x274864,0xbe4830,0x26685f][variant%3]
  const steel = 0xb9c4c2, red = 0xe34925
  /** @type {Batch} */
  const body = {positions:[],colors:[]}
  /** @type {Batch} */
  const lights = {positions:[],colors:[]}
  const color = new T.Color()
  /** @param {number[]} a @param {number[]} b @param {number[]} c @param {number[]} d @param {number} tint */
  function quad(a,b,c,d,tint,batch=body) {
    color.setHex(tint)
    for (const point of [a,b,c,a,c,d]) {
      batch.positions.push(...point)
      batch.colors.push(color.r,color.g,color.b)
    }
  }
  /** @param {number} x @param {number} y @param {number} z @param {number} l @param {number} h @param {number} w @param {number} tint */
  function box(x,y,z,l,h,w,tint,batch=body) {
    /** @param {number} dy */
    const ring = dy => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[x+l*u/2,y+dy*h/2,z+w*v/2])
    const a=ring(-1), b=ring(1)
    quad(a[0],a[1],a[2],a[3],tint,batch)
    quad(b[3],b[2],b[1],b[0],tint,batch)
    for(let i=0;i<4;i++) {
      const j=(i+1)%4
      quad(a[i],b[i],b[j],a[j],tint,batch)
    }
  }
  // Loft the transom, chines, boot stripe, topsides and rubbing strake.
  const stations = [[-.5,.69,.01],[-.44,.87,.01],[-.26,1,0],[.09,1,0],
    [.26,.92,.025],[.39,.62,.09],[.46,.32,.16],[.5,0,.24]]
  /** @param {number[]} station */
  const section = ([u,v,r]) => [
    [-.72,.54,navy],[.06,.87,red],[.145,.9,ferry?navy:accent],
    [deck*.76+r,.99,white],[deck*.86+r,1,rubber],[deck*.95+r,1,white],[deck+r,.98,teak]
  ].map(([y,width,tint])=> {
    const x=u*length-(u>.25?Math.max(0,deck-y)*.34:0)
    return {x,y,z:width*v*beam/2,tint}
  })
  const sections=stations.map(section)
  /** @param {Vertex} p @param {number} side */
  const point=(p,side)=>[p.x,p.y,p.z*side]
  for(let i=1;i<sections.length;i++) {
    const a=sections[i-1], b=sections[i]
    for(const side of [-1,1]) for(let j=0;j<a.length-1;j++)
      quad(point(a[j],side),point(b[j],side),point(b[j+1],side),point(a[j+1],side),a[j].tint)
    const p=a[a.length-1], q=b[b.length-1]
    quad(point(p,-1),point(p,1),point(q,1),point(q,-1),teak)
  }
  const stern=sections[0]
  for(let i=1;i<stern.length;i++) {
    const a=stern[i-1], b=stern[i]
    quad(point(a,-1),point(b,-1),point(b,1),point(a,1),a.tint)
  }
  /** @param {number} x @param {number} y @param {number} l @param {number} h @param {number} w @param {number} n */
  function cabin(x,y,l,h,w,n) {
    box(x,y+h/2,0,l,h,w,white)
    box(x,y+h+.055,0,l+.32,.14,w+.25,accent)
    box(x,y+h+.15,0,l+.22,.06,w+.18,white)
    for(const side of [-1,1]) {
      const z=side*w/2
      box(x,y+h*.61,z,l-.12,h*.61,.044,navy)
      for(let i=0;i<n;i++)
        box(x+l*((i+.5)/n-.5),y+h*.61,z*1.001+side*.025,l/n-.135,h*.49,.025,0xffd393,lights)
      for(let i=-1;i<=1;i++)
        box(x+side*(l/2+.014),y+h*.61,i*w*.30,.035,h*.56,w*.272,navy)
    }
  }
  /** @typedef {[number,number,number]} Point */
  // Tapered round stock, also used for the limbs of the fixed deck figures.
  /** @param {Point} a @param {Point} b @param {number} r @param {number} tint */
  function spar(a,b,r,tint,end=r,n=6) {
    const axis=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize()
    const u=new T.Vector3(0,Math.abs(axis.y)>.9?0:1,Math.abs(axis.y)>.9?1:0).cross(axis).normalize()
    const v=axis.clone().cross(u)
    /** @param {Point} p @param {number} radius @param {number} i */
    function rim(p,radius,i) {
      const t=i*2*Math.PI/n
      return p.map((c,k)=>c+radius*(u.getComponent(k)*Math.cos(t)+v.getComponent(k)*Math.sin(t)))
    }
    for(let i=0;i<n;i++)
      quad(rim(a,r,i),rim(a,r,i+1),rim(b,end,i+1),rim(b,end,i),tint)
    color.setHex(tint)
    for(let i=1;i<n-1;i++) {
      for(const k of [0,i,i+1]) {
        body.positions.push(...rim(b,end,k))
        body.colors.push(color.r,color.g,color.b)
      }
    }
  }
  /** @param {number} x @param {number} y @param {number} z @param {number} yaw
   * @param {number} coat @param {number} hair @param {boolean} seated */
  function person(x,y,z,yaw,coat,hair,seated=false,scale=1,skin=0xd79b72) {
    const c=Math.cos(yaw)*scale,s=Math.sin(yaw)*scale,h=seated?.53:.91
    /** @param {number} a @param {number} b @param {number} d @returns {Point} */
    const p=(a,b,d)=>[x+c*a-s*d,y+b*scale,z+s*a+c*d]
    for(const k of [-1,1]) {
      const knee=p(seated?.41:.055,.46,k*.105), foot=seated?.47:.09*k
      spar(knee,p(0,h,k*.093),.09,navy,.113)
      spar(p(foot,.08,k*.12),knee,.071,navy,.09)
      spar(p(foot-.05,.075,k*.12),p(foot+.16,.066,k*.12),.078,rubber,.069)
      const elbow=p(.035,h+.21,k*.246),hand=p(seated?.39:.18,h+(seated?.13:.025),k*.2)
      spar(p(0,h+.43,k*.177),elbow,.092,coat,.076)
      spar(elbow,hand,.078,coat,.059)
      spar(hand,p(seated?.44:.21,h+(seated?.11:-.055),k*.19),.056,skin,.044)
    }
    spar(p(0,h-.065,0),p(0,h+.46,0),.201,coat,.223,8)
    spar(p(.015,h+.44,0),p(.03,h+.53,0),.16,coat,.131)
    spar(p(.046,h+.51,0),p(.04,h+.74,0),.088,skin,.13,8)
    spar(p(-.01,h+.64,0),p(.016,h+.8,0),.133,hair,.106,8)
    if(hair===navy||hair===white)
      spar(p(.116,h+.724,0),p(.116,h+.75,0),.109,hair,.109,8)
  }
  /** @param {number} x @param {number} y @param {number} z */
  function buoy(x,y,z) {
    for(let i=0;i<16;i++) {
      const a=i*Math.PI/8,b=a+Math.PI/8
      spar([x+.326*Math.cos(a),y+.326*Math.sin(a),z],
        [x+.326*Math.cos(b),y+.326*Math.sin(b),z],.088,i%4?0xff5420:white,.088,5)
    }
  }
  // Chamfered deckhouse courses. The bridge windscreens rake out towards the visor.
  /** @param {number} aft @param {number} fore @param {number} w @param {number} y
   * @param {number} h @param {number} tint */
  function course(aft,fore,w,y,h,tint,rake=0) {
    const cut=.56
    /** @param {number} dy */
    const ring=dy=>[[aft,-w],[fore-cut+dy*rake,-w],[fore+dy*rake,cut-w],
      [fore+dy*rake,w-cut],[fore-cut+dy*rake,w],[aft,w]].map(([x,z])=>[x,y+h*dy,z])
    const a=ring(0),b=ring(1)
    for(let i=0;i<6;i++)quad(a[i],b[i],b[(i+1)%6],a[(i+1)%6],tint)
    quad(b[0],b[5],b[4],b[1],tint)
    quad(b[1],b[4],b[3],b[2],tint)
  }
  if(ferry) {
    course(-8.6,7.7,2.38,deck,2.25,white)
    course(-8.8,7.92,2.54,3.75,.16,accent)
    course(-8.77,7.87,2.51,3.91,.094,white)
    box(-3.2,4.03,0,10.7,.12,4.7,teak)
    course(2,6.6,1.96,4,.83,white)
    course(1.97,6.63,2,4.77,.12,accent)
    course(2,4.5,1.94,4.89,.94,navy)
    course(1.78,7.15,2.21,5.83,.13,accent)
    course(1.82,7.11,2.17,5.96,.11,white)
    course(2.42,6.34,1.7,6.07,.13,steel)
    box(5.96,4.94,0,.54,.24,2.65,navy)
    for(const side of [-1,1]) {
      const z=side*2.39
      box(-.76,2.89,z,15.61,1.31,.04,navy)
      box(-.76,2.07,z,15.61,.12,.04,accent)
      for(let i=0;i<12;i++) {
        const x=-7.91+1.3*i
        box(x,2.91,z+side*.035,1.16,1.06,.025,[0xffd393,0xd69762,0xffe6ad][i%3],lights)
        box(x-.65,2.89,z+side*.05,.095,1.38,.05,white)
      }
      for(let i=-1;i<=1;i++) {
        const x=side>0?7.72:-8.62
        box(x,2.88,i*1.14,.055,1.28,1.09,navy)
        box(x+side*.04,2.91,i*1.14,.025,1.05,.94,0xe9b683,lights)
      }
      for(const x of [2.12,3.39,4.65,6.05])
        box(x,5.36,side*1.96,.11,.96,.095,white)
      for(const z of [.53,1.39])
        spar([6.56,4.88,side*z],[6.88,5.86,side*z],.065,white)
      spar([-6.73,4,side*.89],[-7.26,6.05,side*.89],.53,accent,.46,10)
      spar([-7.26,6.05,side*.89],[-7.31,6.26,side*.89],.464,white,.46,10)
      spar([-7.31,6.26,side*.89],[-7.41,6.64,side*.89],.47,rubber,.44,10)
    }
    box(4.2,6.56,0,.28,.7,.25,steel)
    box(4.2,6.93,0,.29,.17,1.63,white)
  } else if(sail) {
    cabin(0,deck,3.8,.57,1.82,3)
    box(-1.34,1.68,0,4.02,.09,.09,steel)
    // Sewn panels with a cambered leech, a coloured reef band and a headsail.
    for(const jib of [false,true]) {
      const tack=jib?3.92:-3.34, head=jib?9.8:11.92
      /** @param {number} u @param {number} v */
      function panel(u,v) {
        const chord=(1-v)*(tack-.64)
        return [.64+chord*u,1.74+v*(head-1.74)-(jib?.48:0)*u*(1-v),
          (1-v)*(.54*u+.34*Math.sin(Math.PI*u))]
      }
      for(let j=0;j<10;j++)for(let i=0;i<4;i++) {
        const u=i/4,v=j/10
        quad(panel(u,v),panel(u+.25,v),panel(u+.25,v+.1),panel(u,v+.1),
          !jib&&j===6?accent:(i===0?0xe2dfd1:white))
      }
    }
  } else {
    cabin(.27,deck,3.08,1.37,2,4)
    box(-3.69,.43,0,.56,.78,.54,rubber)
    box(-2.51,1.03,0,.53,.42,1.65,teak)
    box(.22,2.45,0,.55,.23,.48,white)
  }
  const mx=ferry?5.8:sail?.64:-.78, mast=ferry?8.7:sail?12.1:3.32
  const foot=ferry?6.14:sail?1.58:2.33
  box(mx,(mast+foot)/2,0,.089,mast-foot,.089,steel)
  box(mx,mast,0,.16,.17,.16,0xfff5dc,lights)
  for(const side of [-1,1])
    box(ferry?6.14:1.55,ferry?5.73:deck+.21,side*(ferry?2.22:beam*.44),
      .24,.17,.16,side<0?0xff1306:0x00ff70,lights)
  box(-length*.5,deck,0,.12,.15,.22,white,lights)
  // Finnish ensign aft.
  const x=-length*.465, s=ferry?1:.52
  box(x,deck+s,0,.05,2*s,.05,teak)
  for(const [a,b] of [[0,.66],[.66,.94],[.94,1.55]])
    for(const [c,d] of [[0,.35],[.35,.61],[.61,.96]]) {
      /** @param {number} u @param {number} v */
    const p=(u,v)=>[x-u*s,deck+(1.96-v-u*.1)*s,-u*s*.24]
      quad(p(a,c),p(b,c),p(b,d),p(a,d),a===.66||c===.35?0x164781:white)
    }
  // Both batches have a contiguous distant silhouette. Trimming the draw
  // ranges keeps the same transforms, shadow and reflection passes.
  const bodyCount=body.positions.length/3, lampCount=lights.positions.length/3
  const height=ferry?1:sail?.56:.49,radius=ferry?.027:.016
  for(const side of [-1,1]) {
    // Follow the sheer and the narrowing bow all the way to the stem.
    for(let i=1;i<sections.length;i++) {
      const a=sections[i-1][6],b=sections[i][6],n=Math.ceil((b.x-a.x)/1.35)
      /** @param {number} t @param {number} h @returns {Point} */
      const edge=(t,h)=>[a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t+h,(a.z+(b.z-a.z)*t)*side*.977]
      for(let j=0;j<n;j++)spar(edge(j/n,0),edge(j/n,height),radius,steel,radius,4)
      for(const h of [height*.48,height])spar(edge(0,h),edge(1,h),radius,h===height?white:steel,radius,5)
    }
  }
  spar([length/2,deck+.24,0],[length/2,deck+.24+height,0],radius,steel)
  if(ferry) {
    person(5.49,4.04,0,0,0x426580,navy)
    box(5.52,5.75,0,.33,.045,.27,white)
    box(5.79,5.09,0,.13,.07,.45,0x68bbaf,lights)
    box(4.51,5.35,0,.03,.87,2.95,0x866649,lights)
    person(-2.87,4.1,1.33,.16,0xdb5b35,0x462e25,true)
    person(-4.89,4.1,-1.49,-.23,0xe3aa38,0xb87743,true)
    person(-.8,4.1,-1.92,-1.79,0x236078,0x322d2a,false,1.05,0x99624c)
    person(.25,4.1,-1.85,-2.62,0xbf473f,0xeab673,false,.94)
    person(-5.71,4.1,1.91,1.26,0x397d75,0xe4b16a)
    person(.94,4.1,1.88,1.8,0xe6a13d,0x693922,false,.96)
    for(const side of [-1,1]) {
      for(let i=0;i<=10;i++)box(-8.16+i*1.006,4.6,side*2.33,.046,1.04,.046,steel)
      box(-3.13,4.63,side*2.33,10.06,.04,.04,steel)
      box(-3.13,5.13,side*2.33,10.06,.067,.067,teak)
      for(const x of [-5,-3,-1]) {
        box(x,4.56,side*1.38,.46,.085,1.1,teak)
        for(const z of [.99,1.78])box(x,4.33,side*z,.1,.46,.07,steel)
        for(const y of [4.78,4.97])box(x-.22,y,side*1.38,.075,.16,1.1,teak)
      }
      buoy(-1.85,4.66,side*2.42)
      buoy(-9.01,2.21,side*2.62)
      for(const x of [-5.7,-2.1,1.6]) {
        const z=side*3.1
        spar([x,.53,z],[x,1.65,z],.18,rubber,.178,9)
        spar([x,1.65,z],[x,1.79,z],.178,navy,.052,9)
        spar([x,1.78,z],[x,2.54,side*2.81],.024,teak)
        spar([x,1.38,z],[x,1.43,z],.185,steel,.185,9)
      }
      // Scuffed paint below the strake and salt streaks below the drains.
      for(let i=0;i<19;i++) {
        const x=-5.87+i*.402
        const h=.07+.17*Math.sin(i*17)**2
        quad([x,1.15,side*2.976],[x+.065,1.15,side*2.976],
          [x+.05,1.15-h,side*(2.976-.266*h)],[x+.03,1.15-h,side*(2.976-.266*h)],0x314959)
      }
      for(const x of [-7.91,5.09]) {
        box(x,2.57,side*2.46,1.13,2.06,.06,accent)
        box(x,2.56,side*2.5,.97,1.98,.038,white)
        box(x,2.97,side*2.53,.71,.91,.03,navy)
        box(x+.35,2.37,side*2.57,.14,.05,.06,rubber)
      }
      for(let i=0;i<11;i++) {
        if(i===9)continue
        const x=-6.61+i*1.3
        box(x,3.27,side*2.45,1.21,.05,.04,steel)
        if(i%3!==0) {
          const seat=x+.28*Math.sin(i*17)
          box(seat,2.48,side*2.45,.4,.29,.03,navy)
          spar([seat,2.61,side*2.46],[seat,2.85,side*2.46],.112,rubber,.096)
        }
      }
      // SELKÄ in small painted block letters on each bridge wing.
      const letters=[[7,4,7,1,7],[7,4,6,4,7],[4,4,4,4,7],[5,5,6,5,5],[5,0,7,5,7,5,5]]
      for(const [i,rows] of letters.entries())for(const [j,row] of rows.entries()) {
        for(let k=0;k<3;k++)if(row&(4>>k)) {
          const x=5.16+side*(4*i+k-9)*.072,y=4.57-(j+5-rows.length)*.069,z=side*1.969
          quad([x,y,z],[x+.073,y,z],[x+.073,y-.07,z],[x,y-.07,z],navy)
        }
      }
      for(const x of [3.1,3.35,3.6,3.85,4.1])
        box(x,4.4,side*1.97,.115,.39,.04,navy)
      box(6.14,5.73,side*2.04,.42,.19,.28,navy)
      spar([3.17,6.2,side*1.18],[3.02,7.66,side*1.18],.035,steel,.018)
      spar([5.8,7.44,side*.95],[5.8,6.21,side*.29],.047,steel)
      box(8.81,1.85,side*1.03,.22,.46,.22,rubber)
      box(8.81,2.08,side*1.03,.35,.07,.26,rubber)
    }
    for(const [x,y,w] of [[-8.16,4.1,4.66],[-11.47,1.54,3.95]]) {
      for(const h of [.48,1])box(x,y+h,0,.05,.05,w,steel)
      for(const z of [-1,0,1])box(x,y+.5,z,.05,1,.05,steel)
    }
    box(5.8,7.44,0,.09,.09,2.25,white)
    box(5.8,8.05,0,.08,.08,1.02,white)
    spar([2.95,6.2,0],[2.95,6.64,0],.35,white,.28,10)
  } else if(sail) {
    person(-2.4,deck,.69,.68,0xb94524,white,true)
    for(const side of [-1,1]) {
      box(-2.77,deck+.23,side*.69,1.44,.46,.48,white)
      box(-2.77,deck+.45,side*.69,1.46,.06,.51,teak)
      spar([-.47,deck,side*1.29],[.64,10.22,0],.014,steel,.014,4)
      spar([-4.39,deck,side*.72],[.64,11.86,0],.012,steel,.012,4)
      box(0,1.29,side*.942,3.68,.22,.036,accent)
    }
    spar([-3.97,deck,0],[-2.74,1.39,0],.045,teak)
    buoy(-3.28,1.24,-1.34)
  } else {
    person(-2.5,deck,.45,.26,0xca5430,navy,true)
    for(const side of [-1,1]) {
      for(const x of [-.5,.27,1.04])box(x,1.67,side*1.05,.055,.86,.036,white)
      box(.27,1.14,side*1.018,3.09,.076,.04,accent)
      box(.27,2.54,side*.71,2.21,.04,.04,teak)
      for(const x of [-.8,1.34])box(x,2.47,side*.71,.045,.15,.045,steel)
      for(const x of [-1.76,-.34]) {
        spar([x,.32,side*1.35],[x,.93,side*1.35],.105,white,.098,8)
        spar([x,.93,side*1.35],[x,1.3,side*1.21],.021,navy)
      }
    }
    buoy(-.49,1.58,-1.14)
  }
  /** @param {Batch} batch @param {T.Material} material */
  function mesh(batch,material) {
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(batch.positions,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(batch.colors,3))
    geometry.computeVertexNormals()
    return new T.Mesh(geometry,material)
  }
  const hull=mesh(body,paint)
  hull.castShadow=hull.receiveShadow=true
  const lamps=mesh(lights,light)
  hull.add(lamps)
  /** @param {boolean} near */
  function detail(near) {
    hull.geometry.setDrawRange(0,near?Infinity:bodyCount)
    lamps.geometry.setDrawRange(0,near?Infinity:lampCount)
  }
  return {hull,length,beam,detail}
}
