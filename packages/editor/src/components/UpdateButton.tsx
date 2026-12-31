import { useState } from "react"
import { Download } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { DesktopState } from "@/lib/desktop"

const UPDATE = {
  loading: { label: "Скачиваю обновление", hint: "Можно работать дальше. Когда всё будет готово, здесь появится «Обновить»" },
  ready: { label: "Обновить", hint: "Приложение перезапустится, правки сохранятся" },
  move: { label: "Обновить", hint: "Сначала приложение переедет в «Программы»: из «Загрузок» macOS не даёт ему обновляться" },
  manual: { label: "Скачать обновление", hint: "Приложение лежит в папке, которую ему нельзя менять" },
  failed: { label: "Скачать обновление", hint: "Сама новая версия не запустилась, поэтому работает прежняя" },
}

/** Restarts only when pressed, so that no edit is interrupted. In the top line it is small. */
export function UpdateButton({ update, small, onPress }: { update: NonNullable<DesktopState["update"]>; small?: boolean; onPress(): unknown }) {
  const { label, hint } = UPDATE[update.status]
  const [pressed, setPressed] = useState(false)
  return (
    <Button
      variant="component"
      size={small ? "sm" : "default"}
      title={`${hint}. Версия ${update.version}.`}
      disabled={pressed || update.status === "loading"}
      onClick={async () => {
        setPressed(true)
        await onPress()
        // Still here: the person chose to wait, or a page was opened in the browser.
        setTimeout(() => setPressed(false), 3000)
      }}
    >
      <Download />
      {label}
      {!small && <span className="text-xs opacity-70 tabular-nums">{update.status === "loading" ? `${update.percent}%` : update.version}</span>}
    </Button>
  )
}
