// The "Diary" preset: the system Preset was built around, in one place.
// Built from a slide-by-slide read of 106 posts. These are the defaults
// and the checklist, not a cage: looks.js widens the range, and anything
// can be changed per post.
import { FONT_BY_ID } from './looks.js';

export const SYSTEM = {
  name: 'Diary',
  size: { w: 1080, h: 1350 }, // 4:5
  slides: { min: 10, max: 20, ideal: 12 },
  wordsPerLine: { min: 2, max: 4 },

  fonts: {
    // small, thin, lowercase list text. one per carousel, never per slide
    list: [
      { id: 'raleway', family: 'Raleway', weight: 300, label: 'Raleway Light', note: 'closest match' },
      { id: 'josefin', family: 'Josefin Sans', weight: 300, label: 'Josefin Sans Light' },
      { id: 'montserrat', family: 'Montserrat', weight: 300, label: 'Montserrat Light' },
    ],
    // tall condensed serif for a one-word cover title
    title: [
      { id: 'instrument', family: 'Instrument Serif', weight: 400, label: 'Instrument Serif', squeeze: 0.92 },
      { id: 'playfair', family: 'Playfair Display', weight: 400, label: 'Playfair Display', squeeze: 0.8 },
      { id: 'cormorant', family: 'Cormorant Garamond', weight: 500, label: 'Cormorant Garamond', squeeze: 0.84 },
    ],
    // reel hooks only: white, bold, lowercase, soft shadow
    hook: [
      { id: 'montserrat-bold', family: 'Montserrat', weight: 700, label: 'Montserrat Bold' },
      { id: 'poppins-bold', family: 'Poppins', weight: 700, label: 'Poppins Bold' },
    ],
  },

  colors: {
    cream: { hex: '#F4EBDB', label: 'Pale cream' },
    pink: { hex: '#F6D5D8', label: 'Pale pink' },
  },

  themes: {
    everyday: { label: 'Everyday', grade: 'warmFlash', emoji: ['✨'], note: 'warm flash, the base grade' },
    festive: { label: 'Festive', grade: 'candlelit', emoji: ['✨', '🥰'], note: 'candlelit, for nights in and festivals' },
    autumn: { label: 'Autumn', grade: 'candlelit', emoji: ['🍂', '🍃'], note: 'candlelit, warmer' },
    trip: { label: 'Trip', grade: 'sunBleached', emoji: ['🌴', '🩵'], note: 'saturated teal-pink plus flash' },
  },

  // the small set she repeats, by theme
  emoji: {
    max: 2,
    set: [
      { e: '✨', when: 'general' },
      { e: '🩵', when: 'blue-toned dumps' },
      { e: '💙', when: 'blue-toned dumps' },
      { e: '🌴', when: 'travel' },
      { e: '🍂', when: 'autumn' },
      { e: '🍃', when: 'autumn, outdoors' },
      { e: '🍇', when: 'fruit, markets' },
      { e: '🥰', when: 'people, festivals' },
      { e: '🍯', when: 'the sign-off' },
    ],
    // a wider, softer set for when the rules are loose
    more: ['🫧', '🌸', '🌷', '🍓', '🍑', '🍒', '🎀', '🤍', '💗', '🦋', '☁️', '🌙', '☀️', '🫶', '🥂', '🧁', '🍝', '☕', '📍', '🎞️', '❄️', '🌊'],
  },

  roles: {
    person: { label: 'Person', px: 'person' },
    place: { label: 'Place', px: 'place' },
    detail: { label: 'Detail', px: 'detail' },
    food: { label: 'Food', px: 'food' },
  },
  rhythm: ['person', 'place', 'detail', 'food'],

  caption: {
    maxFirstLine: 6,
    signoffs: ['fin🍯', 'fin', 'the end', 'more soon'],
    starters: [
      'trying to make ___ about me',
      'stills from ___',
      'keep adding to the list',
      'friendly ___ reminders',
      'a ___ diary',
      'proof i left the house',
    ],
    slang: [
      [/\bfor real\b/gi, 'fr'],
      [/\breally\b/gi, 'rlly'],
      [/\byou're\b/gi, 'ur'],
      [/\byour\b/gi, 'ur'],
      [/\byou\b/gi, 'u'],
      [/\bthough\b/gi, 'tho'],
      [/\bbecause\b/gi, 'bc'],
    ],
  },

  reel: {
    slow: {
      label: 'Slow vlog',
      when: 'a solo day',
      shot: [3, 6],
      notes: [
        'selfie intro, then wide shots',
        'long handheld real-time takes',
        'hard cuts. no fast-mo, no slow-mo, no zoom',
        'short voiceover at the very start',
        'hook text in the opening seconds, then nothing',
      ],
    },
    fast: {
      label: 'Fast montage',
      when: 'a trip with friends',
      shot: [1, 2],
      notes: [
        '1–2 second shots, hard cuts on the beat',
        'music only, no voiceover',
        'handheld or gimbal',
        'warm saturated cinematic grade',
        'landscape 16:9, letterboxed inside 4:5',
      ],
    },
    audio: [
      'mood-matched every time. there is no signature sound',
      'one licensed indie or pop song per reel, never reused as a brand',
      'or original audio: a friend’s, or your own voiceover',
      'carousels skip trending sounds. music lives on the reels',
    ],
  },
};

export const ROLE_KEYS = Object.keys(SYSTEM.roles);
// any bundled face works anywhere; these fall back to Diary's own
export const listFont = id => FONT_BY_ID[id] || SYSTEM.fonts.list[0];
export const titleFont = id => FONT_BY_ID[id] || SYSTEM.fonts.title[0];
export const hookFont = id => FONT_BY_ID[id] || SYSTEM.fonts.hook[0];
// strict = Diary's rules are checked as rules; loose = they're suggestions
export const emojiMax = post => (post?.strict ? SYSTEM.emoji.max : 4);

export function newPostShape(kind = 'dump', theme = 'everyday') {
  return {
    title: '',
    kind, // 'list' | 'dump' | 'reel'
    theme,
    grade: { preset: SYSTEM.themes[theme].grade, amount: 0.85 },
    look: 'diary',
    curation: 'day',
    strict: false,
    type: { font: 'raleway', color: 'cream', size: 1, titleFont: 'instrument', hookFont: 'montserrat-bold', case: 'lower', wrap: 'short', style: 'plain' },
    cover: { style: kind === 'list' ? 'line' : 'none', text: '' },
    caption: { mode: kind === 'list' ? 'list' : 'oneliner', line: '', credits: [], signoff: kind === 'list' ? '' : '', emoji: [...SYSTEM.themes[theme].emoji.slice(0, 1)], custom: null },
    reel: { mode: 'slow', hook: '', bpm: 120 },
    slides: [],
  };
}
