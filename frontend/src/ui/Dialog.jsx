import * as RadixDialog from '@radix-ui/react-dialog'
import OverlayHeader from './OverlayHeader'
import { overlayScrim } from './overlayScrim'

// Centred modal. Radix traps focus while it is open, closes on Escape and
// returns focus to the trigger. Pass trigger for a self-contained dialog, or
// open + onOpenChange to control it. container renders it inside an element
// (the kit preview uses it to keep each panel's theme).
export default function Dialog({ title, description, trigger, open, onOpenChange, container, children }) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>}
      <RadixDialog.Portal container={container}>
        <RadixDialog.Overlay className={overlayScrim} />
        <RadixDialog.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          className="fixed left-1/2 top-1/2 z-50 max-h-[85vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-line bg-surface-card p-6 text-ink shadow-xl focus:outline-none motion-safe:data-[state=open]:animate-fade-in"
        >
          <OverlayHeader title={title} description={description} />
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
