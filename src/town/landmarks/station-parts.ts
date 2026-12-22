/** Places a station draws for real. The landmark above leaves its own closed copy out. */
export type StationPart='university-a'|'university-f'|'central-hall'|'kamppi-d'|'kalasatama-street'|
  'kalasatama-north-lift'|'kalasatama-south-lift'|'redi-hall'|'kulosaari-a'|'itakeskus-ballast'|'tapiola-h'
export type StationParts=ReadonlySet<StationPart>
/** Landmarks with a station door in a wall of their own. */
export type Landmark='otaniemi'|'vare'
