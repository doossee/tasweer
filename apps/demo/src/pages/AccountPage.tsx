import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const deliveries = [
  { date: "29 декабря", coffee: "Эфиопия Гуджи, 250 г" },
  { date: "12 января", coffee: "Колумбия Уила, 250 г" },
]

export function AccountPage() {
  const [paused, setPaused] = useState(false)

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-10 px-6 py-16">
      <h1 className="text-4xl font-bold">Кабинет</h1>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">Ближайшие доставки</h2>
        <ul className="divide-y rounded-lg border">
          {deliveries.map((item) => (
            <li key={item.date} className="flex items-center justify-between p-4">
              <div>
                <p className="font-medium">{item.date}</p>
                <p className="text-sm text-muted-foreground">{item.coffee}</p>
              </div>
              <Button variant="outline" size="sm">
                Перенести
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">Адрес</h2>
        <div className="flex flex-col gap-2">
          <Label htmlFor="address">Куда везти</Label>
          <Input id="address" placeholder="Город, улица, дом" />
        </div>
        <div className="flex gap-2">
          <Button>Сохранить</Button>
          <div
            role="button"
            tabIndex={0}
            onClick={() => setPaused(!paused)}
            className="cursor-pointer rounded-md bg-red-600 px-4 py-2 text-sm text-white"
          >
            {paused ? "Возобновить" : "Поставить на паузу"}
          </div>
        </div>
      </section>
    </main>
  )
}
