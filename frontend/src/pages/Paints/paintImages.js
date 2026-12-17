import { renderUrl } from '../../lib/renders'

// Pictures for paints (UX overhaul plans 16b and 19). A render of the paint on
// a hull comes first; a few paints have none, so the paint's RSI store image
// stands in. Only absolute URLs count: some stored images are site-relative
// paths that do not load here.

export const absolute = (url) => (url?.startsWith('http') ? url : null)

// The paint at tile size: its render, else the smaller store images first.
export function paintPicture(paint) {
  if (paint.render) return renderUrl(paint.render, 512)
  return absolute(paint.image_url_medium) || absolute(paint.image_url_small) || absolute(paint.image_url)
}

// The paint at detail size: its render, else the largest store image.
export function paintHero(paint) {
  if (paint.render) return renderUrl(paint.render, 2048)
  return absolute(paint.image_url) || absolute(paint.image_url_large) || absolute(paint.image_url_medium) || absolute(paint.image_url_small)
}
