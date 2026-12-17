import { useRef } from 'react'

// Radix returns focus to a dialog's Trigger when it closes. A dialog opened
// from elsewhere (open + onOpenChange, no trigger) has none, so focus would
// fall to the page. This remembers what had focus when the dialog opened and
// gives it back on close. Pass the result as the Content's onCloseAutoFocus.
export function useReturnFocus(open, hasTrigger) {
  const opener = useRef(null)
  const wasOpen = useRef(false)
  if (open && !wasOpen.current && typeof document !== 'undefined') opener.current = document.activeElement
  wasOpen.current = !!open

  return (event) => {
    if (hasTrigger) return
    const el = opener.current
    if (el && el.isConnected && el !== document.body) {
      event.preventDefault()
      el.focus()
    }
  }
}
