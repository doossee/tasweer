// Markup of a fresh instance of a component, with the parts it cannot do without.
import { parseSource } from './parse.js'
import { plainName } from './selectors.js'

/**
 * Families that only work together. Lines starting with "?" are left out when the project lacks a
 * part; if any other part is missing the family is not offered. "@Button" is the trigger's button.
 */
const FAMILIES = {
  Tabs: `<Tabs defaultValue="first">
  <TabsList>
    <TabsTrigger value="first">Первая</TabsTrigger>
    <TabsTrigger value="second">Вторая</TabsTrigger>
  </TabsList>
  <TabsContent value="first">Текст первой вкладки</TabsContent>
  <TabsContent value="second">Текст второй вкладки</TabsContent>
</Tabs>`,
  Accordion: `<Accordion type="single" collapsible>
  <AccordionItem value="first">
    <AccordionTrigger>Первый вопрос</AccordionTrigger>
    <AccordionContent>Ответ на него</AccordionContent>
  </AccordionItem>
  <AccordionItem value="second">
    <AccordionTrigger>Второй вопрос</AccordionTrigger>
    <AccordionContent>Ответ на него</AccordionContent>
  </AccordionItem>
</Accordion>`,
  Collapsible: `<Collapsible>
  @CollapsibleTrigger
  <CollapsibleContent>Текст</CollapsibleContent>
</Collapsible>`,
  DropdownMenu: `<DropdownMenu>
  @DropdownMenuTrigger
  <DropdownMenuContent>
    <DropdownMenuItem>Первый пункт</DropdownMenuItem>
    <DropdownMenuItem>Второй пункт</DropdownMenuItem>
?    <DropdownMenuSeparator />
    <DropdownMenuItem>Третий пункт</DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>`,
  Dialog: `<Dialog>
  @DialogTrigger
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Заголовок</DialogTitle>
?      <DialogDescription>Описание</DialogDescription>
    </DialogHeader>
    <p>Текст</p>
  </DialogContent>
</Dialog>`,
  AlertDialog: `<AlertDialog>
  @AlertDialogTrigger
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Вы уверены?</AlertDialogTitle>
?      <AlertDialogDescription>Описание</AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Отмена</AlertDialogCancel>
      <AlertDialogAction>Продолжить</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>`,
  Sheet: `<Sheet>
  @SheetTrigger
  <SheetContent>
    <SheetHeader>
      <SheetTitle>Заголовок</SheetTitle>
?      <SheetDescription>Описание</SheetDescription>
    </SheetHeader>
  </SheetContent>
</Sheet>`,
  Drawer: `<Drawer>
  @DrawerTrigger
  <DrawerContent>
    <DrawerHeader>
      <DrawerTitle>Заголовок</DrawerTitle>
?      <DrawerDescription>Описание</DrawerDescription>
    </DrawerHeader>
  </DrawerContent>
</Drawer>`,
  Popover: `<Popover>
  @PopoverTrigger
  <PopoverContent>Текст</PopoverContent>
</Popover>`,
  HoverCard: `<HoverCard>
  @HoverCardTrigger
  <HoverCardContent>Текст</HoverCardContent>
</HoverCard>`,
  Tooltip: `<TooltipProvider>
  <Tooltip>
    @TooltipTrigger
    <TooltipContent>Подсказка</TooltipContent>
  </Tooltip>
</TooltipProvider>`,
  Select: `<Select>
  <SelectTrigger>
    <SelectValue placeholder="Выберите" />
  </SelectTrigger>
  <SelectContent>
    <SelectItem value="first">Первый</SelectItem>
    <SelectItem value="second">Второй</SelectItem>
  </SelectContent>
</Select>`,
  RadioGroup: `<RadioGroup defaultValue="first">
  <label className="flex items-center gap-2">
    <RadioGroupItem value="first" />
    Первый
  </label>
  <label className="flex items-center gap-2">
    <RadioGroupItem value="second" />
    Второй
  </label>
</RadioGroup>`,
  ToggleGroup: `<ToggleGroup type="single" defaultValue="first">
  <ToggleGroupItem value="first">Первый</ToggleGroupItem>
  <ToggleGroupItem value="second">Второй</ToggleGroupItem>
</ToggleGroup>`,
  Breadcrumb: `<Breadcrumb>
  <BreadcrumbList>
    <BreadcrumbItem>
      <BreadcrumbLink href="/">Главная</BreadcrumbLink>
    </BreadcrumbItem>
    <BreadcrumbSeparator />
    <BreadcrumbItem>
      <BreadcrumbPage>Раздел</BreadcrumbPage>
    </BreadcrumbItem>
  </BreadcrumbList>
</Breadcrumb>`,
  Table: `<Table>
  <TableHeader>
    <TableRow>
      <TableHead>Название</TableHead>
      <TableHead>Значение</TableHead>
    </TableRow>
  </TableHeader>
  <TableBody>
    <TableRow>
      <TableCell>Первая строка</TableCell>
      <TableCell>1</TableCell>
    </TableRow>
    <TableRow>
      <TableCell>Вторая строка</TableCell>
      <TableCell>2</TableCell>
    </TableRow>
  </TableBody>
</Table>`,
  Avatar: `<Avatar>
  <AvatarFallback>АБ</AvatarFallback>
</Avatar>`,
}

/** The same families in shadcn-svelte: other names for some settings, and a choice shows its words by itself. */
const inSvelte = (code) => code
  .replace(/ defaultValue=/g, ' value=')
  .replace(/ collapsible\b/, '')
  .replace(/^<Select>/, '<Select type="single">')
  .replace(/<SelectTrigger>\s*<SelectValue placeholder="([^"]*)" \/>\s*<\/SelectTrigger>/, '<SelectTrigger>$1</SelectTrigger>')

