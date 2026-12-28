import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { App, Rescue } from "./App"
import "./index.css"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Rescue>
      <App />
    </Rescue>
  </StrictMode>
)
