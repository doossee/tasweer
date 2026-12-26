import { Link } from "react-router"

import { Button } from "@/components/ui/button"

export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
        <Link to="/" className="text-xl font-bold">
          Зерно
        </Link>
        <nav className="flex items-center gap-1">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/plans">Подписка</Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/account">Кабинет</Link>
          </Button>
        </nav>
      </div>
    </header>
  )
}
