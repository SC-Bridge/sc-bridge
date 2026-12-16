import { forwardRef } from 'react'
import { focusRing } from './focusRing'

// Icon-only button. label is required: it is the button's accessible name and
// its tooltip. Forwards its ref so an overlay can use it as a trigger.
const IconButton = forwardRef(function IconButton({ label, icon: Icon, type = 'button', className = '', ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink transition-colors hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-50 ${focusRing} ${className}`}
      {...rest}
    >
      <Icon aria-hidden="true" className="h-5 w-5" />
    </button>
  )
})

export default IconButton
