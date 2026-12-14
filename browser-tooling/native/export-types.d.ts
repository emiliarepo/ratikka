// The browser QA stage supplies these objects. Describe only the buffer-export
// contract used by both native studies; no runtime imports in page.evaluate.
type ExportBuffer = ArrayBuffer | ArrayBufferView<ArrayBuffer>
type ExportAttribute = {
  count: number; array: ArrayBufferView<ArrayBuffer> & ArrayLike<number>
  getX(i: number): number; getY(i: number): number; getZ(i: number): number
}
type ExportPoint = {toArray(): number[]}
type ExportImage = CanvasImageSource & {width: number; height: number; data?: ExportBuffer}
type ExportTexture = {image: ExportImage; flipY?: boolean; repeat: ExportPoint}
type ExportImageRecord = {id: number; width?: number; height?: number; size?: number; png?: number}
type ExportUniforms = {
  rcLand?: {value: ExportTexture}; rcOrigin?: {value: ExportPoint};
  rcTint?: {value: ExportTexture}; rcEdges?: {value: ExportTexture};
  excluded?: {value: ExportTexture}; vehicleAtlas?: {value: ExportTexture}; badgeInk?: {value: ExportPoint};
}
interface ExportMaterial {
  opacity: number; alphaTest: number; visible: boolean; vertexColors: boolean
  color?: ExportPoint; map?: ExportTexture | null; isMeshBasicMaterial?: boolean; isMeshPhongMaterial?: boolean
  onBeforeCompile(shader: {uniforms: ExportUniforms; vertexShader: string; fragmentShader: string}): void
  customProgramCacheKey(): string
}
interface ExportNode {
  name: string
  parent: ExportNode|null
  isMesh?: boolean
  count?: number
  userData: {cell?: string; part?: number; door?: [number,number,number]}
  updateWorldMatrix(parents: boolean, children: boolean): void
  traverseVisible(visitor: (node: ExportNode) => void): void
}
interface ExportMatrix extends ExportPoint {
  transpose(): void
  elements: number[]
}
interface ExportTint {r: number; g: number; b: number}
interface ExportMesh extends ExportNode {
  parent: ExportNode
  material: ExportMaterial
  geometry: {
    attributes: {position: ExportAttribute; normal?: ExportAttribute; color?: ExportAttribute
      uv?: ExportAttribute; fieldInfo?: ExportAttribute; surfaceId?: ExportAttribute}
    computeVertexNormals(): void
    index?: ExportAttribute | null
  }
  matrixWorld: ExportPoint
  castShadow: boolean
  isInstancedMesh?: boolean
  getMatrixAt(i: number, out: ExportMatrix): void
  getColorAt(i: number, out: ExportTint): void
  instanceColor?: object
}
interface ExportEntry {
  name: string; color: number[]; alpha: number; cut: number; light: boolean; gloss: boolean
  shadow: boolean; matrix: number[]; texture: ExportImageRecord|null; flip?: boolean; repeat?: number[]
  key?: string; part?: number; door?: [number,number,number]; bellows?: boolean; tram?: boolean
  land?: ExportImageRecord|null; origin?: number[]; palette?: ExportImageRecord|null;
  edges?: ExportImageRecord|null; mask?: ExportImageRecord|null; badge?: ExportImageRecord|null;
  ink?: number[]; pos?: number; normal?: number; colors?: number; uv?: number;
  field?: number; index?: number; instances?: number; flora?: number;
}
interface MetalMotionVector extends ExportPoint {}
interface MetalMotionEye {fov: number}
interface NativeProbeThree {
  Vector3: new () => MetalMotionVector
  Matrix4: new () => ExportMatrix
  Color: new () => ExportTint
}
interface NativeProbeSky {
  reflect(eye: MetalMotionEye, reflectWater: boolean, force: boolean): void
  sky: ExportNode
  water: ExportNode
  u: {sunDir: {value: ExportPoint}}
}
interface NativeProbeScene extends ExportNode {updateMatrixWorld(): void}
interface NativeRenderProbe {fleet: {group: ExportNode}}
