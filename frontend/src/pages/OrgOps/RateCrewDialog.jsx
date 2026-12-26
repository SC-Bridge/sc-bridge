import { useState } from 'react'
import { rateOpCrew } from '../../hooks/useAPI'
import Dialog from '../../ui/Dialog'
import Button from '../../ui/Button'
import Segmented from '../../ui/Segmented'
import TextArea from '../../ui/TextArea'
import { RATING_CATEGORIES, SCORE_OPTIONS } from './opFacts'

// Rate a crewmate after a finished op: a 1 to 5 choice for each of four
// things (Gavin's call: the kit's Segmented, not hover stars) and an optional
// comment. Replaces components/RatingModal.
export default function RateCrewDialog({ slug, opId, person, onClose, onRated }) {
  const [scores, setScores] = useState({})
  const [comment, setComment] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const allScored = RATING_CATEGORIES.every((c) => scores[c.key])

  async function send() {
    setSaving(true)
    setError('')
    try {
      const ratings = RATING_CATEGORIES.map((c) => ({ category: c.key, score: Number(scores[c.key]) }))
      await rateOpCrew(slug, opId, person.userId, ratings, comment.trim())
      onRated(`Your rating of ${person.name} is saved.`)
    } catch (err) {
      console.error('Org ops: the rating was not saved', err)
      setError(err.message ? `Not saved: ${err.message}` : 'Not saved. Try again.')
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(next) => { if (!next) onClose() }}
      sheetOnPhone
      title={`Rate ${person.name}`}
      description="1 is poor, 5 is excellent. Players see the overall scores, not who gave which."
    >
      <div className="mt-4 space-y-5">
        {RATING_CATEGORIES.map((c) => (
          <div key={c.key} className="space-y-2">
            <div>
              <p className="text-base text-ink">{c.label}</p>
              <p className="text-sm text-ink-muted">{c.description}</p>
            </div>
            <Segmented
              label={`${c.label}, 1 to 5`}
              options={SCORE_OPTIONS}
              value={scores[c.key] || ''}
              onChange={(v) => setScores((s) => ({ ...s, [c.key]: v }))}
            />
          </div>
        ))}
        <TextArea label="Comment (optional)" value={comment} onChange={setComment} maxLength={2000} rows={3} />
        {error && <p role="alert" className="rounded-lg border border-line px-3 py-2 text-base text-ink">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={send} disabled={!allScored || saving}>{saving ? 'Saving…' : 'Save the rating'}</Button>
        </div>
      </div>
    </Dialog>
  )
}
