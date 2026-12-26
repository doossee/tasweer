import { Link } from "react-router"

import { CoffeeCard } from "@/components/CoffeeCard"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

export function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-6">
      <section className="flex flex-col items-start gap-6 py-20">
        <Badge variant="secondary">Обжариваем по вторникам</Badge>
        <h1 className="max-w-3xl text-4xl font-bold md:text-6xl">
          Свежий кофе приезжает сам
        </h1>
        <p className="max-w-xl text-lg text-muted-foreground">
          Выберите вкус и частоту, а мы пришлём зерно через два дня после
          обжарки.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg">Собрать подписку</Button>
          <Link
            to="/plans"
            className="inline-flex items-center rounded-[10px] border border-gray-300 px-6 py-2 text-sm font-medium text-gray-900 hover:bg-gray-100"
          >
            Сравнить планы
          </Link>
        </div>
      </section>

      <section className="py-12">
        <div className="mb-8 flex items-center gap-3">
          <h2 className="text-2xl font-semibold">Сейчас в обжарке</h2>
          <span className="rounded-full bg-[#fde68a] px-2 py-0.5 text-xs font-medium text-[#713f12]">
            Новый урожай
          </span>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          <CoffeeCard
            title="Эфиопия Гуджи"
            notes="Жасмин, персик, чёрный чай"
            price="890 ₽"
            color="#c2553f"
          />
          <CoffeeCard
            title="Колумбия Уила"
            notes="Карамель, красное яблоко"
            price="760 ₽"
            color="#2f4a9e"
          />
          <CoffeeCard
            title="Бразилия Серрадо"
            notes="Фундук, какао, низкая кислотность"
            price="640 ₽"
            color="#2d7a5f"
          />
        </div>
      </section>

      <section className="my-12 flex flex-col gap-4 rounded-xl bg-muted p-8">
        <h2 className="text-2xl font-semibold">Напишем, когда приедет новый лот</h2>
        <form className="flex max-w-md gap-2">
          <input
            type="email"
            placeholder="Ваша почта"
            className="h-10 w-full rounded border border-gray-300 bg-white px-3 text-sm"
          />
          <button
            type="submit"
            className="rounded bg-[#1e293b] px-4 text-sm font-semibold text-white hover:bg-black"
          >
            Подписаться
          </button>
        </form>
      </section>
    </main>
  )
}
