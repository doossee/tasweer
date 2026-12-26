import { PlanButton } from "@/components/PlanButton"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function PlansPage() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-16">
      <div className="flex flex-col gap-3">
        <h1 className="text-4xl font-bold">Планы подписки</h1>
        <p className="text-lg text-muted-foreground">
          Паузу и отмену можно включить в кабинете в любой день.
        </p>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Для одного</CardTitle>
            <CardDescription>250 г раз в две недели</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold">790 ₽</p>
          </CardContent>
          <CardFooter>
            <PlanButton label="Выбрать" />
          </CardFooter>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Для двоих</CardTitle>
            <CardDescription>500 г раз в две недели</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-3">
            <p className="text-3xl font-semibold">1 390 ₽</p>
            <Badge>Берут чаще</Badge>
          </CardContent>
          <CardFooter>
            <PlanButton label="Выбрать" />
          </CardFooter>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Для офиса</CardTitle>
            <CardDescription>2 кг каждую неделю</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold">4 900 ₽</p>
          </CardContent>
          <CardFooter>
            <PlanButton label="Обсудить" />
          </CardFooter>
        </Card>
      </div>
    </main>
  )
}
