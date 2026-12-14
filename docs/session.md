# Journey state and saved games

Build src/core/session.ts before running the browser client or Node tests. The browser continues to import core/session.js. Timetable and DutyTable both support Session. Driving and service simulations may omit ground. Walking and alighting need the city's spawn, move and surface queries.

## Continuing a journey

Treat decoded local storage as unknown. Validate it once where Player loads a save, before describing a journey or preparing tiles.

```ts
import {isSessionSave, type SessionSave} from './core/session.js'

const raw:unknown=getItem('session')
const saved:SessionSave|null=isSessionSave(raw,stage.routes)?raw:null
```

Session.save() returns null in the menu. A version 1 save narrows by mode. A walk has a point and may have a parked cab. A ride has a rider, service ID and offset. A drive has a manual cab, including its direction, approach and optional flip after turning. Preserve the service queue when restoring an existing save. For a live map jump at the same clock, start can recover that queue from the running session.

The guard checks route membership, mode and camera, finite measurements, seat, queue entries and mode-specific fields. Cab initialization copies properties, so extra cab keys are rejected. The guard accepts legacy date/trip IDs in a complete version 1 save. Session.start resolves them against the active timetable and retains the existing fallback for missing services. Validation does not establish that the current city has a walkable surface at a saved point. Keep the existing spawn check.

Use StartOptions for trusted menu selections, map jumps and test starts. The stage handles the title menu separately. SessionTraffic distinguishes a parked cab from a scheduled service by parked. Check train instanceof Cab before using controls such as toggleDoors or reverse. The title scene supplies a smaller train state without a stop or operating controls.
