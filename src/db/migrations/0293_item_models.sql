-- Index of published 3D models (Stage C: tools docs/design/item-3d-design.md).
--
-- One row per item, beside item_renders (one row per variant and view). The model's
-- files and manifest live on R2 under 3d/ in the renders bucket; this row points at the
-- item's manifest, 3d/m/<manifest>.json. Like item_renders it is not game-version keyed,
-- is joined to site records by value (kind, item_key), and holds no user data.
-- Written only by the render publisher (tools renders/publish.py --models): one upsert
-- per item, then per-kind DELETEs of items no longer published.

CREATE TABLE IF NOT EXISTS item_models (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  kind           TEXT NOT NULL,            -- as item_renders.kind
  item_key       TEXT NOT NULL,            -- as item_renders.item_key
  manifest       TEXT NOT NULL,            -- sha16 of the manifest: R2 key 3d/m/<manifest>.json
  bytes_stock    INTEGER NOT NULL,         -- bytes fetched to open the stock model, for the phone warning
  source_version TEXT NOT NULL,            -- game build the model was exported from, e.g. '4.10.3-live'
  created_at     TEXT DEFAULT (datetime('now')),
  updated_at     TEXT DEFAULT (datetime('now')),
  UNIQUE (kind, item_key)
);
