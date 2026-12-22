import {MeshLambertNodeMaterial,MeshPhongNodeMaterial,PhongLightingModel,type Node,type NodeBuilder} from 'three/webgpu'

/** The light that has reached a surface, split as Three splits it. Assign to the parts. */
export type Light=Readonly<Record<'directDiffuse'|'directSpecular'|'indirectDiffuse'|'indirectSpecular',Node<'vec3'>>>
type Shape=(light:Light)=>void

/** Three's light with a last word once all lamps and shadows are in. It takes the
 * place of a hook after `<lights_fragment_end>`. Add a gleam to `directSpecular`,
 * where the old shaders used `totalEmissiveRadiance`. */
class ShapedLight extends PhongLightingModel {
  constructor(specular:boolean,private readonly shape?:Shape){super(specular)}
  override start(builder:NodeBuilder){
    super.start(builder)
    this.shape?.((builder.context as {reflectedLight:Light}).reflectedLight)
  }
}

/** Lambert. Its nodes are shared by all materials of a kind. */
export class LitMaterial extends MeshLambertNodeMaterial {
  constructor(private readonly _shape?:Shape){super()}
  override setupLightingModel(){return new ShapedLight(false,this._shape)}
}
/** Phong, for what gleams in lamp light. */
export class GlossMaterial extends MeshPhongNodeMaterial {
  constructor(private readonly _shape?:Shape){super()}
  override setupLightingModel(){return new ShapedLight(true,this._shape)}
}
