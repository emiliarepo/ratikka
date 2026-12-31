# Sound, music and speech

Use this when you change effects, music or voices, or need to rebuild an audio file. The audio itself stays out of Git.

## Settings

Open **Settings → Sound** to adjust **Master volume**, **Tram and city**, **Speech** and **Music**. To hear announcements more clearly, lower **Tram and city** or **Music**. **Music on journeys** controls how often a piece starts. Choose **Off** to keep speech and effects without music.

**Next stop in Finnish and Swedish** and **Street conversations** work independently. **Show speech captions** displays both stop names or an English subtitle when a line starts. Muting audio or setting **Speech** or **Master volume** to zero also stops captions. For a local build, see [installing reviewed speech](#install-the-reviewed-speech-locally).

## Soundscape integration

Import `createSoundscape` from [the soundscape module](../src/audio/index.ts) and create one instance per simulation. Pass `true` as the second argument on a phone. Call `update` in every step, also before starting, then call `await sound.start()` directly from a click or key handler. Bind `sound.bell()` to a press. Call `suspend()` when pausing, `resume()` on return and `dispose()` on teardown. These methods can be awaited. A disposed instance stays closed. Muting fades to silence and stops the synthesis, while suspension freezes the audio clock too.

[`SoundFrame`](../src/audio/frame.ts) lists what a step says. Use simulation seconds, signed speed in m/s, the foot that lands in this frame (−1 left, 1 right, 0 none), signed curvature in rad/m, signed traction in [−1, 1] and local hour in [0, 24]. Brake, door progress, wind, volume and city density range from zero to one. `placed` holds everything around the ears, `room` how the street answers, and `floor` what lies under the shoes. Without `placed` only the tram of the frame sounds, straight ahead.

Metro stations have a mix of their own in `src/audio/metro/`. Its `step` plays footsteps on a hard floor with the echo of the hall.

## How the street is heard

Everything is synthesized in our own code, without recordings.

| Part | Where | What it does |
| --- | --- | --- |
| Ears | [src/scene/ears](../src/scene/ears/index.ts) | Finds what sounds around the camera, what houses hide and how the walls answer |
| Packer | [pack.ts](../src/audio/pack.ts) | Gives the loudest sounds a place each, and writes a step as one row of numbers |
| Engine | [engine](../src/audio/engine/engine.ts) | Makes the sound, 128 samples at a time, in a thread of its own (an AudioWorklet) |
| Host | [street.ts](../src/audio/street.ts) | Starts the thread and turns each sound to its side |

A computer keeps 16 sounds apart, and the browser turns each one to its side as a head would hear it (HRTF). A phone keeps 10, and the engine turns them itself by delay and shade. The engine asks for no memory while it runs, and it runs in Node as well, so tests and offline renders need no browser. If the thread does not start, speech and music go on without it.

Every sound travels at the speed of sound, so it arrives late and its pitch falls as it passes. It gets softer with distance and duller through the air. Houses between it and the ears take 15 dB and nearly all above 700 Hz, read from the same roof heights that the renderer uses to skip what they hide.

[The survey](../src/scene/ears/survey.ts) sends 24 rays from the ears to the walls up to three times a second. The nearest walls that face the ears each send back one echo. The tail comes from the room that the rays found: its area and height, the sky and the open ends that swallow sound, and walls that return 94% of it. Sound goes to and fro only where walls face each other, so a single wall sends it back once and nothing rings after it. The time between the echoes grows with the way from wall to wall: in a street 14 m wide half of the answer comes within 0.1 s, on a square of 80 m it comes later, and a park hardly answers at all. Tunnels and halls have fixed values. When the walls move, [the hall](../src/audio/engine/room.ts) fades one of its eight lines after the other to its new length, because lines that slide would bend the pitch. In a car the street comes through the shell, 21 dB softer and dull above 640 Hz in the cab, until the doors open.

On foot a computer hears the real houses instead. [Outlines](../src/scene/ears/outlines.ts) keeps every wall within 168 m as the map has it, to the centimetre, and [Echoes](../src/scene/ears/echoes.ts) looks along 96 directions for fronts, ends of fronts and corners. The six fronts that matter most send back one echo each, exactly after the way there and back, and none where a side street opens. Then 480 rays, 16 in a step, run between the houses until nothing is left of them. What comes back to the ears is the strength and the length of the tail. Stone returns 90%, a third of that in any direction. Under a bridge the rays meet the deck where it is drawn. A phone, and everybody in a car, keeps to the squares.

We tried two ways and compared both with a slow, exact count of rays at 65 places all over the city. The other one measured the width, height and openness of a street and read the answer from a table of shapes.

| Error, middle of the places and the worst tenth | Rays between houses | Shapes of streets | Squares of 4 m, as before |
| --- | ---: | ---: | ---: |
| Strength of the tail | 0.9 and 2.2 dB | 2.0 and 9.3 dB | 3.5 and 10.2 dB |
| Length of the tail | 0.2 and 0.9 s | 0.2 and 0.9 s | 1.9 and 2.7 s |
| Arrival of the two strongest echoes | 0.01 and 15 ms | 8.6 and 58 ms | 10 and 31 ms |

The rays won. On a desktop computer all the ears together take 0.2 ms of a step in the middle, and the walls are gathered in slices of 0.3 ms.

Rules place what the city has no data for: fans on walls, birds in trees, a van that idles, a siren some streets away and a church tower that strikes the hour from 7 to 22, one to a square of 850 m. There are no lists of places, and the times between them are never the same.

### Trams

Rough wheels and rails shake each other, and the noise excites the modes of wheel, rail and ground. It grows by about 30 dB for ten times the speed. [Measurements on embedded tram track](https://eprints.soton.ac.uk/440880) peak between 500 and 1000 Hz, ours is strongest around 500 Hz and falls off above 1 kHz, as recordings of trams do. Joints and points come from the [bed under the route](../src/core/trackbed.ts), which also shakes the car. One wheelset after the other hits them, at the place of its bogie.

Squeal follows the Tampere tram survey of 2024. Below about 20 km/h it is rare however tight the bend is, and from 40 km/h it is common. The flange hisses at 5 to 10 kHz and the tread sings at 1 to 5 kHz. Each bogie starts and stops by itself every few metres. Rain ends nearly all of it. No bogie sings on two stretches of rail in a row.

In the cab the lever clicks from notch to notch as it follows the effort, and the keys click under a finger. The wiper swishes where the blade is on the glass, which [the picture](../src/render/optics/cinema.ts) knows for each vehicle. It squeaks softly on most sweeps, never on one pitch, and thumps where it turns. No two sweeps are alike.

The current of the motors is switched at a pitch that climbs a little and wavers while the tram starts. A real one may stand still, but a pure tone that stands for seconds wears an ear out. From a certain speed the pitch follows the motor in steps, as traction inverters do. These steps lead back through the same pitches again and again, so they say nothing about the speed and fade out between 16 and 31 km/h. Teeth and motor slots take over. They climb and fall with the wheels and reach the car through its steel. A test plays each kind at 25 and 38 km/h and looks for the same peaks 1.5 times as high.

Each stock has its own steps, gears, fans, chime and state of repair in [`natures`](../src/audio/engine/tram.ts). The pitches are our own choice, as no measured spectra of these vehicles were available.

Inside a tram [the ears](../src/scene/ears/trams.ts) also say what holds the rails: a lawn and ballast swallow the wheels, setts and a slab throw them back, and `laid` in [the track bed](../src/core/trackbed.ts) gives the rails of each few streets an age. `wear` there says where short waves in the rail roar at their own pitch (46 mm from one to the next, so 180 Hz at 30 km/h), where sand or leaves fill the groove, and how readily wheels sing in a bend. Bends add waves of their own. Only stone, asphalt and slabs have a groove, the season fills it, and rain keeps it quiet. All of it belongs to a place but is invented, for nobody has measured it. In the cab the teeth of the motors step back while nothing pulls. Older cars let in more hiss (`leaky`), and each body booms at a strength of its own (`bodies`).

A car is so small that its echoes come back within 3 to 10 ms. If their lengths share a step, they agree on one pitch and the car sings it over everything. Ours once did at 1600 Hz. The lengths in [`cabin`](../src/audio/engine/room.ts) come from a search for the most even echo, and a test keeps any pitch of it within 8 dB of its neighbours.

### The city around the ears

| What one hears | Where it is made | Rule |
| --- | --- | --- |
| A sound behind a house comes from the corner of that house | `bend` in [survey.ts](../src/scene/ears/survey.ts) | The shortest way round within 70 m decides direction and loss. Only the direction moves, for a new distance would bend the pitch |
| A bridge or gateway overhead | `cover` in [survey.ts](../src/scene/ears/survey.ts) | On foot, where [the search for roofs](../src/scene/ears/overhead.ts) finds stone |
| The street from inside a car | [flank.ts](../src/audio/engine/flank.ts) | Walls throw the own wheels back at the windows, each on its side. The more stone and the nearer, the louder; a gap or a square lets the car go |
| Open doors | `through` in [the ears](../src/scene/ears/index.ts) | More comes from the side of the doors |
| Tyres | [road.ts](../src/audio/engine/road.ts) | Wet for as long as the street is, setts from the ground, snow that packs, and studs in winter on two cars of three |
| People who wait | `Crowd` in [people.ts](../src/audio/engine/people.ts) | From four who stand within 5 m of each other. No words, nobody in particular |
| The far street | `yonder` in [events.ts](../src/scene/ears/events.ts) | A bicycle bell or a bus that kneels, 40 to 85 m away and out of sight. By hour, season, rain and how busy the place is, about one or two a minute at noon, seldom the same twice in a row |
| Whoever drives | [driver.ts](../src/audio/engine/driver.ts) | A sleeve at the lever and the bell, a seat that creaks at a joint harder than the last ones. Breath only while the tram stands, and clear only when the night is quiet: doors shut, no rain, and the fans slowed down after five seconds |
| What rushes past the window | [rush.ts](../src/scene/ears/rush.ts) | Masts, signs, trees, shelters, piers and vehicles within 5.5 m of the car. A short push of air, deeper from something big and higher at speed, on the side where it stands. A bridge overhead gives one at each end |
| Relays, contactors, the valve of the compressor | [tram.ts](../src/audio/engine/tram.ts) | Relays with doors and brakes. Contactors only in the old cars, one after the other as they start |
| The contactor of a cabinet in the street | `relay` in [things.ts](../src/audio/engine/things.ts) | Where the lamps of a district come on, within 900 m and never nearer than 9 m |
| What the mains hum | [hum.ts](../src/audio/engine/hum.ts), placed by [hush.ts](../src/scene/ears/hush.ts) | From 21 to 5 o'clock, not on phones: lit shops with their fans, one stop and one grille within 22 m. 100 Hz and what lies above it, so soft that nobody notices |
| A heavy breaker and a car alarm far off | `drop` and `alarm` in [things.ts](../src/audio/engine/things.ts) | Winter nights. Each has a place in the city and arrives after its distance at 343 m/s, softer and duller the farther away it is |
| Sand and slipping wheels | [tram.ts](../src/audio/engine/tram.ts) | From the front wheels, for as long as the train says so |
| A train far away | [long-distance](../src/vehicles/long-distance/index.ts) | Up to 900 m, where houses and the noise of the day leave something of it |

A phone does not look for corners and looks up for roofs only in the rain. Everything else is the same.

What has no place of its own reaches the echo of the street through one entry, `answer` in [the engine](../src/audio/engine/engine.ts): the rockets, the own wheels, thunder. Pass a block and how loud it is at one metre. The shape of the street does the rest.

Sounds in the cab need a look at their peak as well as their level. A sound of a few hundredths of a second starts 55 ms late, or it is over before its place has faded in. A seat that creaked 25 dB too loudly passed a test of levels and was found by the one that compares the loudest second with the bell.

### Beside real recordings

On 31 December 2026 we compared our rides with eight public recordings from [Freesound](https://freesound.org): seven from Helsinki ([a tram that passes](https://freesound.org/s/614003/), [one that arrives and turns](https://freesound.org/s/651257/), [Mäkelänkatu](https://freesound.org/s/651260/), [a ride inside](https://freesound.org/s/797673/), [three from passages](https://freesound.org/s/71116/)) and [one from inside a tram in Prague](https://freesound.org/s/340474/). They were only measured. Nothing of them is in the game or in Git. Their loudness is not known, so only shapes count, and each recorder has a bass of its own.

| What | Recordings | Ours before | Ours now |
| --- | --- | --- | --- |
| 4 kHz below the loudest octave, dry street and tram outdoors | 15 to 25 dB | 7 to 9 dB | 14 to 16 dB |
| 8 kHz, the same | 15 to 33 dB | 12 to 14 dB | 22 to 24 dB |
| 63 Hz below the loudest octave on a seat | 0 to 5 dB | 8 dB | 0 dB |
| 1 kHz, the same | 9 to 18 dB | 5 dB | 5 dB |
| Hard cracks of steel in a second beside the track | 0.3 to 0.6 | 0 to 0.3 | 0.1 to 0.65 |
| Loudness range of a ride on a seat | 7 to 8 LU | 10 LU | 11 LU |
| Loudness range beside the track | 17 to 25 LU | 9 LU | 11 LU |

Rules that came out of it, kept by [a test](../tests/like-recorded.test.mts):

- White noise through one gentle filter still hisses. Whatever hums, rolls or blows gets a second pole.
- A street is never one even noise. [What nobody sees](../src/audio/engine/beyond.ts) comes and goes streets away, and a lorry thuds there.
- Gears lie in the noise of the wheels. Their pitch still tells the speed, but the note trembles as teeth do.
- A gap in the rail cracks from the lowest to the highest tones. Loose things in the car rattle now and then.
- Whatever has gone on for long fades out over a third of a second when it loses its place among the sounds.
- The ear gets used to a loud place in seconds and not at once, so a tram that passes may be louder than the street.

Filters in the loops of [tram.ts](../src/audio/engine/tram.ts) and [voice.ts](../src/audio/engine/voice.ts) that run for every sample are written out. The JavaScript engine stops folding calls into a loop this large, which took a phone 8% more time.

A seat still has too much between 500 Hz and 1 kHz, and a street still has less range than a recorded one. How long a street rings could not be compared, for no bang in the recordings stood far enough out of its street.

### A tram at a stop

Whoever stands on the platform with closed eyes knows what happens: the rails sing, a note falls, a brake squeals or not, air sighs, the doors warn and move, people step out and in, and the note climbs away.

| What one hears | Where it is made | Rule |
| --- | --- | --- |
| Rails that sing before a tram is there and after it has gone | `sings` in [trams.ts](../src/scene/ears/trams.ts), `Rails` in [things.ts](../src/audio/engine/things.ts) | On foot, within 15 m of the track. From 210 m, a third as loud every 49 m, so that far away they are only a hint |
| The note of teeth and motors | [tram.ts](../src/audio/engine/tram.ts) | It falls and climbs with the speed and is louder beside the track than inside |
| A brake that sings on the last metres | `Halt` in [tram.ts](../src/audio/engine/tram.ts) | Two stops of five in the dry and three of four in the wet. One bogie, at most 2.6 seconds, so a tram that creeps does not sing all the way |
| The sigh of the springs | [tram.ts](../src/audio/engine/tram.ts) | A quarter of a second after it stands, if it has driven before. Soft inside |
| Wheels that shake the ground | `RUMBLE` in [tram.ts](../src/audio/engine/tram.ts) | Only outside, at 41 and 63 Hz. One feels it more than one hears it, and it comes round a corner before the rest |
| The brake that lets go before the tram leaves | [tram.ts](../src/audio/engine/tram.ts) | A short breath where the brakes run on air, and a clunk where they do not |
| A bell for whoever walks in the way | `warned` in [the ears](../src/scene/ears/index.ts) | On a computer. 14 to 30 m ahead of the middle of a tram, two strokes, and not again for 45 seconds |
| Warning, doors and rubber | `gate` in [tram.ts](../src/audio/engine/tram.ts) | Front, middle and end each from their own place, up to 90 ms apart. Inside from everywhere. Outside the warning has to stand out of the passing cars |
| Steps on the floor of the car, and voices through open doors | `onStep` and `riders` in [the ears](../src/scene/ears/index.ts) | Hollow steps inside. Voices as many as the street has people |

A strong falling note between 200 and 300 Hz and thuds of doors below 400 Hz are what the spectrograms of recorded trams in Tampere and Nottingham on Freesound show. Only their pictures were looked at.

No chip on a rail may stand out by more than `CRACK`. At 22 the clicks of a tram that drew in were the loudest thing at the stop, 21 dB over its rolling. Cloth of the driver slides in and out within a tenth of a second and stays under the fans, or each notch of the lever hisses.

Nothing is a point when it is close. `sizeOf` in [pack.ts](../src/audio/pack.ts) gives cars, lorries and the beeper of a crossing half their size in metres, and within that they grow no louder. From twice their size on nothing changes. Without it a beeper half a metre from the ear and a car beside the platform peaked at -4 dBFS.

In a car the wheels, the fan and the voices behind come from around the ears (`Around` in [room.ts](../src/audio/engine/room.ts)), and each window faces its own side of the street. What the ears share stays the same, so nothing is lost on one speaker.

`node qa/replay.mjs RIDE.heard.json.gz OUT.wav` makes the sound of a ride again without a browser, with `--without` and `--only` to find what clicks. `qa.ride --log` writes the file. [`tests/stop-sound.test.mts`](../tests/stop-sound.test.mts) holds the order of a stop.

`node qa/arrival.mjs STAGE OUT` lets a tram arrive at stops of the real city and writes 32 s of each: a narrow street, a square, an underpass, a park, snow and rain. It needs no browser. `--web OLD` plays another build, and `--levels` measures every source alone at 1, 10 and 50 m. `node qa/winter_sound.mjs STAGE OUT street above` plays a late winter night on the pavement and 700 m over it, and prints how loud each band is around its middle.

What is small must stay below what is large. The loudest eighth of a second at one metre, in dB(A):

| Source | Before | Now |
| --- | ---: | ---: |
| Tram at 32 km/h | 91 | 95 |
| Crossing on red and on green | 71 and 72 | 62 and 63 |
| Step of somebody else on stone | 63 | 54 |
| Stick | 76 | 67 |
| Wings of a pigeon | 79 | 70 |
| Brake of a bicycle | 85 | 76 |
| Rails | 74 | 77 |
| Front door | 73 | 70 |
| Fan in a wall | 66 | 57 |
| Car at 30 km/h, without change | 76 | 76 |
| Talk, without change | 72 | 72 |

How far the events of a stop stand out of what goes on between them, in the octave where they do so most:

| Where | Sigh | Doors open | Doors shut | Bell | Leaves | From the quietest to the loudest twentieth |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Narrow street | 24 dB | 22 dB | 20 dB | | 22 dB | 20 dB |
| Square | 25 dB | 19 dB | 17 dB | | 22 dB | 20 dB |
| Narrow street in the rain | 15 dB | 14 dB | 18 dB | | 15 dB | 15 dB |
| Cab in the rain | | 19 dB | 25 dB | 20 dB | 12 dB | 9 dB |

In a cab in the rain the doors were 1 to 4 dB(A) above the rain before, and are 11 to 14 dB(A) now.

- Doors and brakes have soft edges, and on the finished sound they take 190 to 530 ms to fall by 10 dB, as heavy things do. Edges of a few milliseconds that are gone at once sound like a switch.
- Outside a tram at one speed drifts by about 7 dB, for no two stretches of rail carry alike (`STRETCH` and `UNEVEN` in [tram.ts](../src/audio/engine/tram.ts)). One that only gets louder sounds like a tape.
- On a computer the lowest tones outside stand around the ears (`Ground` in [room.ts](../src/audio/engine/room.ts)). Both ears agree to 0 to .4 there and not to .6. One speaker loses nothing.
- The echo counts for an ear and not for a point in the open, or it hides that a tram comes nearer. Rays from trams 3 to 80 m down seven streets fall no faster with distance than the rule of 14 m in [voice.ts](../src/audio/engine/voice.ts).
- A tram begins at the level of the street's own bed 160 m away, and the last 40 m bring most of the rest: 47 to 71 dB(A) for one that rolls in at 8 m/s. Whoever stands where it stops hears less of that, for it brakes before it is there. The ears find a tram from 240 m, where it is still silent (`COMES` in [trams.ts](../src/scene/ears/trams.ts)).

We found no published maximum for a tram of this kind at this speed and distance, so its level stands on the values below. For the ticks of a crossing, [guidance](https://www.access-board.gov/research/prow/common-problems-aps-installation/installation-issues/) asks for at most 5 dB above the street, heard from 2 to 4 m.

### Seen and heard

What somebody sees happen, they hear: at that place, in the same step, and as strong as it looks. Whoever draws it tells [the happenings](../src/scene/ears/happenings.ts), which the ears read in the same step. `at` may move on, and the sound goes with it. [things.ts](../src/audio/engine/things.ts) makes the sounds. Do not give the ears a timer of their own for something that is drawn, or a sound without a picture ticks like a fault.

| What | Told by | Where one hears it | On a whole ride on line 12 |
| --- | --- | --- | ---: |
| A wheel in the middle of a puddle or of slush | [wake.ts](../src/life/winter/wake.ts) | Everywhere | 3 a minute under the own tram on a soaked street |
| An arc on a frosty wire | [arcs.ts](../src/life/winter/arcs.ts) | Everywhere, and softly | 0 to 3, at most 5 on a frosty morning. The same tram gets 2.1 km of rest after each |
| Keys on their band | [loose.ts](../src/vehicles/desk/loose.ts) | Cab | up to 5 |
| Coffee that goes over | [loose.ts](../src/vehicles/desk/loose.ts) | Cab | 4 with a brisk driver, none with a gentle one |
| A hand strap that swings far out | [straps.ts](../src/vehicles/straps.ts) | Saloon | 19 |
| A bird that takes off | [the ears](../src/scene/ears/index.ts) | On foot | |
| A crossing, slow on red and fast on green | the drawn lamp | On foot, within 17 m | |
| A pram, a wheelchair or a pushed bicycle | the walker | On foot, within 25 m | |
| The blade of a snow tractor | the vehicle | Everywhere | |
| Leaves behind the wheels | [wake.ts](../src/life/winter/wake.ts) | Everywhere but under the own cab, which covers them | |
| A suitcase, which clatters on setts | the passenger at the central station | On foot | |
| A stick with every other step | the walker | On foot, near | |
| The brake of a bicycle, more often in rain | the cyclist who slows down | On foot, within 26 m | |

Wheels find some water all the time, so only the deepest part of a puddle is heard, and the same wheels not again for ten seconds. Count a new sound over a whole ride before it goes in.

### Small voices of a street

On foot everything within about 25 m has a small voice at its own place, and what is beyond joins a bed that is as busy as the street is. Nothing here is heard where it is not drawn, except birds in the trees and over the roofs.

| Voice | Where it is made | Rule | In ten minutes of a wet evening |
| --- | --- | --- | ---: |
| Shoes | `Steps` in [people.ts](../src/audio/engine/people.ts), [shoes.ts](../src/audio/engine/shoes.ts) | The drawn shoes decide: leather, foam, a heel, a boot or a sandal. Each on the ground that it treads, in the puddle that it meets. The nearest six within 25 m | 4 at a time |
| One pair in an empty street | `feet` in [the ears](../src/scene/ears/index.ts) | With two walkers or fewer, from 70 m | at night 1 at a time |
| Tyres | [road.ts](../src/audio/engine/road.ts) | Fine drops hiss above 4 kHz on a wet road. A puddle flies up for as long as the wheels are in it. The nearest six cars | 1.4 at a time |
| Bicycle | [road.ts](../src/audio/engine/road.ts) | Whoever rides pedals for 3 to 9 seconds and then rolls for 1 to 4, and the hub ticks | 1.4 at a time |
| A door, and the room behind it for two seconds | [doors.ts](../src/audio/engine/doors.ts), [fixtures.ts](../src/scene/ears/fixtures.ts) | A real door of the map, open at this hour: stairs, a shop or a pub. The drawn doors stay shut, so it is one that nobody is looking at | 13 |
| Rain pipe and drain | `Water` in [nature.ts](../src/audio/engine/nature.ts) | The drawn pipes within 16 m and the nearest drain of the map within 11 m. They pour in the rain, and drip while the street is wet | 20 |
| Flag | `fly` in [things.ts](../src/audio/engine/things.ts) | Only one that is out, in the wind. The cloth beats, and its ring taps the pole | only on flag days |
| Shop sign | `creak` in [things.ts](../src/audio/engine/things.ts) | One that hangs from an arm, when the wind is up, and not again for one to three minutes | 4 |
| Birds | `singers` in [events.ts](../src/scene/ears/events.ts) | A blackbird before sunrise and at dusk in spring and summer, crows on the way to and from their sleeping trees in the dark half of the year, gulls over the roofs in the light one, sparrows and tits by day | none after dark |
| The rest | [bed.ts](../src/audio/engine/bed.ts) | Counts who walks and drives within 70 and 190 m and has no voice of their own | |

We tried another way on the same minute: a bed composed for the district and the hour, with solos that have nothing to do with what is seen. Your own shoes are left out here, and the cars are the same in all three.

| 2 to 8 kHz, a wet evening street | Before | Composed bed with solos | Voices of what is seen |
| --- | ---: | ---: | ---: |
| Events in a minute that stand 6 dB out of their ground | 26 | 55 | 79 |
| The same, 10 dB | 1 | 5 | 18 |
| The loudest twentieth above the ground, in the quiet half of the minute | 5.5 dB | 5.8 dB | 7.5 dB |
| Loudness of the minute | 63.9 dB(A) | 63.7 dB(A) | 63.7 dB(A) |

With its bed 8 dB louder the composed one had only 6 events a minute, your own shoes included, for a bed that never ends fills the gaps in which one hears small things. The voices won.

- A shoe is as loud on somebody else as on you. They were 8 dB apart, and then nobody else was there.
- A car far down the street stays between the parked cars. It fills the street like one 6 m away (`ROADS` in [engine.ts](../src/audio/engine/engine.ts)), and a tram like one 14 m away.
- A knock can be no higher than it is short. A heel touches the stone for half a millisecond, or it is as dull as a boot.
- A drain stands 6 dB out of the rain around 250 Hz from 3 m, 4 dB from 6 m, and is gone at 10 m. Its place is the one in the map from which the street is drawn.
- A siren comes some five times in an hour of the centre by day, less than a fifth of that among few houses, and a third of it at night.
- Two who pass each other are no couple. They have to be side by side for 2.5 seconds before they talk.

`node qa/street.mjs STAGE OUT` walks for a minute through the same street by day, in the evening, in rain and snow, at night and at dawn. It needs no browser. `--count` lists how often each voice begins in ten minutes. Run it for every new voice: what is rare must stay rare.

### Traffic, weather and people

Tyre noise peaks near 800 Hz and grows by 10 dB when the speed doubles. On a [wet road](https://www.trl.co.uk/uploads/trl/documents/LR601.pdf) it gains most above 1 kHz. Some cars and buses are electric and hum below 25 km/h. Rain is a wash of thousands of small drops, and the few that stand out of it are soft and much alike. Light rain has smaller drops and not fewer. Drops that spring out of silence, or that only one ear hears, crackle like a loose wire. On the windscreen right before the driver there are so many small bright ticks that they hiss between 2 and 8 kHz, louder with more rain and more speed. In dry weather air hisses past the seams of the cab. A fifth of the energy in a rainy cab lies above 2 kHz, and a twentieth on a dry day. Wind whistles only in strong gusts. Houses all around take half of the wind. Snow dampens the street and its echo, and crunches louder than a step on stone, or a storm would cover it. A drop, a dent in the rail or a joint pushes for as long as a drop needs to flatten or a wheel to roll over it. Anything that begins within one sample ticks like a broken loudspeaker. That goes for the bubbles of the sea too: they swell in, and gurgle only under a wave that breaks. Chips on a rail hardly stand out of the others. Steps have a heel, a sole and the grit of the floor, and slap on wet ground. On stone they stand 8 dB or more above the street between 1.5 and 9 kHz, also by day. Talk has the rhythm and vowels of speech and no words.

On foot the rain swells and eases within seconds, by about 5 LU. About ten drops a second fall close enough to be heard one by one: they splash on stone, ring on a parked car and thud into grass. A roof takes them and most of the hiss away, and drums as [what it is made of](../src/audio/engine/rain.ts): the glass of a stop, the cloth over a shop window, leaves, sheet metal, or stone, which hardly sounds and leaves the drips along its edge. [The ears](../src/scene/ears/overhead.ts) look for floors, bridges, stops and trees in the same place as the map of [dry ground](../src/town/ground/shelter.ts), so it is dry to the ear where it is dry to the eye. Each station draws its platform roof in its own way, and there is no list of them. So [the ears look straight up](../src/scene/ears/drawn.ts) at the shapes that are drawn, one square metre at a time. What light falls through is glass, what is over 0.6 m thick is stone, and the rest is sheet metal. Packed shapes stay packed.

The hiss of heavy rain covers a shoe from 1 kHz on, and the speaker of a phone does not play its thud at 100 Hz. So the slap of a sole on wet ground lies at 430 to 600 Hz. With it a step on wet stone is about 4 dB louder than on dry stone, and the loudest reaches 62 dB(A).

### The night of the rockets

[The plan](../src/scene/midnight/plan.ts) decides whether a winter night has rockets, and names each one. [The ears](../src/scene/ears/midnight.ts) fetch it a quarter of a second at a time and keep every burst until its sound arrives, at 330 m/s in frost. So each bang belongs to a flash. Rockets from a shop count within 1.3 km, and beyond that they are part of the thunder. Great shells over water count within 6.5 km, as far as they are seen. On all other nights none of this exists: no thread memory, no bearings for the browser, no voices.

[The thread](../src/audio/engine/midnight.ts) gives a bang within 700 m a place of its own if it is as loud as the last one, or the ear has had a moment to forget that. There are 12 such places on a computer and 6 on a phone: the push of the charge, its echo from the ground, the hiss of the stars, the crackle and the sizzle of a willow. All others belong to the bed. They wait in a short row, one or two are written ahead per block as a few soft pushes, and the faintest is dropped when the row is full. When the thread needs over 0.3 of its time, the row and the places shrink until it needs less than half. After a near bang the bed steps back by 9 dB for half a second, as it does in an ear. A rocket of 40 mm has the 120 dB at 15 m that the European norm allows. Air takes 6 dB at 1 kHz after 1 km, at 2.9 kHz after 250 m and at 340 Hz after 4 km. A roof in the way bends the sound, and the longer the way round is, the duller it gets.

The sky has six bearings that stand still over the city while the head turns. On a computer the browser turns them, on a phone and in a car the thread does. Walls that face each other throw a bang to and fro six times, besides the echo of the street. Beneath it rolls what is too far to stand out. A guard looks one block ahead, so that nothing passes 0.42 of full scale before the echo, or 0.5 where the browser turns the bearings. In the cab the windscreen lets in more of a bang than of the street, and the own tram steps back by up to 6 dB, or nobody would hear the sky on the move. A shell from 75 mm on also shakes the car: what it has below 120 Hz comes through wheels and floor, and its crack does not.

The cathedral strikes twelve from its own place. Ships lie at the terminals and where a hull keeps a passage open in the ice, two in each harbour, and blow four to six seconds at a time in different keys. The pitches of bell and horns are our own choice. All trams within 650 m ring, and up to five answer the player one after another. Now and then a dog barks 300 m away behind the houses, and gulls leave the nearest harbour.

Compared with ten field recordings of midnight on New Year’s Eve from Freesound and radio aporee (Berlin, Athens, Bytom, Regensburg and others), which were only analysed. dB in each octave against the loudest one, and how far the loud moments of 50 ms stand above the middle:

| | 63 | 125 | 250 | 500 | 1k | 2k | 4k | 8k | loudest 10% | loudest 1% |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Recordings, middle of ten | −14 | −6 | 0 | −1 | −6 | −10 | −17 | −30 | 8.6 | 15 |
| Street, 5 to 23 s after midnight | −3 | 0 | 0 | −4 | −9 | −10 | −15 | −21 | 8.9 | 13.5 |
| Bridge | −1 | 0 | −3 | −7 | −12 | −11 | −17 | −24 | 8.5 | 11.6 |

Recorders cut low tones, so 63 Hz says little. In the game, where 25 rockets a second burst within 300 m of a street, its loudest 1% stands about 10 dB above the middle. For that the houses throw less to and fro the busier the night is. A block of 2.67 ms takes 0.17 ms with the settings of a phone and 0.18 ms with those of a computer, and the slowest 0.24 ms, on a Mac without the time that other programs take. The ears take 0.2 ms of a step. `node qa/midnight_sound.mjs street 5 20 out.f32` renders the night without a browser, and the rides `midnight-walk`, `midnight-doors`, `midnight-bell`, `midnight-late` and `night-rockets` of `qa.ride` run through it in the game.

### Thunder

[The ears](../src/scene/ears/thunder.ts) cut the channel of a strike into stretches of 22 m, and add the kilometres that it has run inside the cloud. Each stretch is one push of air, heard as late as its way is long at 340 m/s. So a strike beside the street cracks and then rolls for a quarter of a minute, and a far one only rolls. The thread of the rockets plays the pushes, with their bearings, the houses in between and the echo between walls.

### Checks and costs

Every source has the level that it has in real life. `db(94)` stands for about 94 dB(A) at one metre, less what the filters of a source take away. The engine then lowers loud places and lifts quiet ones, as ears do, and turns the cab up by 4 dB. Set a new source by its real level, not by how it fits into the mix. A test keeps a passing car above the city behind it, and a tram above the car.

| Source | Level in dB(A) |
| --- | ---: |
| Busy street by day, and at night | 53 and 46 |
| Car at 5 m, 30 km/h | 66 |
| Bus at 5 m, 30 km/h | 71 |
| Artic at 7.5 m, 30 and 45 km/h | 73 and 78 |
| Artic at 6 m, standing with its fans on | 55 |
| Cab, standing and at 45 km/h | 52 and 68 |
| Heavy rain in the street | 61 |
| Gull at 31 m | 64 |

The engine bends what goes above 0.6 of full scale and lets nothing past 0.98. Inside a car the bell, the doors and the joints together reach 0.88, also when somebody rings as fast as the button allows. The bell hangs outside, so whoever sits inside hears it 6 dB softer. There is no horn.

[`tests/street-sound.test.mts`](../tests/street-sound.test.mts) runs the engine in Node: every vehicle starts and stops without clipping, a passing car changes sides, and the ears meet the same joints as the springs. `python3 qa/turn.py browser .venv/bin/python -m qa.audio` plays the same through a real browser, for a computer and a phone, at 15 and 60 steps a second. `python -m qa.flaws FILE.wav` looks in any recording for what an ear would mind: clicks, crackle, a hiss that ducks after loud moments, tones that stand still for over a second and patterns that come again after 1 to 20 seconds. For the sound of a whole ride use [`qa.ride`](../qa/ride.py) with `--sound-only`.

Measured on an Apple silicon Mac in December 2026: finding all sounds, the echo and the packet takes 0.1 ms of a step. The thread takes 1 to 7% of one core with the settings of a phone and up to 11% with those of a computer. No node is made while the game runs. The thread is one file of 54 kB, or 22 kB compressed. The search for roofs runs only on foot, and on a phone only in the rain, for 0.2 ms of a frame until it is done, and starts again every 24 m.

A block lasts 2.67 ms. With the settings of a phone half of the blocks take under 0.04 ms in an empty street in the rain, 0.08 ms in a busy one and 0.13 ms in a saloon in the rain, with all 10 places in use. On a processor four times slower that is 6 to 19% of the time there is, and the slowest of a hundred blocks takes up to 58%. When the page is 100 ms late the thread goes on by itself: everything keeps moving as it last did for 120 ms, so there is no gap, click or repeat, and the pitch of whatever passes at 11 m/s is off by 27 cents at most for a moment.

The three [outdoor raves](events.md#pop-up-parks) rotate with the evening programme. Only a stage drawn on clear meadow ground supplies a cue. The camera determines distance and stereo position. The effects mixer loads one stereo loop on approach. Treble and volume fall with distance. Leaving the 145 m radius stops playback and releases the buffer. No rave music loads at startup.

The hiss of water on hot stones, the gull, its beak on the glass and its gulp are tones and bands of noise in [`antics.ts`](../src/audio/antics.ts). They are our own work and nothing was recorded or sampled.

The three MP3s in `web/audio/raves` come from the owner’s Phase Garden project at c696b00. Render Autopilot with makeBank and exportWave at 48 kHz, seed 45038117, no gestures, worlds 2 (Helios), 6 (Switchyard) and 0 (Orchid). Skip 24 bars and take 32 bars at 132, 136 and 128 BPM respectively. Crossfade the following 100 ms into the start and encode at 160 kbps.

Each series of the Metro has [its own voice](../src/audio/metro/trains.ts): bass, body, wheels, rail and air as bands of noise, and the notes of its motors. [The track](../src/travel/metro/track.ts) says how it sounds at a place. Tunnel, bridge, curves, braking stretches and the width of a platform come from the map. The welds are the ones that rock the cars. How rough a stretch of rail is belongs to the place too, but is invented, for nobody has measured it. The noise is different on each side, so it stands around the ears. A knock is the rail first, then the carriage a little later and lower. A phone leaves out the lowest bass and the hum of the motors, the second side of the noise and the long echoes.

In a car the rolling hides whatever is not hard. A crossing therefore strikes the floor several times harder than its bend says (`BLOW`), and the body answers 14 ms later and lower. Each axle also has a hard edge between 600 and 1500 Hz (`EDGE`), 6 to 7 dB over the rolling in an X54 and 4 to 6 dB in a Valmet. Small knocks are lifted towards it while the wheels roll (`LIFT`), and the even part of the rolling is 4 dB softer than its physics (`EVEN`). About 175 axles a minute meet something hard on line 12. Before that lift 25 of these stood 6 dB out of the half second around them in a minute of the noon cab, and 50 with it, while the ride as a whole measures the same. A tram that stands is 12 to 15 dB quieter than one at 40 km/h.

What to measure a ride against: real trains move by 2 to 4 dB over 4-second averages while they drive on steadily, and trams by up to 7. Above 500 Hz the two sides agree by less than .4. Knocks and doors rise within 13 to 30 ms and take 150 to 550 ms to fall by 10 dB. In a tram 40 Hz lies about 10 to 19 dB below 125 Hz.

Metro trains use their own effects in [`src/audio/metro`](../src/audio/metro/index.ts), with oscillators, seeded noise and two synthetic room responses. Nothing is recorded from a real train or station. Effects drop under speech, there is one call per leg and one door warning per dwell, and a driver who holds the doors open does not get the scheduled warning.

## Music

[The track list](../src/audio/score.ts) has eleven original pieces, committed in `web/audio/tracks`. The game loads one at a time, when it is about to play. It decodes 15 seconds at a time and holds two such pieces, because a whole decoded track takes 50 MB. [The player](../src/audio/pieces.ts) finds the exact sample where the next piece goes on by comparing the part that both share. A new track must be an MP3 at 32, 44.1 or 48 kHz. Another file still plays, but decoded as a whole.

| File | Title | Length | Loudness | True peak | Range |
| --- | --- | ---: | ---: | ---: | ---: |
| `tango.mp3` | Vaihto Hakaniemessä | 2:09 | −19.5 LUFS | −6.2 dBTP | 6.5 LU |
| `solo.mp3` | Vaihto Hakaniemessä, yksin | 1:55 | −19.4 LUFS | −8.1 dBTP | 4.2 LU |
| `standing.mp3` | Merinäköala, seisomapaikka | 1:58 | −19.4 LUFS | −6.7 dBTP | 5.6 LU |
| `window.mp3` | Ikkunapaikka merelle | 2:07 | −19.4 LUFS | −5.9 dBTP | 5.3 LU |
| `metro.mp3` | Seuraava asema, sama tunneli | 2:10 | −19.5 LUFS | −6.0 dBTP | 7.9 LU |
| `escalator.mp3` | Haitari liukuportaissa | 2:11 | −19.4 LUFS | −6.9 dBTP | 4.6 LU |
| `empty.mp3` | Tyhjä vaunu, valot päällä | 2:08 | −19.4 LUFS | −7.2 dBTP | 7.5 LU |
| `kantele.mp3` | Lunta vaihteessa | 2:07 | −19.5 LUFS | −6.7 dBTP | 7.5 LU |
| `bay.mp3` | Selkävesi | 1:52 | −23.0 LUFS | −6.0 dBTP | 6.4 LU |
| `frost.mp3` | Pakkasaamu | 2:02 | −23.0 LUFS | −6.9 dBTP | 7.3 LU |
| `harbour.mp3` | Iltasatama | 1:59 | −23.0 LUFS | −7.6 dBTP | 7.3 LU |

The first eight are arranged in code from [CC0 recordings](sources.md#soundtrack) and synthesis, in [auditions](../media/score/auditions/render.py). All eight are built on the call A, D, E, B, and the tango and its solo version are the same tune. The last three come from the older score in [journeys.py](../media/score/journeys.py), where [studio.py](../media/score/studio.py) makes all the sound. The player brings the louder files down to −23 LUFS on trips.

### What plays when

| Scene | Pieces and their weights |
| --- | --- |
| Title screen | tango and standing, taking turns |
| Metro or underground, day | metro 1, escalator 1 |
| Metro or underground, night | metro 3, empty 3, escalator 2 |
| Rain or mist | solo 1, empty 1 |
| Night | empty 3, solo 2, and escalator 2 away from the water |
| Autumn day | solo 2, standing 2, window 1 |
| Any other day | tango 2, standing 2, window 2 |
| By the water, added to night or day | harbour 2 after dusk, bay 2 by day |
| Commuter train, added to night or day | escalator 3 |
| Winter or snow, added to night or day | frost 2, kantele 1 |

The first of underground, rain and the rest that fits decides.

No piece follows itself, and the tango and its solo version never follow each other, not even across the title screen. A Metro trip counts as underground from the station door on, daylight stretches included. After 8 seconds in the other place a piece that does not belong there fades, unless it ends within 40 seconds, and the next one starts 12 to 25 seconds later. Weather never cuts a piece.

Music drops by 8 dB from the first word of a stop call or street conversation until half a second after the last, and for the bell and moving doors. No piece starts during a line.

In sound settings, **Music on journeys** defaults to **Now and then**. The first piece starts after 48 to 87 seconds, with 160 to 312 seconds between pieces. **Often** shortens those gaps to 12 to 21 seconds and 27 to 76 seconds. **Off** disables journey music. The score follows audio time, so ride speed leaves the tempo alone. Pausing stops playback. If the browser blocks audio, interact with the title screen. The speaker button remembers mute.

### Balance

Measured in Chromium on 22 December 2026 at the default volumes, K-weighted. The call column holds everything heard during the call.

| Place | Travel sounds | Music | Call | Music during the call |
| --- | ---: | ---: | ---: | ---: |
| Tram cab at speed | −27 to −28 | −37 | −21.5 | −44.5 |
| Tram saloon | −31 to −34 | −37 | −22 | −44.5 |
| Metro saloon between stations | −27 | −33 to −37 | | |
| Metro saloon at a station | −33 to −37 | −31 to −32 | −23 | −38 |

Music is meant to sit under a moving vehicle and come forward at stops. One run each, so treat differences under 2 dB as equal.

```sh
nice -n 15 env PYTHONPATH=.:qa .venv/bin/python -m qa.music_balance "$STAGE" tram saloon metro
```

### Add or replace a piece

Browsers keep a track for a year, so a changed recording needs a new key. Download the recordings, render, listen, add the line to `tracks` and the key to [install.py](../media/score/install.py), then install and check.

```sh
.venv/bin/python media/score/auditions/samples.py
nice -n 15 .venv/bin/python media/score/auditions/render.py tango
nice -n 15 .venv/bin/python media/score/auditions/check.py 1-tango
nice -n 15 .venv/bin/python media/score/install.py tango
nice -n 15 .venv/bin/python media/score/check.py
npm run build && node --test tests/music.test.mjs
```

The songs are `tango`, `night`, `city`, `metro`, `snow`, `escalator`, `standing`, `empty`, `solo` and `shade`. `night` and `shade` were turned down. Use `--score` to check only the notes, `--bars 5 13` for a section and `--remix` to change levels without playing again. [themes.py](../media/score/auditions/themes.py) compares the candidate tunes and lists held semitones between parts. [page.py](../media/score/auditions/page.py) makes a local listening page. Files go to `.local/auditions`. The last tested tools were Python 3.14.7, NumPy 2.5.5, SciPy 1.18.1 and FFmpeg 7.1.1.

## Stop announcements

The compiler matches platform codes in the packed city and metro to © [HSL](https://www.hsl.fi/hsl/avoin-data), GTFS 12 December 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It adapts abbreviations and punctuation for speech and keeps the original Finnish and Swedish labels for captions.

Each MP3 contains the Finnish name, a short pause and the Swedish name. Shared names reuse one recording across tram and metro platforms. The 2.0 city had 395 platform codes and 192 distinct bilingual calls. Aalto Metro uses the unabbreviated Swedish display name; only the two matching GTFS platform IDs may use the feed abbreviation during validation. In the game the platform code comes from the next scheduled stop in the current direction.

### Rebuild and verify

Render with Python 3.12+ (tested on 3.14.7), Supertonic 1.3.1, ONNX Runtime 1.32.0, NumPy 2.5.5 and FFmpeg 7.1.1. Use the independent Supertonic 3 female F1 style in both languages with language selection per phrase. Download the files in [clearassets.json](../media/score/stops/clearassets.json) from [the pinned model revision](https://huggingface.co/Supertone/supertonic-3/tree/3cadd1ee6394adea1bd021217a0e650ede09a323) to `.local/clear/model`; the renderer verifies their digests and never downloads weights. Provide the exact release map and matching HSL source. Keep model weights, intermediate inventories and old masters private.

```sh
PY=.local/clear/env/bin/python
set -- .local/sources/hsl/hsl.zip web/city/paths.rc
"$PY" -B media/score/stops/clear.py "$@" --metro web/city/metro.rc --out .local/clear-take
```

Never overwrite the existing encounter inventory or alter the timing logic for a voice-only refresh. Check the new stop inventory against both route packs, validate all mono MP3s and audition both languages before replacing the packaged stop assets. The game credits disclose that the announcements are synthetic and retain HSL attribution for stop names. Follow the [installation check](#install-the-reviewed-speech-locally) after reviewing the recordings.

## Street voices

Street encounters use local Piper voices. Stop announcements use the separate synthetic Supertonic 3 F1 voice, selected for Finnish and Swedish. The speech package contains MP3s and a lookup index. Models, training data and synthesis tools stay outside the web build.

### Make an audition

For playback, [install the reviewed package](#install-the-reviewed-speech-locally). Rebuilding the full audition is currently blocked. Run `python3 media/score/voices/test_voices.py` to reproduce the first failure. The [renderer](../media/score/voices/render.py) rejects the underscores in the voice name for `filmreel-en`. The [input ledger](../media/score/voices/sources.sha256) also lacks pins for `en_GB-northern_english_male-medium`, `en_GB-alba-medium` and `en_US-amy-medium`.

Once the cast checks pass, install FFmpeg and use a Python with wheels for the [locked versions](../media/score/voices/requirements.txt).

```sh
python3 -m venv .local/voices/env
PY=.local/voices/env/bin/python
"$PY" -m pip install -r media/score/voices/requirements.txt
"$PY" media/score/voices/render.py fetch
"$PY" media/score/voices/render.py verify
"$PY" media/score/voices/render.py render
"$PY" media/score/voices/test_voices.py
```

[The cast sheet](../media/score/voices/lines.tsv) lists each role, language, text, speed and pitch. The renderer writes one line per encounter, with local WAV masters, compressed takes, an audition montage and an inventory. It trims leading and trailing silence with guards around quiet consonants. Check place names, pacing and intelligibility against vehicle noise. Decoder tests verify clip integrity and level, but cannot assess pronunciation. Native-speaker review remains open.

### Rights and credits

The [input ledger](../media/score/voices/sources.sha256) pins the model cards, weights and configs at [revision 58a8b94](https://huggingface.co/rhasspy/piper-voices/tree/58a8b9408e89ae616f72cdef2df05ebce43aa58d). The build uses the medium variants. The cards describe the source corpora. No character purports to be a particular speaker.

- Finnish uses [Harri](https://huggingface.co/rhasspy/piper-voices/blob/58a8b9408e89ae616f72cdef2df05ebce43aa58d/fi/fi_FI/harri/medium/MODEL_CARD). Its training data is listed as CC0.
- Swedish uses [NST](https://huggingface.co/rhasspy/piper-voices/blob/58a8b9408e89ae616f72cdef2df05ebce43aa58d/sv/sv_SE/nst/medium/MODEL_CARD). The [National Library of Norway](https://www.nb.no/sprakbanken/en/resource-catalogue/oai-nb-no-sbr-17/) lists the Swedish speech corpus under CC0.
- The ledger covers Joe, Kristin, LJSpeech and Mike for English. See the [English voice cards](https://huggingface.co/rhasspy/piper-voices/tree/58a8b9408e89ae616f72cdef2df05ebce43aa58d/en/en_US) for the public-domain and CC0 corpora and training details.

[Piper](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md) and ONNX Runtime run locally. Recheck [commercial use guidance](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/COMMERCIAL_USE.md), the cards and source terms before substituting a voice or distributing an engine. The previous Supertonic 3 recordings remain subject to [their original terms](https://huggingface.co/Supertone/supertonic-3/blob/3cadd1ee6394adea1bd021217a0e650ede09a323/LICENSE). Keep the original notice with those older editions. The current stop inventory uses a new independent F1 performance, subject to the same original model terms. It is not a recording or clone of the HSL PA speaker.

### Install the reviewed speech locally

Ordinary builds need no speech inputs. To enable speech, restore the two private inventories and their listed MP3s under `.local/voices` and `.local/stops`. Run `python3 media/score/speech.py` from the repository root. It uses the Python standard library and never downloads or renders speech. It installs 192 [bilingual announcements](#stop-announcements) and the existing encounter inventory. The game and trailers use the same masters. Keep the HSL credit and the adapted name records with the data release.

The installer writes `web/audio/speech/index.json` last. Version 1 has `stops` and `voices` arrays. Look up a stop by platform code in `codes` and check its Finnish and Swedish labels. Use the row ID for the filename under `stops/` or `voices/`. Cue and duration are seconds. The package script checks source files and installed bytes against the [reviewed SHA-256 values](../media/score/speech.json) in the selected commit. A missing speech directory or a revision before the inventory omits speech. Partial installs fail. Move the entire generated directory outside the web root to disable speech.

To replace a take, preserve the current private inputs first. Follow the audition and announcement rebuild procedures. Run both decoder checks and listen to changed lines in context. After review, generate a candidate list without changing the approved hashes.

```sh
PYTHONPATH=media python3 -c 'import json; from score.speech import ROOT, review; print(json.dumps(review(ROOT), indent=2))' > .local/speech-candidate.json
diff -u media/score/speech.json .local/speech-candidate.json
```

Check every changed digest against the reviewed audio, labels, cast sheet and source revisions. Update the tracked digest list and exact generated paths in `.gitignore` together. Keep the inventories, models, masters, comparisons and audio outside Git. Run the installer again and test with `python3 -m unittest discover -s tests -p test_speech.py` and `python3 qa/check_ignores.py`.

## When speech plays

On a tram, the next stop call starts after departure with the doors closed. The tram must travel forward at least 0.25 m/s and clear the previous stop by 16 m or a quarter of the gap, whichever is shorter. The target must still be at least 12 m ahead. The client skips calls on foot and beyond the last passenger stop.

For a street conversation, bring the camera within 12 m of a visible speaker. Stop calls take priority.

### Playback API

The [soundscape](../src/audio/index.ts) creates one [speech player](../src/audio/speech.ts) with `createSpeech(context, bus, onCaption)` on its separate speech bus. Feed requests only while audio is enabled and running. The callback receives the Finnish and Swedish stop names together or the encounter’s English subtitle when the source starts, then `null` on end or interruption.

- Call `sayStop(code)` once per announcement. A platform code selects its bilingual clip. Each request replaces any earlier speech, including pending loads. The announcement connects directly to the bus.
- Call `visit(role, distance, inside, pan, visible)` each eligible frame for the selected neighbourhood role, using metres and stereo pan from −1 to +1. Entry within 12 m starts one attempt. The cue runs from entry, including loading time. Gain falls with distance and fades out between 12 and 18 m. Inside a tram, gain drops to 46% and a 2.5 kHz low-pass filter softens the voice. The cab, window seat and aisle count as inside.
- At 18 m or on a role change the visit ends. A passer-by can briefly hide a performer. Pass `visible=false` to prevent starting a line while hidden and keep the same visit. Call `cancelVisit()` when the encounter disappears or becomes ineligible. It leaves announcements alone.
- Call `silence()` on pause or mute to cancel speech and retain the current visit. Stop feeding requests while silent. Call `reset()` for a new session and `dispose()` before closing the context. Neither operation closes the shared context.

The first request fetches one optional index per instance. A missing index leaves the instance silent. Only the selected MP3 is requested and decoded. No decoded cache survives playback. Requests expire after 900 ms for encounters and 2 s for stops. Cancellation aborts clip fetches and invalidates outstanding decodes and cue timers.

## Checks

| Need | Command |
| --- | --- |
| Start, suspend, resume, levels and cleanup in Chromium | `.venv/bin/python -m qa.audio` |
| Music selection and scheduling | `node --test tests/music.test.mjs` |
| Speech lifecycle | `node --test tests/speech.test.mjs` |
| Installed voices in the game | `.venv/bin/python -B qa/speech_playback.py`, with `--phone` or `--webkit` |
| Metro sound and calls | `.venv/bin/python qa/metro_sound.py` and `PYTHONPATH=.:qa .venv/bin/python -m qa.metro_speech STAGE` |

## Known gaps

- [`qa/soundtrack.py`](../qa/soundtrack.py) waits for eight track buttons, so it cannot check the present eleven-track player.
- The street voice cast cannot be rebuilt until the renderer accepts `filmreel-en` and three voices are pinned.
- A native speaker has not reviewed the recordings.
- Nobody has checked the mix against announcements and vehicle noise on a physical phone.
