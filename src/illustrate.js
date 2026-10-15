// A role's optional picture, read from beside the job file and embedded in the page: SVG as
// markup, so the page can rewrite its labels with the picks, and anything else as a data URI.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { applyMarks } from './marks.js';

const TYPES = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const typeOf = (src) => extname(src).slice(1).toLowerCase();
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const illustrationPath = (ill, base) => resolve(base, ill.src);

// Without a base the file can't be found, so only the job's own fields are checked.
export function checkIllustration(ill, base, label) {
  const errors = [];
  const warnings = [];
  if (!ill.src) errors.push(`${label} illustration: missing src`);
  if (!ill.alt) errors.push(`${label} illustration: missing alt`);
  if (!ill.src) return { errors, warnings };
  if (!TYPES[typeOf(ill.src)]) errors.push(`${label} illustration: ${ill.src} is not svg, png, jpg, jpeg, webp or gif`);
  else if (base) {
    const path = illustrationPath(ill, base);
    if (!existsSync(path)) errors.push(`${label} illustration: ${ill.src}: no such file`);
    else if (typeOf(ill.src) === 'svg' && !/<svg\b[^>]*\bviewBox=/.test(readFileSync(path, 'utf8'))) warnings.push(`${label} illustration: ${ill.src} has no viewBox, so it won't scale to the column`);
  }
  return { errors, warnings };
}

function inlineSvg(text, prefix, alt, index) {
  let svg = text.replace(/<\?xml[\s\S]*?\?>/g, '').replace(/<!DOCTYPE[\s\S]*?>/gi, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  for (const id of ids) {
    const q = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    svg = svg
      .replace(new RegExp(`\\bid="${q}"`, 'g'), `id="${prefix}${id}"`)
      .replace(new RegExp(`url\\(#${q}\\)`, 'g'), `url(#${prefix}${id})`)
      .replace(new RegExp(`href="#${q}"`, 'g'), `href="#${prefix}${id}"`);
  }
  svg = svg.replace(/>([^<]+)</g, (_, t) => `>${applyMarks(t, index, 'tspan')}<`);
  return svg.replace(/<svg\b/, `<svg role="img" aria-label="${esc(alt)}"`);
}

export function renderIllustration(ill, key, base, index, marks) {
  const path = illustrationPath(ill, base);
  const type = typeOf(ill.src);
  const body = type === 'svg'
    ? inlineSvg(readFileSync(path, 'utf8'), `sc-${key}-`, ill.alt, index)
    : `<img src="data:${TYPES[type]};base64,${readFileSync(path).toString('base64')}" alt="${esc(ill.alt)}">`;
  return `<figure class="illus">${body}${ill.caption ? `<figcaption>${marks(ill.caption)}</figcaption>` : ''}</figure>`;
}
