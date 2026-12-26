import { CoffeeBag } from "@/components/CoffeeBag"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

type CoffeeCardProps = {
  title: string
  notes: string
  price: string
  color: string
}

export function CoffeeCard({ title, notes, price, color }: CoffeeCardProps) {
  return (
    <Card>
      <CardContent className="flex justify-center">
        <CoffeeBag color={color} label={title} />
      </CardContent>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{notes}</CardDescription>
      </CardHeader>
      <CardFooter className="justify-between">
        <span className="font-semibold">{price}</span>
        <Button size="sm">В корзину</Button>
      </CardFooter>
    </Card>
  )
}
