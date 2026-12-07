import { Plug } from 'lucide-react'
import { APPLIANCE_ICONS } from './icons'

export function ApplianceIcon({ name, size = 22 }: { name: string; size?: number }) {
  const Cmp = APPLIANCE_ICONS[name] ?? Plug
  return <Cmp size={size} strokeWidth={1.75} aria-hidden="true" />
}
