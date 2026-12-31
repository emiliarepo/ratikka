import {initialLevel} from '../../render/levels.js'
import * as T from 'three'
import {onMains} from '../../render/dress.js'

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
export function wideShow({shape=SHAPE,fade=0}={}){
  const canvas=document.createElement('canvas'),w=canvas.width=initialLevel.compact?800:1600,h=canvas.height=Math.round(w*shape)
  const c=canvas.getContext('2d')
  if(!c)throw Error('The wide screens require a 2D canvas context')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  const material=onMains(new T.MeshBasicMaterial({map,toneMapped:false}))
  const loaded=new Map<Wide,ImageBitmap|undefined>()
  let shown:Wide|undefined,wanted:Wide|undefined,next:Wide|undefined,gone=false
  let mix=0,painted=0,until=-Infinity,dark=0
  // Extend only the outermost pixels of the background on extra-wide panels.
  const pad=Math.max(0,Math.round((w-h/SHAPE)/2))
  function picture(image:ImageBitmap){
    if(pad){
      c!.drawImage(image,0,0,1,image.height,0,0,pad,h)
      c!.drawImage(image,image.width-1,0,1,image.height,w-pad,0,pad,h)
    }
    c!.drawImage(image,pad,0,w-2*pad,h)
  }
  c.fillStyle='#101c2c';c.fillRect(0,0,w,h)
  function draw(){
    const image=wanted&&loaded.get(wanted)
    if(!image)return
    const coming=mix&&next&&loaded.get(next)
    const amount=coming?mix:0
    if(shown===wanted&&painted===amount)return
    picture(image)
    if(coming){
      c!.globalAlpha=amount
      picture(coming)
      c!.globalAlpha=1
    }
    shown=wanted
    painted=amount
    map.needsUpdate=true
  }
  function fetchPicture(name:Wide){
    if(loaded.has(name)||typeof createImageBitmap!=='function')return
    loaded.set(name,undefined)
    void fetch(file(name)).then(r=>r.ok?r.blob():Promise.reject(Error(r.statusText))).then(createImageBitmap).then(image=>{
      if(gone||!loaded.has(name)||loaded.get(name))return image.close()
      loaded.set(name,image)
      draw()
    }).catch(()=>{/* The picture before it stays. */})
  }
  return {material,get ready(){return shown!==undefined},update(clock:number,night:number){
    if(gone)return
    if(night!==dark){dark=night;material.color.setScalar(1-.22*night)}
    if(clock>=until-SECONDS&&clock<until-fade&&mix===0)return
    if(clock<until-SECONDS||clock>=until){
      until=(Math.floor(clock/SECONDS)+1)*SECONDS
      wanted=wideAt(clock)
      next=wideAt(clock+SECONDS)
      for(const [name,image] of loaded)if(name!==wanted&&name!==next){image?.close();loaded.delete(name)}
      fetchPicture(wanted)
      fetchPicture(next)
    }
    // Bound canvas uploads during a fade, even on a high refresh display.
    mix=fade?Math.max(0,1-Math.ceil((until-clock)*30)/(fade*30)):0
    draw()
  },dispose(){
    gone=true
    for(const image of loaded.values())image?.close()
    loaded.clear()
    map.dispose()
    material.dispose()
  }}
}
