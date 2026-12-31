import { cn } from "@/lib/utils"

export function Swatch({ color, className }: { color: string; className?: string }) {
  return <i className={cn("size-4 shrink-0 rounded-sm border", className)} style={{ background: color }} />
}
