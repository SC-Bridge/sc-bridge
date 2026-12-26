import { Trash2, User } from 'lucide-react'
import Button from '../../ui/Button'
import IconButton from '../../ui/IconButton'
import { chfFileName, fileSize, syncDate } from './syncFacts'

// One saved character: headshot, name, when it was saved, its size, and
// Download and Delete. onDownloadError gets a message when the file could not
// be fetched.
export default function CharacterCard({ character, onDelete, onDownloadError }) {
  const saved = syncDate(character.created_at)
  const size = fileSize(character.file_size)

  const download = async () => {
    try {
      const res = await fetch(`/api/characters/${character.id}/chf`, { credentials: 'same-origin' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = chfFileName(character.name)
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('Character download failed', err)
      onDownloadError?.(`${character.name} didn’t download. Try again.`)
    }
  }

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-line bg-surface-card p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-raised">
          {character.headshot_key ? (
            <img src={`/api/characters/${character.id}/headshot`} alt="" className="h-full w-full object-cover" />
          ) : (
            <User aria-hidden="true" className="h-8 w-8 text-ink-muted" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-semibold text-ink">{character.name}</h3>
          <p className="text-sm text-ink-muted">
            {[saved && `Saved ${saved}`, size].filter(Boolean).join(', ')}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="secondary" onClick={download}>Download</Button>
        <IconButton label={`Delete ${character.name}`} icon={Trash2} onClick={() => onDelete(character)} />
      </div>
    </li>
  )
}
