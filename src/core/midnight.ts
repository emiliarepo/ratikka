/** What the town sees of the night when every yard sends up rockets. It is handed on only while there are some. */
export interface Midnight {
  /** How busy the sky is: next to 0 for the first impatient ones and the last lonely one, 1 at midnight. */
  readonly busy:number
  /** The burst that is worth a look: large, near and fresh. It stays the same one for at least a second and a half. Left out while there is none. */
  readonly burst?:Readonly<{x:number;y:number;z:number}>
}
