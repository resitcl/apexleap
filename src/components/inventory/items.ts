/** Un artículo del inventario, tal como lo entrega `getInventoryItems`. */
export interface InventoryItem {
  id: string
  name: string
  category: string
  condition: string
  description: string | null
  quantity: number
  quantity_min: number
  purchase_price: number | null
  purchase_date: string | null
  serial_number: string | null
  notes: string | null
  /** A quién está asignado. */
  athletes: { id: string; name: string; status?: string } | null
}

export const ITEM_CATEGORIES = [
  { value: 'equipment', label: 'Equipamiento' },
  { value: 'uniform', label: 'Uniformes' },
  { value: 'infrastructure', label: 'Infraestructura' },
  { value: 'other', label: 'Otro' },
]

export const ITEM_CONDITIONS = [
  { value: 'good', label: 'Bueno' },
  { value: 'fair', label: 'Regular' },
  { value: 'poor', label: 'Malo' },
  { value: 'broken', label: 'Roto' },
]

export const categoryLabel = (value: string) => ITEM_CATEGORIES.find((c) => c.value === value)?.label ?? 'Otro'
export const conditionLabel = (value: string) => ITEM_CONDITIONS.find((c) => c.value === value)?.label ?? 'Sin dato'
