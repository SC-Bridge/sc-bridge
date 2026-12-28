import { Link } from 'react-router-dom'
import SiteDoc, { DocSection, Trademark, SupportEmail, docLink } from './SiteDoc'

// /terms. The words are the terms as published in February 2026.
export default function Terms() {
  return (
    <SiteDoc
      title="Terms of service"
      description="Last updated: February 2026"
      after={<p className="text-base"><Link to="/privacy" className={docLink}>Privacy policy</Link></p>}
    >
      <DocSection title="1. Acceptance">
        <p>By accessing or using SC Bridge (“the Service”), you agree to be bound by these Terms of Service. If you do not agree, do not use the Service.</p>
      </DocSection>

      <DocSection title="2. What the service is">
        <p>SC Bridge is a Star Citizen fleet management tool that helps you track ships, insurance, pledge data, and fleet composition. It is a hobby project and is not affiliated with, endorsed, or sponsored by Cloud Imperium Games Corporation.</p>
      </DocSection>

      <DocSection title="3. Accounts">
        <p>You may create one account per person. You are responsible for maintaining the security of your account credentials. Do not share your login details with others.</p>
      </DocSection>

      <DocSection title="4. Acceptable use">
        <p>You agree not to:</p>
        <ul className="list-disc space-y-2 pl-5 marker:text-ink-muted">
          <li>Abuse, disrupt, or overload the Service</li>
          <li>Scrape, crawl, or use automated tools to access the Service</li>
          <li>Attempt to access other users’ data or accounts</li>
          <li>Use the Service for any unlawful purpose</li>
        </ul>
      </DocSection>

      <DocSection title="5. AI features">
        <p>SC Bridge offers optional AI-powered fleet analysis. These features use your own API keys to connect to third-party AI providers (OpenAI, Anthropic, Google, etc.). Only sanitized fleet data (ship names, roles, quantities) is sent for analysis — no personal information. You are responsible for the costs associated with your own API key usage.</p>
      </DocSection>

      <DocSection title="6. Service availability">
        <p>SC Bridge is a hobby project maintained by one person. There is no service level agreement (SLA). The Service may experience downtime, bugs, or data loss. We will make reasonable efforts to keep it running, but make no guarantees of availability.</p>
      </DocSection>

      <DocSection title="7. Termination">
        <p>We may suspend or terminate accounts that violate these terms. You may delete your account at any time from the Account page, which permanently removes all your data.</p>
      </DocSection>

      <DocSection title="8. Disclaimer">
        <p>The Service is provided “as is” and “as available” without warranties of any kind, either express or implied, including but not limited to implied warranties of merchantability, fitness for a particular purpose, and non-infringement.</p>
      </DocSection>

      <DocSection title="9. Limitation of liability">
        <p>SC Bridge is a free hobby application. To the maximum extent permitted by law, the operator shall not be liable for any indirect, incidental, special, consequential, or punitive damages, or any loss of profits or data arising from your use of the Service.</p>
      </DocSection>

      <DocSection title="10. Contact">
        <p>For questions about these terms, contact us at <SupportEmail />.</p>
      </DocSection>

      <Trademark />
    </SiteDoc>
  )
}
