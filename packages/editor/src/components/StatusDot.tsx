import { cva } from "class-variance-authority"

import type { Session } from "@/lib/api"

const dotVariants = cva("size-2 shrink-0 rounded-full", {
  variants: { status: { draft: "bg-custom", saved: "bg-component", applied: "bg-success", empty: "bg-muted-foreground", sent: "bg-component", merged: "bg-success" } },
})

export function StatusDot({ status }: { status: Session["status"] }) {
  return <i className={dotVariants({ status })} />
}
