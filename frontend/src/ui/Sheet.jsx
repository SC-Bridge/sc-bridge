import * as RadixDialog from '@radix-ui/react-dialog'
import OverlayHeader from './OverlayHeader'
import { overlayScrim } from './overlayScrim'
import { useReturnFocus } from './returnFocus'

// A panel that slides in: up from the bottom edge on phones, in from the
// right edge from md up. Used for phone navigation and phone filters. Same
// behaviour and props as Dialog; the slide only runs when motion is allowed.
export default function Sheet({ title, description, trigger, open, onOpenChange, container, children }) {
  const onCloseAutoFocus = useReturnFocus(open, !!trigger)
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>}
      <RadixDialog.Portal container={container}>
        <RadixDialog.Overlay className={overlayScrim} />
        <RadixDialog.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          onCloseAutoFocus={onCloseAutoFocus}
          className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-xl border-t border-line bg-surface-card p-6 text-ink shadow-xl focus:outline-none md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-96 md:rounded-none md:rounded-l-xl md:border-l md:border-t-0 motion-safe:data-[state=open]:animate-sheet-up motion-safe:data-[state=closed]:animate-sheet-down motion-safe:md:data-[state=open]:animate-sheet-in motion-safe:md:data-[state=closed]:animate-sheet-out"
        >
          <OverlayHeader title={title} description={description} />
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
