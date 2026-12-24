import { z } from "zod";
import type { RenderRef } from "./types";

/** Every kind of item that can have a published render. */
export const RENDER_KINDS = [
  "vehicle",
  "ship_weapon",
  "fps_weapon",
  "fps_melee",
  "fps_attachment",
  "fps_armour",
  "armour_set",
  "fps_clothing",
  "consumable",
  "vehicle_component",
  "ship_missile",
  "carryable",
  "prop",
  "fps_utility",
  "cargo_crate",
  "storage_container",
  "harvestable",
] as const;

export type RenderKind = (typeof RENDER_KINDS)[number];

export const RenderKindSchema = z.enum(RENDER_KINDS);

/**
 * The render_* columns a query selects through `renderJoin` + `renderCols`.
 * They are folded into `render` by `toRenderRef` / `withRender`.
 */
export interface RenderCols {
  render_hash: string | null;
  render_width: number | null;
  render_height: number | null;
  render_view: string | null;
}

/**
 * The one place that says which view a card or list shows: iso, then side,
 * then worn_male, then worn_female (last, so female-only clothing still has
 * an image; the large view offers both worn views).
 * `renderViewFilter` limits rows to those views and `renderViewRank` orders
 * them; use both on the same item_renders alias.
 */
export function renderViewFilter(alias: string): string {
  return `${alias}.view IN ('iso', 'side', 'worn_male', 'worn_female')`;
}

/** ORDER BY expression for `renderViewFilter`: lowest is preferred. */
export function renderViewRank(alias: string): string {
  return `CASE ${alias}.view WHEN 'iso' THEN 0 WHEN 'side' THEN 1 WHEN 'worn_male' THEN 2 ELSE 3 END`;
}

/**
 * LEFT JOIN that attaches at most one render row to each result row.
 *
 * `itemKeyExpr` and `variantExpr` are SQL expressions from the outer query
 * (e.g. `v.class_name`, `p.class_name`). Both are lower-cased: item_renders
 * keys are lower-case class_names. lower() wraps the outer value, not
 * `item_key`, so the (item_key, variant) index is still used.
 *
 * The match is a correlated lookup of one id, not a plain join, so an item
 * with renders in several views can never multiply rows. The view is picked
 * by `renderViewFilter` / `renderViewRank`.
 * Joined on item_key and variant, never on kind.
 */
export function renderJoin(alias: string, itemKeyExpr: string, variantExpr = "''"): string {
  return `LEFT JOIN item_renders ${alias} ON ${alias}.id = (
    SELECT _ir.id FROM item_renders _ir
    WHERE _ir.item_key = lower(${itemKeyExpr})
      AND _ir.variant = lower(${variantExpr})
      AND ${renderViewFilter("_ir")}
    ORDER BY ${renderViewRank("_ir")}
    LIMIT 1)`;
}

/**
 * LEFT JOIN of a loot item's render. Its stock render (item_key = class_name,
 * variant '') when there is one; otherwise the row whose variant is the
 * item's class_name under any item_key. That second case is a weapon finish:
 * the publisher stores it under the base weapon's key with the finish
 * class_name as the variant. Select `alias.item_key` and `alias.variant` so the
 * large view opens the base item with that finish selected.
 * One row per item, views as in `renderJoin`.
 *
 * Two lookups, not one with OR: each uses an index ((item_key, variant) and
 * (variant)), where an OR makes SQLite scan item_renders once per loot row.
 */
export function lootRenderJoin(alias: string, classNameExpr: string): string {
  return `LEFT JOIN item_renders ${alias} ON ${alias}.id = COALESCE(
    (SELECT _irs.id FROM item_renders _irs
      WHERE _irs.item_key = lower(${classNameExpr}) AND _irs.variant = ''
        AND ${renderViewFilter("_irs")}
      ORDER BY ${renderViewRank("_irs")}
      LIMIT 1),
    (SELECT _irf.id FROM item_renders _irf
      WHERE _irf.variant = lower(${classNameExpr}) AND _irf.variant <> ''
        AND ${renderViewFilter("_irf")}
      ORDER BY ${renderViewRank("_irf")}, _irf.item_key
      LIMIT 1))`;
}

/**
 * LEFT JOIN of one item's stock render in one view (variant ''), whatever the
 * view ranking would pick. The ship size lineup needs the side view even where
 * the card shows iso. A correlated id lookup, like `renderJoin`, so it never
 * multiplies rows.
 */
export function stockViewJoin(alias: string, itemKeyExpr: string, view: string): string {
  return `LEFT JOIN item_renders ${alias} ON ${alias}.id = (
    SELECT _irv.id FROM item_renders _irv
    WHERE _irv.item_key = lower(${itemKeyExpr}) AND _irv.variant = '' AND _irv.view = '${view}'
    LIMIT 1)`;
}

/** The view-joined row as a RenderRef; null when the item has no render in that view. */
export function viewRenderRef(r: { hash: string | null; width: number | null; height: number | null; view: string | null }): RenderRef | null {
  return toRenderRef({ render_hash: r.hash, render_width: r.width, render_height: r.height, render_view: r.view });
}

/** The side-view columns a query selects through `stockViewJoin(alias, …, "side")` + `sideRenderCols(alias)`. */
export type SideRenderCols = {
  side_render_hash: string | null;
  side_render_width: number | null;
  side_render_height: number | null;
  side_render_view: string | null;
  side_render_mpp: number | null;
  side_render_span_m: number | null;
};

/** SELECT list for the stock side view joined as `alias`, with its real-world scale (migration 0292). */
export function sideRenderCols(alias: string): string {
  return `${alias}.hash AS side_render_hash, ${alias}.width AS side_render_width,
    ${alias}.height AS side_render_height, ${alias}.view AS side_render_view,
    ${alias}.metres_per_pixel AS side_render_mpp, ${alias}.span_m AS side_render_span_m`;
}

/**
 * Fold the side_render_* columns into `side_render`: the stock side view for
 * the size line-ups, with metres_per_pixel and span_m only where the
 * publisher measured them; null when the ship has no side view.
 */
export function withSideRender<T extends SideRenderCols>(row: T): Omit<T, keyof SideRenderCols> & { side_render: (RenderRef & { metres_per_pixel?: number; span_m?: number | null }) | null } {
  const { side_render_hash, side_render_width, side_render_height, side_render_view, side_render_mpp, side_render_span_m, ...rest } = row;
  const side = viewRenderRef({ hash: side_render_hash, width: side_render_width, height: side_render_height, view: side_render_view });
  const scale = side && side_render_mpp != null ? { metres_per_pixel: side_render_mpp, span_m: side_render_span_m } : {};
  return { ...rest, side_render: side ? { ...side, ...scale } : null };
}

/** SELECT list for the row joined by `renderJoin(alias, …)`. */
export function renderCols(alias: string): string {
  return `${alias}.hash AS render_hash, ${alias}.width AS render_width,
    ${alias}.height AS render_height, ${alias}.view AS render_view`;
}

/** Fold the render_* columns into a RenderRef; null when no render matched. */
export function toRenderRef(row: RenderCols): RenderRef | null {
  if (row.render_hash == null) return null;
  return {
    hash: row.render_hash,
    width: row.render_width as number,
    height: row.render_height as number,
    view: row.render_view as string,
  };
}

/** Replace a row's render_* columns with a single `render` field. */
export function withRender<T extends RenderCols>(row: T): Omit<T, keyof RenderCols> & { render: RenderRef | null } {
  const { render_hash, render_width, render_height, render_view, ...rest } = row;
  return { ...rest, render: toRenderRef({ render_hash, render_width, render_height, render_view }) };
}
