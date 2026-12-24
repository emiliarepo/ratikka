import * as T from 'three'

/** Pictures of the wide screens, in the order they are shown. Each is in web/adverts with `laaja` before its name. */
export const wide=['huomio','makkara','kotiin','pulut','jalkijuna','viikonloppu','laukku','tyhjaa'] as const
export type Wide=(typeof wide)[number]
/** One picture says how long it stays, so keep the two alike. */
export const SECONDS=10
/** Height of a wide picture for each metre of its width. */
export const SHAPE=.24
export const wideAt=(clock:number):Wide=>wide[((Math.floor(clock/SECONDS)%wide.length)+wide.length)%wide.length]

const file=(name:Wide)=>new URL('../../adverts/laaja'+name+'.webp',import.meta.url)

/** One lit material for the wide screens of a place. They all show the same picture. */
export function wideShow(){
  const touch=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches
  const canvas=document.createElement('canvas'),w=canvas.width=touch?800:1600,h=canvas.height=w*SHAPE
  const c=canvas.getContext('2d')
  if(!c)throw Error('The wide screens require a 2D canvas context')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  const material=new T.MeshBasicMaterial({map,toneMapped:false})
  const loaded=new Map<Wide,ImageBitmap|undefined>()
  let shown='',wanted:Wide|undefined,gone=false
  c.fillStyle='#101c2c';c.fillRect(0,0,w,h)
  function draw(){
    const image=wanted&&loaded.get(wanted)
    if(!image||shown===wanted)return
    shown=wanted!
    c!.drawImage(image,0,0,w,h)
    map.needsUpdate=true
  }
  function fetchPicture(name:Wide){
    if(loaded.has(name)||typeof createImageBitmap!=='function')return
    loaded.set(name,undefined)
    void fetch(file(name)).then(r=>r.ok?r.blob():Promise.reject(Error(r.statusText))).then(createImageBitmap).then(image=>{
      if(gone||!loaded.has(name))return image.close()
      loaded.set(name,image)
      draw()
    }).catch(()=>{/* The picture before it stays. */})
  }
  return {material,update(clock:number,night:number){
    material.color.setScalar(1-.22*night)
    const now=wideAt(clock)
    if(now===wanted)return
    wanted=now
    const next=wideAt(clock+SECONDS)
    for(const [name,image] of loaded)if(name!==now&&name!==next){image?.close();loaded.delete(name)}
    fetchPicture(now)
    fetchPicture(next)
    draw()
  },dispose(){
    gone=true
    for(const image of loaded.values())image?.close()
    map.dispose()
    material.dispose()
  }}
}
