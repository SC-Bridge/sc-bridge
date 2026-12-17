import * as RadixDialog from '@radix-ui/react-dialog'
import OverlayHeader from './OverlayHeader'
import { overlayScrim } from './overlayScrim'
import { useReturnFocus } from './returnFocus'

const SURFACE = 'z-50 overflow-y-auto border-line bg-surface-card p-6 text-ink shadow-xl focus:outline-none'

const CENTRED = 'fixed left-1/2 top-1/2 max-h-[85vh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl border motion-safe:data-[state=open]:animate-fade-in'

// Below md the dialog rises from the bottom edge like a Sheet; from md up it
// is the centred dialog.
const SHEET_ON_PHONE = 'fixed inset-x-0 bottom-0 max-h-[92vh] rounded-t-xl border-t motion-safe:data-[state=open]:animate-sheet-up '
  + 'md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:max-h-[85vh] md:w-[calc(100%-4rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl md:border motion-safe:md:data-[state=open]:animate-fade-in'

// Centred modal. Radix traps focus while it is open, closes on Escape and
// returns focus to the trigger. Pass trigger for a self-contained dialog, or
// open + onOpenChange to control it. container renders it inside an element
// (the kit preview uses it to keep each panel's theme). wide gives room for a
// table; sheetOnPhone opens it from the bottom edge at phone width.
export default function Dialog({ title, description, trigger, open, onOpenChange, container, wide = false, sheetOnPhone = false, children }) {
  const width = sheetOnPhone ? (wide ? 'md:max-w-6xl' : 'md:max-w-lg') : (wide ? 'max-w-6xl' : 'max-w-lg')
  const placement = sheetOnPhone ? SHEET_ON_PHONE : CENTRED
  const onCloseAutoFocus = useReturnFocus(open, !!trigger)
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>}
      <RadixDialog.Portal container={container}>
        <RadixDialog.Overlay className={overlayScrim} />
        <RadixDialog.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          onCloseAutoFocus={onCloseAutoFocus}
          className={`${placement} ${width} ${SURFACE}`}
        >
          <OverlayHeader title={title} description={description} />
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
