import type {Texture} from 'three'
import {mix,vec4} from 'three/tsl'
import type {TextureNode} from 'three/webgpu'
import type {Display} from '../gpu/display.js'
import {number} from '../gpu/nodes.js'
import {Pass,look,passPicture,pictureNode,place} from '../gpu/passes.js'

/** A long exposure. Pictures from a camera that stands still lie on each other in linear light, so houses stay sharp, trams become streaks and lamps draw lines. */
export function createExposure(){
  let [now,then]=[passPicture(),passPicture()],empty=true
  now.texture.name=then.texture.name='Exposure'
  const picture=pictureNode(now.texture),before=pictureNode(then.texture),share=number(1),turned=number(1)
  const lay=new Pass('Exposure',(()=>{
    const drawn=look(picture,place).toVar()
    // The fourth channel has the metres of the picture itself.
    return vec4(mix(look(before,place).rgb.mul(turned),drawn.rgb,share),drawn.a)
  })())
  let opened=1
  return {
    /** Lays one more picture on those before, and shows them all in its stead. `open` is all that the film multiplies the picture by now. The pictures before keep the brightness
     * that they had on it, or each dawn would flash while the film closes. */
    draw(display:Display,image:TextureNode,{seconds,step}:{seconds:number;step:number},open=1){
      const from:Texture=image.value,{width,height}=from.image as {width:number;height:number}
      if(now.width!==width||now.height!==height){
        now.setSize(width,height)
        then.setSize(width,height)
        empty=true
      }
      ;[now,then]=[then,now]
      picture.value=from
      before.value=then.texture
      share.value=empty?1:1-Math.exp(-step/seconds)
      turned.value=opened/open
      opened=open
      empty=false
      lay.draw(display,now)
      image.value=now.texture
    },
    release(){
      if(empty)return
      empty=true
      now.dispose()
      then.dispose()
    },
    dispose(){now.dispose();then.dispose();lay.dispose()}
  }
}
