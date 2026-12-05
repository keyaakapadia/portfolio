// Looks: a grade, a face, a colour and a way of setting words, saved as one.
// Diary is the original system; the rest widen the range (pastels, film,
// handwriting, editorial). Nothing here is locked: a look is a starting
// point, and every part of it can be changed per post or per element.

// Every face Preset can set, all bundled locally.
export const FONTS = [
  { id: 'raleway', family: 'Raleway', weight: 300, label: 'Raleway Light', group: 'Sans' },
  { id: 'josefin', family: 'Josefin Sans', weight: 300, label: 'Josefin Sans Light', group: 'Sans' },
  { id: 'montserrat', family: 'Montserrat', weight: 300, label: 'Montserrat Light', group: 'Sans' },
  { id: 'nunito', family: 'Nunito', weight: 400, label: 'Nunito', group: 'Sans', note: 'soft, rounded' },
  { id: 'instrument', family: 'Instrument Serif', weight: 400, label: 'Instrument Serif', group: 'Serif', squeeze: 0.92, scale: 1.15 },
  { id: 'instrument-italic', family: 'Instrument Serif', weight: 400, style: 'italic', label: 'Instrument Serif Italic', group: 'Serif', squeeze: 0.95, scale: 1.15 },
  { id: 'playfair', family: 'Playfair Display', weight: 400, label: 'Playfair Display', group: 'Serif', squeeze: 0.8 },
  { id: 'playfair-italic', family: 'Playfair Display', weight: 400, style: 'italic', label: 'Playfair Italic', group: 'Serif', squeeze: 0.86 },
  { id: 'cormorant', family: 'Cormorant Garamond', weight: 500, label: 'Cormorant Garamond', group: 'Serif', squeeze: 0.84, scale: 1.15 },
  { id: 'cormorant-italic', family: 'Cormorant Garamond', weight: 500, style: 'italic', label: 'Cormorant Italic', group: 'Serif', squeeze: 0.9, scale: 1.15 },
  { id: 'caveat', family: 'Caveat', weight: 500, label: 'Caveat', group: 'Hand', note: 'handwritten', scale: 1.4, squeeze: 1 },
  { id: 'dm-mono', family: 'DM Mono', weight: 400, label: 'DM Mono', group: 'Mono', note: 'typed, date-stamp', scale: 0.92 },
  { id: 'montserrat-bold', family: 'Montserrat', weight: 700, label: 'Montserrat Bold', group: 'Bold' },
  { id: 'poppins-bold', family: 'Poppins', weight: 700, label: 'Poppins Bold', group: 'Bold' },
];
export const FONT_BY_ID = Object.fromEntries(FONTS.map(f => [f.id, f]));
export const EMOJI_FONT = { id: 'emoji', family: 'Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji', weight: 400, label: 'Emoji' };

// Pale, pastel and a couple of anchors. Any hex works too.
export const COLORS = [
  { id: 'cream', hex: '#F4EBDB', label: 'Cream' },
  { id: 'pink', hex: '#F6D5D8', label: 'Blush' },
  { id: 'rose', hex: '#F2B8C6', label: 'Rose' },
  { id: 'peach', hex: '#F8D2BE', label: 'Peach' },
  { id: 'butter', hex: '#F7EBAF', label: 'Butter' },
  { id: 'pistachio', hex: '#DFEBB9', label: 'Pistachio' },
  { id: 'mint', hex: '#C9EEDC', label: 'Mint' },
  { id: 'sage', hex: '#CFDDC4', label: 'Sage' },
  { id: 'sky', hex: '#CDE6F6', label: 'Baby blue' },
  { id: 'periwinkle', hex: '#C3CFF5', label: 'Periwinkle' },
  { id: 'lavender', hex: '#D2C8F2', label: 'Lavender' },
  { id: 'lilac', hex: '#E3D0F2', label: 'Lilac' },
  { id: 'white', hex: '#FFFFFF', label: 'White' },
  { id: 'ink', hex: '#27221F', label: 'Ink' },
];
const COLOR_BY_ID = Object.fromEntries(COLORS.map(c => [c.id, c]));
const HEX = /^#[0-9a-f]{6}$/i;
export const colorHex = c => COLOR_BY_ID[c]?.hex || (HEX.test(c || '') ? c : COLOR_BY_ID.cream.hex);
export const colorLabel = c => COLOR_BY_ID[c]?.label || (HEX.test(c || '') ? c.toUpperCase() : 'Cream');

