import { Download } from 'lucide-react'
import Button from '../../ui/Button'

// The top of the page: what the downloaded global.ini will hold, in words,
// with Download and (when something changed) Save beside it.
export default function YourFile({ lines, canDownload, downloading, onDownload, dirty, saving, onSave, message }) {
  return (
    <section aria-labelledby="loc-file" className="rounded-xl border border-line bg-surface-card p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-64 space-y-2">
          <h2 id="loc-file" className="font-wide text-lg font-semibold text-ink">Your file</h2>
          {lines.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-base text-ink">
              {lines.map((l) => <li key={l}>{l}</li>)}
            </ul>
          ) : (
            <p className="text-base text-ink-muted">Nothing is switched on yet. Switch on a ship order, item labels or an enhancement below to build your file.</p>
          )}
          {dirty && <p className="text-base text-ink-muted">You have changes that aren’t saved. Download saves them first.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {dirty && (
            <Button variant="secondary" onClick={onSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
          )}
          <Button onClick={onDownload} disabled={downloading || !canDownload}>
            <Download aria-hidden="true" className="h-4 w-4" />
            {downloading ? 'Downloading…' : 'Download global.ini'}
          </Button>
        </div>
      </div>
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className="mt-3 text-base text-ink">{message.text}</p>
      )}
    </section>
  )
}
