import { useEffect, useState } from 'react'
import { useCharacters, uploadCharacter, deleteCharacter } from '../../hooks/useAPI'
import AvatarCropDialog from '../../components/AvatarCropDialog'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import FileDrop from '../../ui/FileDrop'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import ConfirmDelete from '../Insights/ConfirmDelete'
import CharacterCard from './CharacterCard'

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

// The form for a new character: name, the .chf file and an optional headshot
// (cropped to a square before it is saved).
function AddCharacter({ onSaved, onCancel }) {
  const [name, setName] = useState('')
  const [chf, setChf] = useState(null)
  const [headshot, setHeadshot] = useState(null)
  const [preview, setPreview] = useState(null)
  const [cropSource, setCropSource] = useState(null)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => () => { if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview) }, [preview])

  const chooseChf = (file) => {
    if (!file.name.toLowerCase().endsWith('.chf')) {
      setError('Choose a .chf file. Star Citizen saves characters as .chf files.')
      return
    }
    setError(null)
    setChf(file)
    if (!name) setName(file.name.replace(/\.chf$/i, ''))
  }

  const chooseHeadshot = (file) => {
    if (!IMAGE_TYPES.includes(file.type)) {
      setError('Choose a JPEG, PNG or WebP picture for the headshot.')
      return
    }
    setError(null)
    setCropSource(file)
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      await uploadCharacter(name.trim(), chf, headshot)
      onSaved()
    } catch (err) {
      console.error('Character upload failed', err)
      setError(`The character wasn’t saved: ${err.message}`)
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-line bg-surface-card p-4">
      <h3 className="font-wide text-lg font-semibold text-ink">Add a character</h3>
      <TextField label="Character name" value={name} onChange={setName} />
      <FileDrop label="Character file (.chf)" accept=".chf" fileName={chf?.name} onFile={chooseChf} />
      <FileDrop
        label="Headshot (optional)"
        hint="JPEG, PNG or WebP. You crop it to a square next."
        accept={IMAGE_TYPES.join(',')}
        fileName={headshot ? 'Headshot ready' : null}
        onFile={chooseHeadshot}
      />
      {preview && (
        <div className="flex items-center gap-3">
          <img src={preview} alt="Headshot preview" className="h-16 w-16 rounded-lg object-cover" />
          <Button variant="quiet" onClick={() => { setHeadshot(null); setPreview(null) }}>Remove headshot</Button>
        </div>
      )}
      {error && <p role="alert" className="text-base text-ink">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button onClick={save} disabled={!name.trim() || !chf || saving}>
          {saving ? 'Saving character…' : 'Save character'}
        </Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
      <AvatarCropDialog
        open={!!cropSource}
        file={cropSource}
        onCancel={() => setCropSource(null)}
        onSave={(file, url) => { setHeadshot(file); setPreview(url); setCropSource(null) }}
      />
    </div>
  )
}

// Character backups: the saved .chf files, each with Download and Delete, and
// the form to add one.
export default function CharacterBackup() {
  const { data, loading, error, refetch } = useCharacters()
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [message, setMessage] = useState(null)

  if (loading) return <LoadingState shape="list" label="Loading your characters" />
  if (error) {
    return <ErrorState title="Your characters didn’t load" description="Check your connection, then try again." onRetry={refetch} />
  }

  const characters = data?.characters ?? []

  const remove = async () => {
    const character = deleting
    setDeleting(null)
    try {
      await deleteCharacter(character.id)
      setMessage(`${character.name} deleted.`)
      refetch()
    } catch (err) {
      console.error('Character delete failed', err)
      setMessage(`${character.name} wasn’t deleted. Try again.`)
    }
  }

  return (
    <div className="space-y-4">
      {characters.length > 0 ? (
        <ul aria-label="Saved characters" className="grid gap-3 lg:grid-cols-2">
          {characters.map((c) => (
            <CharacterCard key={c.id} character={c} onDelete={setDeleting} onDownloadError={setMessage} />
          ))}
        </ul>
      ) : (
        !adding && <EmptyState title="No characters saved yet" description="Save a .chf file here and you can download it again on any computer." />
      )}
      {message && <p role="status" className="text-base text-ink">{message}</p>}
      {adding ? (
        <AddCharacter
          onSaved={() => { setAdding(false); setMessage('Character saved.'); refetch() }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <Button variant="secondary" onClick={() => { setMessage(null); setAdding(true) }}>Add a character</Button>
      )}
      <ConfirmDelete
        open={!!deleting}
        onOpenChange={(open) => { if (!open) setDeleting(null) }}
        title={deleting ? `Delete ${deleting.name}?` : ''}
        onConfirm={remove}
      />
    </div>
  )
}
