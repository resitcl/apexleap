import {
  Building2, Calendar, ChartColumn, CirclePlay, House, Megaphone, Package, Settings, Trophy, User, Users, Wallet,
  type LucideIcon, type LucideProps,
} from 'lucide-react'
import type { NavIcon as NavIconName } from '@/lib/navigation'

const ICONS: Record<NavIconName, LucideIcon> = {
  home: House,
  people: Users,
  calendar: Calendar,
  trophy: Trophy,
  wallet: Wallet,
  chart: ChartColumn,
  megaphone: Megaphone,
  play: CirclePlay,
  package: Package,
  settings: Settings,
  user: User,
  building: Building2,
}

export function NavIcon({ name, ...props }: { name: NavIconName } & LucideProps) {
  const Icon = ICONS[name]
  return <Icon aria-hidden strokeWidth={1.75} {...props} />
}
