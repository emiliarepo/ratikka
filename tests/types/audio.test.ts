import type { createSoundscape, TramVoice } from '../../src/audio/index.js'
import type { Score, TrackId } from '../../src/audio/score.js'

type Check<T extends true> = T
type Rejected<Input, Value> = [Value] extends [Input] ? false : true
type Sound = ReturnType<typeof createSoundscape>
type Frame = Parameters<Sound['update']>[0]
type Settings = ConstructorParameters<typeof Score>[0]
type DefaultVoice = Check<{} extends Frame ? true : false>
type AllVoices = Check<Equal<TramVoice, 'sm2' | 'sm4' | 'sm5' | 'sm7' | 'x54' | 'x34' | 'valmet' | 'sparakoff'>>
type Equal<A,B> = [A,B] extends [B,A] ? true : false
type UnknownStock = Check<Rejected<Frame, {stock: 'tram'}>>
type BadSpeed = Check<Rejected<Frame, {speed: string}>>
type BadPolicy = Check<Rejected<Settings['journeys'], 'menu'>>
type BadVolume = Check<Rejected<Settings['music'], string>>
type SoundClock = Check<Equal<ReturnType<Sound['context']>, AudioContext | undefined>>
type CueId = Check<Equal<Score['current'], TrackId | ''>>
type SettingsUpdate = Check<Equal<Score['settings'], Settings>>
