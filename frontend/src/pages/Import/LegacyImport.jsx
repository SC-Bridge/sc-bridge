import { useState } from 'react'
import { useStatus, importHangarXplor } from '../../hooks/useAPI'
import Disclosure from '../../ui/Disclosure'
import FileDrop from '../../ui/FileDrop'
import KeyNumbers from '../../ui/KeyNumbers'
import Button from '../../ui/Button'
import { hangarXplorPreview } from './syncFacts'

// A file's text, through FileReader (every browser has it).
function readText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('The file could not be read.'))
    reader.readAsText(file)
  })
}

// Import a HangarXplor JSON export: the older way in, before SC Bridge Sync.
// The file is read in the browser first so the player sees what it holds
// before it replaces their fleet.
export default function LegacyImport() {
  const { data: appStatus, refetch: refetchStatus } = useStatus()
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [status, setStatus] = useState(null)
  const [message, setMessage] = useState(null)

  const vehicleCount = appStatus?.vehicles || 0

  const choose = async (picked) => {
    setStatus(null)
    setMessage(null)
    setPreview(null)
    setFile(picked)
    if (!picked.name.toLowerCase().endsWith('.json')) {
      setStatus('error')
      setMessage('Choose the .json file HangarXplor exported.')
      return
    }
    try {
      const data = JSON.parse(await readText(picked))
      setPreview({ ...hangarXplorPreview(data), data })
    } catch (err) {
      setStatus('error')
      setMessage(err instanceof SyntaxError ? 'This file isn’t valid JSON. Export it from HangarXplor again.' : err.message)
    }
  }

  const runImport = async () => {
    setStatus('importing')
    setMessage(null)
    try {
      const res = await importHangarXplor(preview.data)
      setStatus('done')
      setMessage(res?.imported != null ? `Imported ${res.imported} of ${res.total} entries.` : 'Import finished.')
      setPreview(null)
      setTimeout(refetchStatus, 2000)
    } catch (err) {
      console.error('HangarXplor import failed', err)
      setStatus('error')
      setMessage(`The import didn’t finish: ${err.message}`)
    }
  }

  return (
    <Disclosure summary="Import from HangarXplor" detail="The older way, before SC Bridge Sync">
      <div className="space-y-4 pt-2">
        <p className="max-w-prose text-base text-ink-muted">
          Upload a JSON export from the HangarXplor browser extension.
          {vehicleCount > 0 && ` Importing replaces the ${vehicleCount} ships SC Bridge holds now.`}
        </p>
        <FileDrop label="HangarXplor export (.json)" accept=".json" fileName={file?.name} onFile={choose} />
        {preview && (
          <div className="space-y-4">
            <KeyNumbers
              items={[
                { label: 'Ships', value: preview.total },
                { label: 'Lifetime insurance', value: preview.lti },
                { label: 'Limited insurance', value: preview.nonLti },
                { label: 'Warbond', value: preview.warbond },
              ]}
            />
            <Button onClick={runImport} disabled={status === 'importing'}>
              {status === 'importing' ? 'Importing…' : `Import ${preview.total} ships`}
            </Button>
          </div>
        )}
        {message && (
          <p role={status === 'error' ? 'alert' : 'status'} className="text-base text-ink">{message}</p>
        )}
      </div>
    </Disclosure>
  )
}
