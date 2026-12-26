import Disclosure from '../../ui/Disclosure'
import LinkButton from '../../ui/LinkButton'
import { focusRing } from '../../ui/focusRing'

const RELEASE_BASE = 'https://github.com/SC-Bridge/sc-bridge-sync/releases/latest/download'

// The browsers SC Bridge Sync is listed for. Opera is gone: the release has
// no Opera build any more (v0.7.0 ships Chrome, Edge and Firefox only).
export const BROWSERS = [
  {
    key: 'chrome',
    name: 'Chrome',
    note: 'Also Brave and Arc',
    store: 'Chrome Web Store',
    storeUrl: 'https://chromewebstore.google.com/detail/sc-bridge-sync/gcokkoamjodagagbojhkimfbjjpdfefi',
    zipUrl: `${RELEASE_BASE}/sc-bridge-sync-chrome.zip`,
  },
  {
    key: 'firefox',
    name: 'Firefox',
    store: 'Firefox Add-ons',
    storeUrl: 'https://addons.mozilla.org/en-US/firefox/addon/sc-bridge-sync/',
    zipUrl: `${RELEASE_BASE}/sc-bridge-sync-firefox.zip`,
  },
  {
    key: 'edge',
    name: 'Edge',
    store: 'Edge Add-ons',
    storeUrl: 'https://microsoftedge.microsoft.com/addons/detail/sc-bridge-sync/edndedmmbdbofdphimpcofdccbpbgjib',
    zipUrl: `${RELEASE_BASE}/sc-bridge-sync-edge.zip`,
  },
]

// Where to install SC Bridge Sync: the store for each browser, and the ZIP
// for a manual install.
export function ExtensionLinks() {
  return (
    <ul aria-label="Install SC Bridge Sync" className="grid gap-3 sm:grid-cols-3">
      {BROWSERS.map((b) => (
        <li key={b.key} className="flex flex-col gap-2 rounded-lg border border-line bg-surface-card p-4">
          <div className="flex-1">
            <span className="block text-base font-semibold text-ink">{b.name}</span>
            {b.note && <span className="block text-sm text-ink-muted">{b.note}</span>}
          </div>
          <LinkButton href={b.storeUrl} variant="secondary">{b.store}</LinkButton>
          <a href={b.zipUrl} className={`rounded text-sm text-ink-muted underline underline-offset-2 hover:text-ink ${focusRing}`}>
            Download the ZIP for a manual install
          </a>
        </li>
      ))}
    </ul>
  )
}

// The install links at the foot of the page, closed, for a player who already
// has the extension (Gavin's call: when it is missing, the sync section shows
// them straight away).
export default function ExtensionSection() {
  return (
    <Disclosure summary="Get the extension" detail="Chrome, Firefox and Edge">
      <div className="space-y-3 pt-2">
        <p className="max-w-prose text-base text-ink-muted">
          SC Bridge Sync reads your hangar on the RSI site while you are signed in there, and sends it to SC Bridge.
        </p>
        <ExtensionLinks />
      </div>
    </Disclosure>
  )
}
