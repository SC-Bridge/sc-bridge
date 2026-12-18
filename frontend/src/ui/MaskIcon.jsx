// A one-colour SVG (such as the game's inventory icons) painted in the current
// text colour through a CSS mask, so it follows the theme and the state of the
// control around it (text-accent when selected, text-ink-muted when empty).
// Size it with className. With label it is read as an image; without, hidden.
export default function MaskIcon({ src, label, className = '' }) {
  const image = `url("${src}")`
  const style = {
    maskImage: image, maskSize: 'contain', maskRepeat: 'no-repeat', maskPosition: 'center',
    WebkitMaskImage: image, WebkitMaskSize: 'contain', WebkitMaskRepeat: 'no-repeat', WebkitMaskPosition: 'center',
  }
  return (
    <span
      data-icon={src}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : 'true'}
      className={`inline-block shrink-0 bg-current ${className}`}
      style={style}
    />
  )
}
