import Tag from '../../ui/Tag'
import LinkButton from '../../ui/LinkButton'
import SiteDoc, { DocSection, MEASURE, docLink } from './SiteDoc'

// /about: what SC Bridge is, who makes it, and how to support it. The words
// are as before plan 56 (Gavin's call: same content, kit look).

const TEAM = [
  {
    name: 'Vengeance',
    role: 'Creator & Lead Developer',
    avatar: '/team/vengeance.webp',
    bio: 'Vengeance is the creator and lead developer of SC Bridge. A fleet enthusiast with 38 ships and counting \u2014 including his beloved Carrack Jean-Luc and the Idris-P James Holden \u2014 he built SC Bridge out of a need for better fleet management tooling that simply didn\u2019t exist yet. Based in New Zealand, he brings a background in QA engineering and infrastructure to the project, obsessing over reliability and accuracy. When he\u2019s not wrangling code or spreadsheets, you\u2019ll find him running cargo, flying combat ops, or naming yet another ship.',
  },
  {
    name: 'Mr_Xul',
    role: 'Ideas & Community',
    avatar: '/team/mr_xul.png',
    bio: 'Mr_Xul is an idea generating machine who has focused his skills directly at SC Bridge. He has been around since day one of Star Citizen and has more than 16,000 hours in the game. Retired now, Mr_Xul owned his own high-end gaming computer company for a number of years and enjoys taking the time to help people and facilitate their enjoyment of video games. In Star Citizen you will find him leading his Org \u201CThe Exelus Corporation\u201D or broadcasting network \u201CPulseNet\u201D while traveling the \u2019Verse seeking the next adventure.',
  },
  {
    name: 'Mallachi',
    role: 'Business & Strategy',
    avatar: '/team/mallachi.png',
    bio: 'Mallachi is a business enthusiast, not shying away from the opportunity to seek solutions where others might have given up. No matter the game, Mallachi focuses on finding pleasure in the industrial aspects of the game, and often finds himself staring down informational rabbitholes in search of ways to do things \u201Cthe different way\u201D. Otherwise a lover of good drinks, fine cigars, and great stories from the \u2019verse.',
  },
]

const COMPANIONS = [
  {
    name: 'Nova',
    role: 'Morale Officer',
    avatar: '/team/nova.png',
    bio: 'Nova serves as SC-Bridge\u2019s unofficial morale officer. A Miniature Schnauzer of refined composure, she approaches every situation \u2014 and every visitor \u2014 with calm confidence and unconditional affection. Her primary duty is ensuring crew wellbeing through mandatory nose licks. No exceptions. No escape.',
  },
  {
    name: 'Blaze',
    role: 'Chief Security Officer',
    avatar: '/team/blaze.png',
    bio: 'Blaze takes perimeter defence very seriously. As SC-Bridge\u2019s self-appointed Chief Security Officer, this Miniature Schnauzer maintains a zero-tolerance policy on suspicious noises, unexpected deliveries, unidentified debris drifting past the viewport, and quantum drive spoolups without prior authorisation. Ever vigilant. Ever loud.',
  },
]

function Person({ person, round = false, tags }) {
  return (
    <article className="flex flex-col gap-5 rounded-xl border border-line bg-surface-card p-5 sm:flex-row sm:items-start">
      <img
        src={person.avatar}
        alt=""
        loading="lazy"
        className={`h-32 w-32 shrink-0 object-cover ${round ? 'rounded-full object-top' : 'rounded-lg'}`}
      />
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h3 className="font-wide text-lg font-semibold text-ink">{person.name}</h3>
          {tags}
        </div>
        <p className={`${MEASURE} text-base text-ink-muted`}>{person.bio}</p>
      </div>
    </article>
  )
}

export default function About() {
  return (
    <SiteDoc
      title="About SC Bridge"
      description="Built by players. Fueled by passion. Guarded by Schnauzers."
      after={
        <div className="space-y-10">
          <section className="space-y-4">
            <h2 className="font-wide text-xl font-semibold text-ink">The team</h2>
            <div className="space-y-4">
              {TEAM.map((m) => <Person key={m.name} person={m} tags={<Tag>{m.role}</Tag>} />)}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="font-wide text-xl font-semibold text-ink">Bridge companions</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {COMPANIONS.map((c) => (
                <Person key={c.name} person={c} round tags={<><Tag>Bridge Companion</Tag><Tag>{c.role}</Tag></>} />
              ))}
            </div>
          </section>

          <section className={`${MEASURE} space-y-3 rounded-xl border border-line bg-surface-card p-6`}>
            <h2 className="font-wide text-xl font-semibold text-ink">Support SC Bridge</h2>
            <p className="text-base text-ink-muted">SC Bridge is free to use and always will be. If you find it useful, consider supporting development.</p>
            <LinkButton href="https://ko-fi.com/scbridge" variant="primary">Support on Ko-fi</LinkButton>
          </section>

          <p className={`${MEASURE} text-base text-ink-muted`}>
            SC Bridge is a fan-made tool and is not affiliated with Cloud Imperium Games or Roberts Space Industries.
            See the <a href="https://robertsspaceindustries.com/en/community/fan-kit-usage-policy" target="_blank" rel="noopener noreferrer" className={docLink}>fan kit usage policy<span className="sr-only"> (opens in a new tab)</span></a>.
          </p>
        </div>
      }
    >
      <DocSection title="The mission">
        <p>
          SC Bridge exists to give Star Citizen players the fleet management and game data tools they deserve.
          Track your ships, insurance, and pledges. Explore loot, shops, missions, and mining locations.
          Get AI-powered fleet recommendations. All in one place, all free.
        </p>
      </DocSection>
    </SiteDoc>
  )
}
