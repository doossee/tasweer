type PlanButtonProps = {
  label: string
}

// Самописная кнопка: почти Button, но цвет и отступы заданы вручную.
export function PlanButton({ label }: PlanButtonProps) {
  return (
    <button
      type="button"
      className="w-full rounded-lg bg-[#2f4a9e] px-4 py-2 text-sm font-medium text-white hover:bg-[#263c82]"
    >
      {label}
    </button>
  )
}
