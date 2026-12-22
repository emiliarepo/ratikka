import type {file, fetchCity, TileReader} from '../../src/town/ground/files.js'
import type {Tile, Ground, hydrate} from '../../src/town/ground/spatial.js'
import type {occupied} from '../../src/town/buildings/walls.js'
import type {indexMesh} from '../../src/core/triangles.js'

type Check<T extends true> = T
type Typed<T> = 0 extends (1 & T) ? false : true
type UnknownValue<T> = unknown extends T ? Typed<T> : false
type FetchResult = Check<UnknownValue<Awaited<ReturnType<typeof fetchCity>>>>
type FileResult = Check<UnknownValue<Awaited<ReturnType<typeof file>>>>
type HydrationInput = Check<UnknownValue<Parameters<typeof hydrate>[0]>>
type WorkerTile = Awaited<ReturnType<TileReader['read']>>
type Hydrated = ReturnType<typeof hydrate>
type WorkerMatches = Check<WorkerTile extends Tile & Hydrated ? true : false>
type WalkTile = Check<WorkerTile extends Parameters<typeof occupied>[0] ? true : false>
type Sample = ReturnType<Ground['surface']>
type Hit = NonNullable<ReturnType<ReturnType<typeof indexMesh>>>
type Values = Check<Typed<WorkerTile | Hydrated | Sample | Hit | Tile['buildings'][number]['tri']>>
type Buffers = Check<WorkerTile['h']['buffer'] extends ArrayBuffer ? true : false>
type MissingTile = Check<undefined extends ReturnType<Ground['tiles']['get']> ? true : false>
type NoRawTile = Check<unknown extends Parameters<Ground['tiles']['set']>[1] ? false : true>
