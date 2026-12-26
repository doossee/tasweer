type CoffeeBagProps = {
  color: string
  label: string
}

export function CoffeeBag({ color, label }: CoffeeBagProps) {
  return (
    <svg viewBox="0 0 120 160" className="h-40 w-auto" role="img" aria-label={label}>
      <path d="M18 22h84l6 124a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8z" fill={color} />
      <path d="M18 22 24 6h72l6 16z" fill={color} opacity="0.7" />
      <rect x="30" y="62" width="60" height="52" rx="4" fill="#fff" />
      <ellipse cx="60" cy="88" rx="11" ry="15" fill={color} transform="rotate(28 60 88)" />
      <path d="M54 76c8 8 4 16 12 24" stroke="#fff" strokeWidth="2.5" fill="none" />
    </svg>
  )
}
