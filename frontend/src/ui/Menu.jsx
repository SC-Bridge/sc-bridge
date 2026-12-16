import * as RadixMenu from '@radix-ui/react-dropdown-menu'

// Drop-down menu of actions (the account menu, row actions). trigger must be
// a kit Button or IconButton; the menu takes its name from it. Radix keeps
// focus in the menu, moves with the arrow keys, closes on Escape or a choice
// and returns focus to the trigger.
// items: [{ id, label, onSelect, icon?, disabled? }]
export default function Menu({ trigger, items, align = 'end', container }) {
  return (
    <RadixMenu.Root>
      <RadixMenu.Trigger asChild>{trigger}</RadixMenu.Trigger>
      <RadixMenu.Portal container={container}>
        <RadixMenu.Content
          align={align}
          sideOffset={6}
          className="z-50 min-w-48 rounded-lg border border-line bg-surface-card p-1 text-ink shadow-lg focus:outline-none motion-safe:data-[state=open]:animate-fade-in"
        >
          {items.map(({ id, label, onSelect, icon: Icon, disabled }) => (
            <RadixMenu.Item
              key={id}
              onSelect={onSelect}
              disabled={disabled}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-sm outline-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[highlighted]:bg-surface-raised data-[highlighted]:ring-2 data-[highlighted]:ring-inset data-[highlighted]:ring-accent"
            >
              {Icon && <Icon aria-hidden="true" className="h-4 w-4 text-ink-muted" />}
              {label}
            </RadixMenu.Item>
          ))}
        </RadixMenu.Content>
      </RadixMenu.Portal>
    </RadixMenu.Root>
  )
}
