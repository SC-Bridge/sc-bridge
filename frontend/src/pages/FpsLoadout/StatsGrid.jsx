// frontend/src/pages/FpsLoadout/StatsGrid.jsx
import { Cell, TONE, fmt, pctDelta, DeltaSub } from './statCells'

// Recoil-family multipliers are inverted: a multiplier below 1.0 is an
// improvement (less kick / faster recovery / tighter pattern). Convert to a
// signed "improvement %" where positive = better, so the delta reads the same
// direction (green = good) as the damage/DPS cells above.
function invertImprovement(mult) {
  if (mult == null) return null
  return (1 - mult) * 100
}

function ImprovementSub({ improvementPct, goodWord = 'better', badWord = 'worse' }) {
  if (improvementPct == null) return <span className="text-ink-muted">curve</span>
  if (Math.abs(improvementPct) < 0.5) return <span className="text-ink-muted">stock</span>
  const better = improvementPct > 0
  return <span className={better ? TONE.better : TONE.worse}>{Math.abs(improvementPct).toFixed(0)}% {better ? goodWord : badWord}</span>
}

export default function StatsGrid({ baseStats, stats }) {
  const base = baseStats || {}
  const build = stats || {}
  const mult = build.multipliers || {}

  const damageDelta = pctDelta(base.damage, build.damage)
  const dpsDelta = pctDelta(base.dps, build.dps)
  const rpmDelta = pctDelta(base.rounds_per_minute, build.rpm)

  // Recoil family — driven by the crafted multipliers (kick / recovery /
  // stability). These move with the material-quality sliders even when raw
  // damage doesn't, so surfacing all three is what makes every slider visibly
  // do something (the FS-9's two recoil slots were previously invisible).
  const kick = build.recoil ?? mult.weapon_recoil_kick ?? null
  const recovery = mult.weapon_recoil_handling ?? null
  const stability = mult.weapon_recoil_smoothness ?? null

  const hasSpread = base.spread_min != null || base.spread_max != null
  const spreadValue = hasSpread
    ? fmt(base.spread_max ?? base.spread_min, 2)
    : null

  // Attachment-driven cells: projectile speed (multiplied), suppressor sound
  // radius, heat, and the equipped optic's zoom.
  const projSpeed = build.projectileSpeed ?? base.projectile_speed ?? null
  const projDelta = pctDelta(base.projectile_speed, build.projectileSpeed)
  const sound = mult.sound_radius != null && mult.sound_radius !== 1 ? mult.sound_radius : null
  const heat = mult.heat != null && mult.heat !== 1 ? mult.heat : null
  // ADS speed scale (>1 = faster aim-down-sight); improvement % is direct,
  // not inverted like the recoil family.
  const ads = mult.ads_speed != null && mult.ads_speed !== 1 ? mult.ads_speed : null

  const fireModes = Array.isArray(base.fire_modes)
    ? base.fire_modes.join(' / ')
    : base.fire_modes || null

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
        {/* Dynamic — build value + delta vs base */}
        <Cell
          label="Damage"
          dyn
          value={fmt(build.damage, 1)}
          sub={<DeltaSub deltaPct={damageDelta} suffix={base.damage != null ? `base ${fmt(base.damage, 1)}` : null} />}
        />
        <Cell
          label="DPS"
          dyn
          value={fmt(build.dps, 1)}
          sub={<DeltaSub deltaPct={dpsDelta} suffix={base.dps != null ? fmt(base.dps, 1) : null} />}
        />
        <Cell
          label="Fire rate"
          dyn
          value={fmt(build.rpm, 0)}
          sub={<DeltaSub deltaPct={rpmDelta} suffix="a minute" />}
        />
        <Cell
          label="Recoil"
          dyn
          value={kick != null ? `×${fmt(kick, 2)}` : null}
          na={kick == null}
          sub={<ImprovementSub improvementPct={invertImprovement(kick)} goodWord="less" badWord="more" />}
        />
        <Cell
          label="Accuracy"
          dyn
          value={spreadValue}
          sub={hasSpread ? 'spread' : null}
          na={!hasSpread}
        />
        <Cell
          label="Projectile speed"
          dyn
          value={fmt(projSpeed, 0)}
          sub={<DeltaSub deltaPct={projDelta} suffix="m/s" />}
          na={projSpeed == null}
        />
        <Cell
          label="Recoil recovery"
          dyn
          value={recovery != null ? `×${fmt(recovery, 2)}` : null}
          na={recovery == null}
          sub={<ImprovementSub improvementPct={invertImprovement(recovery)} goodWord="faster" badWord="slower" />}
        />
        <Cell
          label="Recoil stability"
          dyn
          value={stability != null ? `×${fmt(stability, 2)}` : null}
          na={stability == null}
          sub={<ImprovementSub improvementPct={invertImprovement(stability)} goodWord="tighter" badWord="looser" />}
        />

        {/* Static — plain values from base_stats */}
        <Cell label="Damage type" value={base.damage_type || null} na={!base.damage_type} />
        <Cell label="Fire modes" value={fireModes} na={!fireModes} />
        <Cell label="Magazine" value={fmt(base.ammo_capacity, 0)} na={base.ammo_capacity == null} sub={base.ammo_capacity != null ? 'rounds' : null} />
        <Cell label="Effective range" value={fmt(base.effective_range, 0)} na={base.effective_range == null} sub={base.effective_range != null ? 'metres' : null} />

        {/* Attachment-driven */}
        <Cell
          label="Heat per shot"
          dyn
          value={heat != null ? `×${fmt(heat, 2)}` : null}
          na={heat == null}
          sub={heat != null
            ? <ImprovementSub improvementPct={invertImprovement(heat)} goodWord="cooler" badWord="hotter" />
            : null}
        />
        <Cell
          label="Sound"
          dyn
          value={sound != null ? `×${fmt(sound, 2)}` : null}
          na={sound == null}
          sub={sound != null
            ? <ImprovementSub improvementPct={invertImprovement(sound)} goodWord="quieter" badWord="louder" />
            : 'suppressor'}
        />
        <Cell
          label="Aim-down-sight speed"
          dyn
          value={ads != null ? `×${fmt(ads, 2)}` : null}
          na={ads == null}
          sub={ads != null
            ? <ImprovementSub improvementPct={(ads - 1) * 100} goodWord="faster" badWord="slower" />
            : null}
        />
        <Cell
          label="Zoom"
          value={build.zoom || null}
          na={!build.zoom}
          sub="optic"
        />
      </div>
    </div>
  )
}
