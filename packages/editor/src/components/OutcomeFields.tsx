import { Field } from "@/components/Field"
import type { Actions } from "@/components/Inspector"
import { PanelNote } from "@/components/ui/panel"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select"
import { inCode, propName, valueName } from "@/lib/names"
import { outcomeEdit, reachOf, type Chosen } from "@/lib/outcomes"

/** Settings that the code chooses for a block by what the data says. Another value goes where the code has the one for such a case. */
export function OutcomeFields({ outcomes, onStage }: { outcomes: Chosen[]; onStage: Actions["stage"] }) {
  return outcomes.map((one) => {
    const label = propName(one.name)
    return (
      <div key={`${one.id} ${one.name}`} data-outcome={one.name} className="flex flex-col gap-1.5">
        <Field label={label} title={inCode(label, one.name)}>
          <Select disabled={!one.from.length} value={one.now} onValueChange={(v) => void onStage(outcomeEdit(one, v))}>
            <SelectTrigger aria-label={label}>{valueName(one.now)}</SelectTrigger>
            <SelectContent>
              {one.values.map((v) => (
                <SelectItem key={v} value={v} title={inCode(valueName(v), v)}>
                  {valueName(v)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <PanelNote>{one.from.length ? reachOf(one) : `${label} здесь решают данные.`}</PanelNote>
      </div>
    )
  })
}