// dark ink on pale colours, white on dark ones
export function inkOn(hex) {
  const h = colorHex(hex);
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6 ? '#27221F' : '#FFFFFF';
}

export const CASES = { lower: 'lowercase', asis: 'As typed', upper: 'UPPER' };
export const WRAPS = { short: '2–4 words', natural: 'Up to 6', asis: 'My breaks' };
export const STYLES = { plain: 'Plain', shadow: 'Soft shadow', pill: 'Tab' };

export const LOOKS = {
  diary: {
    label: 'Diary', note: 'Warm flash, thin cream lowercase. The original system.',
    grade: 'warmFlash', amount: 0.85, font: 'raleway', titleFont: 'instrument', color: 'cream',
    case: 'lower', wrap: 'short', style: 'plain', size: 1, emoji: ['✨'],
  },
  sorbet: {
    label: 'Sorbet', note: 'Pastel wash, lifted shadows, lilac words.',
    grade: 'pastel', amount: 0.9, font: 'nunito', titleFont: 'cormorant-italic', color: 'lilac',
    case: 'lower', wrap: 'short', style: 'plain', size: 1, emoji: ['🫧', '🩵'],
  },
  dreamy: {
    label: 'Dreamy', note: 'Lavender haze and glow, soft italic words.',
    grade: 'dreamy', amount: 0.85, font: 'instrument-italic', titleFont: 'instrument-italic', color: 'pink',
    case: 'lower', wrap: 'natural', style: 'shadow', size: 1.15, emoji: ['🦋', '✨'],
  },
  cloud: {
    label: 'Cloud', note: 'Cool mint and baby blue, airy and light.',
    grade: 'mint', amount: 0.85, font: 'josefin', titleFont: 'playfair-italic', color: 'sky',
    case: 'lower', wrap: 'short', style: 'plain', size: 1, emoji: ['☁️', '🩵'],
  },
  scrapbook: {
    label: 'Scrapbook', note: 'Peachy grade, handwritten notes on pastel tabs.',
    grade: 'peach', amount: 0.8, font: 'caveat', titleFont: 'caveat', color: 'butter',
    case: 'asis', wrap: 'natural', style: 'pill', size: 1, emoji: ['🍓', '🎀'],
  },
  film: {
    label: 'Film', note: 'Faded greens, warm highlights, typed words.',
    grade: 'film', amount: 0.9, font: 'dm-mono', titleFont: 'cormorant', color: 'butter',
    case: 'lower', wrap: 'natural', style: 'plain', size: 0.95, emoji: ['🎞️'],
  },
  postcard: {
    label: 'Postcard', note: 'Teal-pink trip grade, white italic serif.',
    grade: 'sunBleached', amount: 0.85, font: 'playfair-italic', titleFont: 'playfair-italic', color: 'white',
    case: 'lower', wrap: 'natural', style: 'shadow', size: 1.1, emoji: ['🌴', '🩵'],
  },
  editorial: {
    label: 'Editorial', note: 'Clean grade, big serif, sentence case.',
    grade: 'clean', amount: 0.8, font: 'instrument', titleFont: 'instrument', color: 'white',
    case: 'asis', wrap: 'natural', style: 'plain', size: 1.3, emoji: [],
  },
};

export function lookOf(id, saved = []) {
  return LOOKS[id] || saved.find(l => l.id === id) || null;
}

// Put a look onto a post. Only what the look defines changes.
export function applyLook(post, id, look) {
  if (!look) return post;
  post.look = id;
  if (look.grade) post.grade = { preset: look.grade, amount: look.amount ?? post.grade?.amount ?? 0.85 };
  const t = post.type || (post.type = {});
  for (const k of ['font', 'titleFont', 'color', 'case', 'wrap', 'style', 'size']) if (look[k] != null) t[k] = look[k];
  if (look.emoji?.length) post.caption.emoji = look.emoji.slice(0, 2);
  return post;
}

// What a post looks like right now, ready to save as a look of your own.
export function lookFromPost(post, label) {
  const t = post.type || {};
  return {
    id: 'my-' + Math.random().toString(36).slice(2, 9),
    label: String(label || 'my look').slice(0, 40),
    note: 'Saved from ' + (post.title || 'a post'),
    grade: post.grade?.preset, amount: post.grade?.amount,
    font: t.font, titleFont: t.titleFont, color: t.color, case: t.case || 'lower', wrap: t.wrap || 'short', style: t.style || 'plain', size: t.size || 1,
    emoji: (post.caption?.emoji || []).slice(0, 2),
    createdAt: Date.now(),
  };
}
