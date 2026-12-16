import * as RadixDialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import IconButton from './IconButton'

// Title, optional description and Close button shared by Dialog and Sheet.
// Radix wires the title and description to the dialog's name and description.
export default function OverlayHeader({ title, description }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div className="space-y-1">
        <RadixDialog.Title className="text-xl font-semibold text-ink">{title}</RadixDialog.Title>
        {description && (
          <RadixDialog.Description className="text-sm text-ink-muted">{description}</RadixDialog.Description>
        )}
      </div>
      <RadixDialog.Close asChild>
        <IconButton label="Close" icon={X} className="-mr-2 -mt-2" />
      </RadixDialog.Close>
    </div>
  )
}
