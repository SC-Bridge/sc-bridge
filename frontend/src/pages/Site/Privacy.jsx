import { Link } from 'react-router-dom'
import SiteDoc, { DocSection, TermList, Trademark, SupportEmail, docLink } from './SiteDoc'

// /privacy. The words are the policy as published in February 2026.
export default function Privacy() {
  return (
    <SiteDoc
      title="Privacy policy"
      description="Last updated: February 2026"
      after={<p className="text-base"><Link to="/terms" className={docLink}>Terms of service</Link></p>}
    >
      <DocSection title="1. What we collect">
        <p>SC Bridge collects only what’s needed to provide the service:</p>
        <TermList items={[
          ['Account data', 'email, display name, and password hash (for email/password accounts)'],
          ['OAuth profile data', 'name, email, avatar URL, provider IDs, and tokens from social login providers (Google, GitHub, Discord, Twitch)'],
          ['Session data', 'IP address, user-agent, and session tokens (7-day expiry)'],
          ['Fleet data', 'synced from RSI via SC Bridge Sync extension: pledge IDs, costs, dates, insurance types, custom ship names, buy-back pledges, upgrade history, and account profile'],
          ['LLM API keys', 'your own API keys for AI analysis features, encrypted with AES-256-GCM at rest'],
          ['AI analysis text', 'fleet analysis reports generated using your API keys'],
        ]} />
      </DocSection>

      <DocSection title="2. How we use your data">
        <p>Your data is used solely to provide and improve the SC Bridge service. We do not sell, rent, or share your personal data for advertising or marketing purposes. We do not build advertising profiles or track you across other services.</p>
      </DocSection>

      <DocSection title="3. Third parties">
        <p>SC Bridge integrates with the following third-party services:</p>
        <TermList items={[
          ['OAuth providers', 'authentication only; we receive your basic profile info', '(Google, GitHub, Discord, Twitch)'],
          ['AI providers', 'sanitized fleet data is sent via your own API key for analysis; we do not send your personal information', '(OpenAI, Anthropic, Google, etc.)'],
          ['Cloudflare', 'hosting, CDN, and DNS; subject to Cloudflare’s privacy policy'],
          ['Grafana Cloud & New Relic', 'observability and application logs (tail-consumer forwarding from Cloudflare Workers Observability)'],
          ['Resend', 'transactional email delivery (account verification, data exports)'],
        ]} />
      </DocSection>

      <DocSection title="4. Data retention">
        <TermList items={[
          ['Sessions', 'automatically expire after 7 days'],
          ['Fleet data', 'retained until you re-import (replaces all) or delete your account'],
          ['AI analyses', 'retained until you delete them or delete your account'],
          ['Application logs', 'subject to Cloudflare, Grafana Cloud, and New Relic retention policies'],
        ]} />
      </DocSection>

      <DocSection title="5. Your rights (GDPR)">
        <p>You have the following rights regarding your data:</p>
        <TermList items={[
          ['Right of access', 'download or email a complete export of your data from your Account page'],
          ['Right to rectification', 'edit your profile information from your Account page'],
          ['Right to erasure', 'permanently delete your account and all associated data from your Account page'],
          ['Right to data portability', 'export your data as structured JSON'],
        ]} />
      </DocSection>

      <DocSection title="6. Cookies">
        <p>SC Bridge uses only essential authentication session cookies. We do not use tracking cookies, analytics cookies, or advertising cookies. No cookie consent banner is required because we only use strictly necessary cookies.</p>
      </DocSection>

      <DocSection title="7. Contact">
        <p>For privacy-related questions or data requests, contact us at <SupportEmail />.</p>
      </DocSection>

      <Trademark />
    </SiteDoc>
  )
}
