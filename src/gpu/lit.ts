import {Material} from 'three'
import {MeshLambertNodeMaterial,PhongLightingModel,type Node,type NodeBuilder} from 'three/webgpu'

/** The light that has reached a surface, split as Three splits it. Assign to the parts. */
export type Light=Readonly<Record<'directDiffuse'|'directSpecular'|'indirectDiffuse'|'indirectSpecular',Node<'vec3'>>>

/** Lambert light with a last word once all lamps and shadows are in. It takes the
 * place of a hook after `<lights_fragment_end>`. Add a gleam to `directSpecular`,
 * where the old shaders used `totalEmissiveRadiance`. */
class ShapedLight extends PhongLightingModel {
  constructor(private readonly shape:(light:Light)=>void){super(false)}
  override start(builder:NodeBuilder){
    super.start(builder)
    this.shape((builder.context as {reflectedLight:Light}).reflectedLight)
  }
}

/** Nodes shared by all materials of a kind, and what each material shapes itself. */
export class LitMaterial extends MeshLambertNodeMaterial {
  private readonly _shape:((light:Light)=>void)|undefined
  constructor(shape?:(light:Light)=>void){
    super()
    this._shape=shape
  }
  override setupLightingModel(){
    return this._shape?new ShapedLight(this._shape):new PhongLightingModel(false)
  }
}