/** In Angular only these are put together the same way everywhere. */
const EVERYWHERE = /^(Breadcrumb|Table|Avatar)$/

const isVoid = new Set(['input', 'textarea', 'img', 'hr'])
const tagsOf = (code) => [...new Set([...code.matchAll(/<([A-Z]\w*)/g)].map((m) => m[1]))]

/**
 * @param {string} name an exported name of the module
 * @param {{ name: string, looks?: string } | null} button the system's button, for triggers. `looks` is the function that gives its classes, where a trigger only takes those
 * @param {import('./dialect.js').Lang} lang
 * @returns {{ code: string, parts: string[], button: boolean } | null} null when it makes no sense by itself
 */
export function template(name, mod, button = null, lang = 'jsx') {
  if (lang === 'angular') return inAngular(name, mod)
  const names = [...new Set(mod.exports.values())].filter((n) => /^[A-Z][a-z]/.test(n))
  const has = (n) => names.includes(n)
  if (Object.hasOwn(FAMILIES, name) && !mod.components.get(name)?.needs.length) {
    // Base UI takes the element to render as a prop, Radix takes it as the only child.
    const baseUi = /@base-ui/.test(mod.code)
    const code = (lang === 'svelte' ? inSvelte(FAMILIES[name]) : FAMILIES[name]).split('\n')
      .filter((line) => line[0] !== '?' || tagsOf(line).every(has))
      .map((line) => line.replace(/^\?/, '').replace(/@(\w+)/, (_, trigger) =>
        !button ? `<${trigger}>Открыть</${trigger}>`
        : button.looks ? `<${trigger} className={${button.looks}()}>Открыть</${trigger}>`
        : baseUi ? `<${trigger} render={<${button.name} />}>Открыть</${trigger}>`
        : `<${trigger} asChild><${button.name}>Открыть</${button.name}></${trigger}>`))
      .join('\n')
      .replace(baseUi ? / type="single"(?: collapsible)?/ : /$^/, '')
    const tags = tagsOf(code)
    const parts = tags.filter(has)
    if (tags.every((t) => has(t) || t === button?.name)) {
      parseSource(`(${code})`)
      return { code, parts, button: Boolean(button) && (button.looks ? code.includes(`${button.looks}()`) : tags.includes(button.name)) && !has(button.name) }
    }
  }
  const component = mod.components.get(name)
  // Of several exports only the one the others are named after stands by itself.
  if (!component || /(Provider|Toaster|Portal|Boundary)$/.test(name) || !names.every((n) => n.startsWith(name))) return null
  const own = names.filter((n) => n !== name).map((n) => n.slice(name.length))
  if (own.some((n) => /(Trigger|Item|Provider|Portal|Root)$/.test(n))) return null
  if (component.needs.length) return null
  const root = mod.elements.get(component.root)
  // A whole widget from a package, such as a calendar, has no place for a text.
  const widget = !component.children && mod.imports.some((i) => i.local === root?.tag && !/^[.@~#]\//.test(i.source))
  const linked = root && mod.imports.find((i) => i.local === root.tag && /^(Nav)?Link$/.test(i.imported))
  const target = linked ? (/^(next|expo-router)/.test(linked.source) ? ' href="/"' : ' to="/"') : ''
  const { required = [], defaults } = component.looks ?? component.options ?? {}
  const attrs = target + required.map((g) => ` ${g}="${defaults[g]}"`).join('')
  const closed = widget || (mod.sfc && !component.takesChildren) || isVoid.has(root?.tag) || (root?.units > 0 && !component.children) || /(Separator|Skeleton|Slider|Progress|Switch|Spinner|Checkbox)$/.test(name) || (component.plain && !component.children)
  if (closed) return { code: `<${name}${attrs} />`, parts: [name], button: false }
  const parts = [name]
  const part = (suffix, inner) => {
    parts.push(name + suffix)
    return `<${name}${suffix}>${inner}</${name}${suffix}>`
  }
  const lines = []
  if (own.includes('Header') && own.includes('Title')) lines.push(part('Header', `\n    ${part('Title', 'Заголовок')}\n  `))
  else if (own.includes('Title')) lines.push(part('Title', 'Заголовок'))
  for (const suffix of ['Description', 'Content']) if (own.includes(suffix) && !(suffix === 'Description' && own.includes('Header'))) lines.push(part(suffix, 'Текст'))
  const body = lines.length ? `\n  ${lines.join('\n  ')}\n` : name === 'Button' ? 'Кнопка' : 'Текст'
  return { code: `<${name}${attrs}>${body}</${name}>`, parts, button: false }
}

/** The same for a class of Angular, which may say in its name what it is and whose: `HlmCardTitle`, `CardTitleComponent`. */
function inAngular(name, mod) {
  const given = new Map([...new Set(mod.exports.values())].filter((n) => mod.components.has(n)).map((n) => [plainName(n), n]))
  const plain = plainName(name)
  if (mod.isPart || given.get(plain) !== name || (Object.hasOwn(FAMILIES, plain) && !EVERYWHERE.test(plain))) return null
  const made = template(plain, { ...mod, exports: new Map([...given.keys()].map((n) => [n, n])), components: new Map([...given].map(([n, own]) => [n, mod.components.get(own)])) })
  return made && { ...made, code: made.code.replace(/(<\/?)([A-Z]\w*)/g, (_, sign, n) => sign + (given.get(n) ?? n)), parts: made.parts.map((n) => given.get(n) ?? n) }
}
