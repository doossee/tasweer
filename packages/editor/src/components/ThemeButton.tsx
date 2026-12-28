import { Moon, Sun } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Tooltip } from "@/components/ui/tooltip"
import { inDesktop } from "@/lib/desktop"
import { keyOf } from "@/lib/kept"

export function ThemeButton() {
  const [light, setLight] = useState(document.documentElement.classList.contains("light"))
  const toggle = () => {
    document.documentElement.classList.toggle("light", !light)
    localStorage.setItem(keyOf("theme"), light ? "dark" : "light")
    setLight(!light)
  }
  // The app's window has one button for all projects.
  if (inDesktop) return null
  return (
    <Tooltip label={light ? "Тёмная тема" : "Светлая тема"}>
      <Button variant="ghost" size="icon" aria-label={light ? "Тёмная тема" : "Светлая тема"} onClick={toggle}>
        {light ? <Moon /> : <Sun />}
      </Button>
    </Tooltip>
  )
}
