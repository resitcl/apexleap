type Metadata = Record<string, unknown> | null | undefined

const text = (value: unknown) => (typeof value === 'string' && value.trim()) || null

/** `display_name` es el que la persona escribió aquí; los otros los trae Google y los repone cada vez que entra. */
export const nameOf = (meta: Metadata) => text(meta?.display_name) ?? text(meta?.full_name) ?? text(meta?.name)

export const photoOf = (meta: Metadata) => text(meta?.avatar_url) ?? text(meta?.picture)
