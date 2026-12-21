// Decoded RC values stay unknown until a reader checks each field it consumes.
export function record(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

export function list(value: unknown): value is unknown[] {
  return Array.isArray(value)
}

export function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

// Array.every skips holes. Missing samples must fail just like nulls from JSON.
export function numbers(value: unknown): value is number[] {
  if (!list(value)) return false
  for (let i=0;i<value.length;i++) if (!finite(value[i])) return false
  return true
}
