import { Link } from 'react-router-dom'
import DataTable from '../../ui/DataTable'
import SiteDoc, { DocSection, StepList, docLink } from './SiteDoc'

// /code-signing: how the SC Bridge Companion app's Windows files are signed.
// The words are as first published.

function Out({ href, className = '', children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${docLink} ${className}`}>
      {children}<span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}

const b = (text) => <strong className="font-semibold">{text}</strong>

export default function CodeSigning() {
  return (
    <SiteDoc title="Code signing policy" description="SC Bridge Companion app">
      <DocSection title="Code signing">
        <p>SC Bridge Companion Windows binaries (.exe and .msi) are digitally signed using Authenticode code signing.</p>
        <p>
          Free code signing provided by <Out href="https://signpath.io">SignPath.io</Out>, certificate
          by <Out href="https://signpath.org">SignPath Foundation</Out>.
        </p>
      </DocSection>

      <DocSection title="Build process">
        <p>All release binaries are built and signed through the following process:</p>
        <StepList steps={[
          'Source code is committed to the public GitHub repository',
          'A version tag triggers the GitHub Actions build workflow',
          <>The workflow runs on {b('GitHub-hosted runners')} (not self-hosted)</>,
          'Wails CLI compiles the Go backend and React frontend into a Windows executable',
          'WiX Toolset builds the MSI installer',
          'Unsigned artifacts are submitted to SignPath for signing',
          'A designated approver manually reviews and approves the signing request',
          'Signed binaries are published to GitHub Releases',
        ]} />
      </DocSection>

      <DocSection title="Team and roles">
        <DataTable
          label="Team and roles"
          columns={[{ key: 'name', label: 'Name' }, { key: 'github', label: 'GitHub' }, { key: 'roles', label: 'Roles' }]}
          rows={[{
            key: 'gavin',
            name: 'Gavin',
            github: <Out href="https://github.com/gavtastic" className="inline-flex min-h-11 items-center">@gavtastic</Out>,
            roles: 'Author, Reviewer, Approver',
          }]}
        />
      </DocSection>

      <DocSection title="Privacy">
        <p>The SC Bridge Companion app will not transfer any information to other networked systems unless specifically requested by the user or explicitly stated in the documentation.</p>
        <p>When the user connects the companion app to their SC Bridge account, game events are synced to scbridge.app over HTTPS. No telemetry, analytics, or crash reporting data is collected or transmitted.</p>
        <p>See our full <Link to="/privacy" className={docLink}>Privacy Policy</Link> for details.</p>
      </DocSection>

      <DocSection title="Verification">
        <p>To verify a signed binary:</p>
        <StepList steps={[
          'Right-click the .exe or .msi file in Windows Explorer',
          <>Select {b('Properties')} → {b('Digital Signatures')} tab</>,
          <>The signer should be {b('SignPath Foundation')}</>,
          <>Click {b('Details')} → {b('View Certificate')} to inspect the certificate chain</>,
        ]} />
      </DocSection>

      <DocSection title="Source code and downloads">
        <ul className="space-y-1">
          <li><Out href="https://github.com/SC-Bridge/sc-companion" className="inline-flex min-h-11 items-center">Source code on GitHub</Out></li>
          <li><Out href="https://github.com/SC-Bridge/sc-companion/releases" className="inline-flex min-h-11 items-center">Download signed releases</Out></li>
        </ul>
      </DocSection>
    </SiteDoc>
  )
}
