import { forwardRef } from 'react'
import { focusRing } from './focusRing'

const VARIANTS = {
  primary: 'bg-ink text-surface-page hover:opacity-90',
  secondary: 'border border-line bg-surface-card text-ink hover:bg-surface-raised',
  quiet: 'text-ink hover:bg-surface-raised',
}

// Text button. variant: primary (one per view), secondary, quiet. Forwards its
// ref so an overlay can use it as a trigger and return focus to it.
const Button = forwardRef(function Button({ variant = 'primary', type = 'button', className = '', children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${focusRing} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
})

export default Button
