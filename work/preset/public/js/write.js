// Words from your title and your photos. Nothing leaves this computer:
// lines are written from what the on-device detector saw in each photo
// (people, coffee, cake, a dog), when it was taken, its colours, and the
// title or cover words you gave the post. Same voice as the captions:
// lowercase fragments, warm, a little funny, never trying too hard.
import { roleOf, timeOf, timeOfDay } from './curate.js';
import { SYSTEM } from './system.js';

/* seeded randomness, so Shuffle gives a new set and undo gives the old one */
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* reading the title ------------------------------------------------------ */

const STOP = new Set(`a an the and or but of in on at to for from with without my our your their his her me i we us you this that these those is are was were be been being it its it's by as about into over after before just some all any more most very really so too still again back got get gets made make did do does go went going have had has through what how why when where who which im i'm ur u not no yes ok okay
liked loved like likes love loves enjoyed done doing making tried try learned learnt saw seen found kept wanted needed want need felt took ate`.split(/\s+/));
const GENERIC = new Set(`favourite favourites favorite favorites fave faves best top highlights things thing stuff little small day days notes note reminders reminder diary dump photos pics pictures life lately recently moments bits list friendly gentle week weekend month year time part vol volume edition random camera roll`.split(/\s+/));
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const SEASONS = { winter: [11, 0, 1], spring: [2, 3, 4], summer: [5, 6, 7], autumn: [8, 9, 10] };
const PLACES = new Set(`paris london rome milan venice florence italy tokyo kyoto osaka japan seoul nyc york brooklyn la miami chicago austin sf mumbai bombay delhi goa jaipur bangalore india bali lisbon porto portugal barcelona madrid spain greece athens santorini amsterdam berlin copenhagen prague vienna budapest mexico tulum cdmx dubai toronto montreal iceland maldives thailand bangkok vietnam hanoi france nice provence amalfi positano capri sicily hawaii london scotland ireland dublin istanbul morocco marrakech cairo singapore hongkong taipei sydney melbourne`.split(/\s+/));

const VIBES = {
  trip: /\b(trip|travel|travell?ing|vacation|holiday|getaway|abroad|road ?trip|flight|island|beach|coast|tour|exploring|city break|ooo|out of office|postcards?)\b/,
  celebrate: /\b(birthday|bday|wedding|party|anniversary|diwali|christmas|xmas|nye|new year|holi|eid|graduation|grad|shower|celebrat\w*|cheers|festival|engaged|engagement)\b/,
  food: /\b(eats|food|foodie|cafe|caf[eé]s|coffee|brunch|dinner|lunch|breakfast|bakery|bakeries|menu|tasting|matcha|pasta|pizza|dessert|sweets|cooking|cooked)\b/,
  friends: /\b(friends?|girls|besties|bestie|crew|gang|squad|sisters?|family|mom|mum|roommates?|love|date night|date|us two|my people)\b/,
  reminders: /\b(reminders?|things that|things to|lessons|rules|tips|ways to|habits|permission|it'?s okay|its ok|notes to self|note to self|list of)\b/,
  faves: /\b(liked|loved|enjoyed|favou?rites?|faves?|highlights?|best bits|best parts|good bits|best of|recap|wrapped|this week|this month|week in|month in|top \d+|top (three|five|ten))\b/,
  self: /\b(me|solo|alone|reset|spark|healing|slow|soft|quiet|sunday|lately|recently|romanticis\w*|main character|self care|selfcare)\b/,
};

export function topicOf(post) {
  const cover = (post.cover?.style !== 'none' && post.cover?.text?.trim()) || '';
  const title = (post.title || '').trim();
  const defaultish = /^(untitled|[a-z]{3} \d{1,2}( – [a-z]{3} \d{1,2})?)$/i.test(title);
  const raw = cover || (defaultish ? '' : title);
  if (!raw) return null;
  const phrase = raw.toLocaleLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '').trim();
  const words = phrase.replace(/[^\p{L}\p{N}'\s]/gu, ' ').split(/\s+/).filter(Boolean);
  const content = words.filter(w => !STOP.has(w) && !GENERIC.has(w));
  const place = words.find(w => PLACES.has(w)) || (/new york/.test(phrase) ? 'new york' : null);
  const month = words.find(w => MONTHS.includes(w)) || null;
  const season = words.find(w => w in SEASONS || w === 'fall') ? (words.includes('fall') ? 'autumn' : words.find(w => w in SEASONS)) : null;
  let vibe = Object.keys(VIBES).find(k => VIBES[k].test(phrase)) || null;
  if (!vibe && place) vibe = 'trip';
  if (!vibe && (month || season)) vibe = 'season';
  const key = place || content.find(w => !MONTHS.includes(w) && !(w in SEASONS)) || month || season || null;
  return { phrase, key, place, month, season, vibe };
}

/* reading a photo --------------------------------------------------------- */

const PLURAL = { donut: 'donuts', 'hot dog': 'hot dogs', sandwich: 'sandwiches', banana: 'bananas', apple: 'apples', orange: 'oranges', carrot: 'carrots' };
function factsOf(item, post) {
  const a = item?.analysis || {};
  const labels = (a.objects || []).filter(o => o.score >= 0.35).sort((x, y) => y.area - x.area).map(o => o.label);
  const t = item?.createTime ? new Date(item.createTime) : null;
  const tod = timeOfDay(item?.createTime);
  return {
    role: roleOf(item),
    labels: [...new Set(labels)],
    people: (a.objects || []).filter(o => o.label === 'person' && o.score >= 0.35).length,
    tod,
    todWord: { morning: 'morning', day: 'afternoon', evening: 'evening', night: 'night' }[tod] || null,
    day: t ? t.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase() : null,
    month: t ? MONTHS[t.getMonth()] : null,
    season: t ? Object.keys(SEASONS).find(k => SEASONS[k].includes(t.getMonth())) : null,
    sky: (a.sky || 0) > 0.25, green: (a.green || 0) > 0.25, blue: (a.blue || 0) > 0.2,
    dark: (a.brightness ?? 0.5) < 0.3, warm: (a.warmth || 0) > 0.08,
    landscape: !!a.landscape,
  };
}

/* the banks ----------------------------------------------------------------
 * {k} key word from the title, {t} the whole title, {place}, {tod} time of
 * day, {day} weekday, {month}, {season}, {food}, {thing} what's in frame.
 * A template whose token has no value is skipped. */

const ROLE = {
  person: ['main character for a minute', 'caught mid laugh', 'u had to be there', 'outfit check, passed', 'my favourite person in this light', 'she said take another one', 'no thoughts, just this', 'the face of someone with no plans', 'a candid, allegedly', 'blurry but it counts', 'look at us go', 'in my element', 'proof we were there'],
  place: ['the view from here', 'walked until it got pretty', 'somewhere between plans', 'took the long way', 'this street, again', 'could live here', 'the walk back', 'stood here for a while', 'nowhere to be', 'a quiet corner', 'the scenic route', 'and then the sky did this'],
  detail: ['small things', 'the little details', 'noticed this', 'kept this one for me', 'tiny joys', 'a pocket-sized moment', 'the kind of thing u miss', 'details i didn’t want to forget', 'evidence of a good day', 'for the archive', 'this, specifically'],
  food: ['first bite', 'ordered too much, no regrets', 'the table after', 'dessert was the plan', 'a meal worth the wait', 'shared, mostly', 'ate well', 'came for the food, stayed for the food', 'second helpings', 'still thinking about this'],
};

const OBJ = {
  cup: ['coffee first', 'coffee count: 2', 'a slow coffee', 'refill, please'],
  'wine glass': ['one more glass', 'a toast to us', 'cheers to that', 'wine o’clock, technically'],
  bottle: ['bring a bottle', 'one for the table'],
  cake: ['someone said cake', 'cake for no reason', 'a slice of something'],
  donut: ['donuts > plans', 'a donut stop'],
  pizza: ['pizza for dinner, again', 'a slice and a sit'],
  sandwich: ['the sandwich that fixed everything'],
  'hot dog': ['hot dog, no regrets'],
  banana: ['market haul'], apple: ['market haul', 'an apple a day, apparently'], orange: ['citrus season'],
  broccoli: ['ate something green'], carrot: ['farmers’ market finds'],
  bowl: ['a good bowl', 'comfort in a bowl'],
  'dining table': ['the table after', 'a long table, good people'],
  dog: ['met a dog. day made', 'the real main character', 'dog spotted, day improved'],
  cat: ['a cat chose me', 'cat tax'],
  bird: ['made a friend'],
  horse: ['casual horse sighting'],
  book: ['the book i’m not finishing', 'reading (a bit)', 'a chapter and a coffee'],
  laptop: ['pretend work', 'answering emails, cutely'],
  'cell phone': ['took a picture of a picture', 'screen time, the good kind'],
  car: ['back seat views', 'the drive there'],
  bicycle: ['on two wheels', 'bike rides and no plans'],
  boat: ['on the water', 'boat day'],
  bench: ['sat here a while', 'a bench and a breather'],
  umbrella: ['rain plans', 'it rained. we went anyway'],
  'potted plant': ['plant parent', 'green things'],
  vase: ['flowers for no reason', 'bought myself flowers'],
  handbag: ['what’s in my bag'], backpack: ['packed light, kind of'], suitcase: ['packed, unpacked, repeat', 'carry-on only'],
  clock: ['lost track of time'],
  'teddy bear': ['a soft little souvenir'],
  surfboard: ['salt water hair'],
  kite: ['windy, in a good way'],
  train: ['window seat'],
  airplane: ['window seat', 'up in the air'],
  'traffic light': ['city lights'],
  couch: ['couch rot (complimentary)'],
  bed: ['slept in, on purpose'],
  tv: ['movie night'],
};

const TOD = {
  morning: ['slow morning', 'first light', 'before the day started', 'early, for once'],
  day: ['afternoon, unplanned', 'midday sun', 'a long lunch kind of day'],
  evening: ['golden hour did the work', 'the walk back', 'evening light', 'sunset, as promised'],
  night: ['after dark', 'late night, good night', 'last stop', 'the night shift'],
};

const LOOKSEE = [
  [f => f.sky && f.role === 'place', ['sky doing too much', 'blue sky, no notes', 'the sky did this']],
  [f => f.green, ['greenery break', 'touched grass', 'all the green']],
  [f => f.blue && !f.sky, ['feeling blue (the good kind)', 'everything was blue']],
  [f => f.dark && f.role !== 'food', ['after dark', 'low light, high spirits']],
];

const VIBE = {
  trip: {
    person: ['{place} looked good on us', 'tourist, unbothered', 'out of office'],
    place: ['lost in {place} (on purpose)', '{place} streets', 'postcard from {place}', 'could get used to {place}', 'no map, just vibes'],
    detail: ['souvenirs i didn’t buy', 'little {place} things', 'collecting tiny moments'],
    food: ['ate our way through {place}', 'local, apparently', 'we’re here for the food'],
  },
  celebrate: {
    person: ['another lap around the sun', 'dressed up for it', 'the guest of honour'],
    place: ['the venue', 'where it all happened'],
    detail: ['the little touches', 'party favours'],
    food: ['cake was had', 'a toast, then another', 'the spread'],
  },
  food: {
    person: ['happy and fed', 'one bite in'],
    place: ['our table', 'the spot'],
    detail: ['the menu i didn’t read', 'set the table'],
    food: ['order everything', 'shared plates (mostly mine)', 'the main event'],
  },
  friends: {
    person: ['my favourite people', 'group chat, but irl', 'the usual suspects', 'friends who feel like home'],
    place: ['where we ended up', 'our spot'],
    detail: ['inside jokes, visualised', 'little traditions'],
    food: ['dinner with the girls', 'we ordered for the table'],
  },
  reminders: {
    person: ['call ur friends back', 'laugh at ur own jokes', 'wear the nice outfit', 'take the photo anyway', 'let people love u'],
    place: ['take the long way home', 'go outside, even for a bit', 'look up sometimes', 'leave the house', 'walk it off'],
    detail: ['notice the small stuff', 'buy the flowers', 'keep the receipts (the cute ones)', 'write it down', 'make it pretty for no one'],
    food: ['order dessert first', 'eat the good bread', 'drink the water', 'make the fancy coffee at home', 'share ur fries'],
  },
  faves: {
    person: ['made the list', 'a highlight, obviously', 'my favourite person in this light', 'would do again', 'top of the list'],
    place: ['the best part of {day}', 'a favourite corner', 'would go back tomorrow', 'this view, specifically', 'made the list, easily'],
    detail: ['a small favourite', 'this made my week', 'no notes', 'tiny joys, ranked', 'the little things, again'],
    food: ['10/10, would eat again', 'best bite of the week', 'still thinking about this', 'the highlight, honestly'],
  },
  self: {
    person: ['romanticising my own life again', 'a date with myself', 'soft era', 'just me, being me'],
    place: ['a quiet corner of the world', 'nowhere to be'],
    detail: ['small rituals', 'the little things that fix me'],
    food: ['treat urself (i did)', 'lunch for one'],
  },
  season: {
    person: ['{season} fits', '{month} me'],
    place: ['{season} light', '{month} skies'],
    detail: ['{season} things', 'little {month} details'],
    food: ['cold hands, warm coffee', '{season} menu'],
  },
};

const KEYED_PLACE = ['{place}, in pieces', 'more {place} please', 'notes from {place}', 'a little {place} romance', 'still on {place} time', 'proof i was in {place}'];
const KEYED = ['{k}, in pieces', 'more {k} please', 'a little {k} romance'];

/* writing ----------------------------------------------------------------- */

// a whole title only reads well inside a template when it's short
const short = p => (p && p.split(/\s+/).length <= 3 ? p : null);

function fill(tpl, v) {
  let ok = true;
  const out = tpl.replace(/\{(\w+)\}/g, (_, k) => { const x = v[k]; if (!x) ok = false; return x || ''; });
  return ok ? out.replace(/\s+/g, ' ').trim() : null;
}

function candidates(f, topic) {
  const c = [];
  const add = (list, w, own = false) => list.forEach(t => c.push({ t, w, own }));
  for (const l of f.labels) if (OBJ[l]) add(OBJ[l], l === f.labels[0] ? 4 : 2);
  const vibe = topic?.vibe && VIBE[topic.vibe];
  if (vibe?.[f.role]) add(vibe[f.role], { reminders: 14, faves: 10 }[topic.vibe] || 6, true);
  add(ROLE[f.role] || ROLE.detail, 1.2);
  if (f.tod) add(TOD[f.tod], 0.9);
  for (const [test, list] of LOOKSEE) if (test(f)) add(list, 0.8);
  if (topic?.place) add(KEYED_PLACE, 0.9, true);
  else if (topic?.key && !['reminders', 'faves', 'celebrate', 'friends'].includes(topic.vibe)) add(KEYED, 0.6);
  return c;
}

const opener = s => s.split(' ')[0];

// one line for one photo
// focus: only lines in the title's own voice, if there are any left
export function lineFor(item, post, { r = Math.random, used = new Set(), prev = '', topic = topicOf(post), focus = false } = {}) {
  const f = factsOf(item, post);
  const v = {
    k: topic?.key, t: short(topic?.phrase), place: topic?.place || (topic?.vibe === 'trip' ? topic?.key : null),
    tod: f.todWord, day: f.day, month: topic?.month || f.month, season: topic?.season || f.season,
    food: PLURAL[f.labels.find(l => PLURAL[l])] || null, thing: f.labels.find(l => l !== 'person') || null,
  };
  const options = candidates(f, topic)
    .map(o => ({ ...o, s: fill(o.t, v) }))
    .filter(o => o.s && !used.has(o.s) && (!prev || opener(o.s) !== opener(prev)));
  if (!options.length) return (ROLE[f.role] || ROLE.detail).find(s => !used.has(s)) || 'a good one';
  if (focus && options.some(o => o.own)) options.splice(0, options.length, ...options.filter(o => o.own));
  const total = options.reduce((a, o) => a + o.w, 0);
  let x = r() * total;
  for (const o of options) { x -= o.w; if (x <= 0) return o.s; }
  return options[options.length - 1].s;
}

// Empty slides that writing as you go would fill (not ones you cleared yourself)
export function emptySlots(post, where = 'text') {
  return post.slides.filter((s, i) => i > 0 && !(s[where] || '').trim() && s.gen?.[where] !== false).length;
}

// Lines for every slide after the cover. Keeps whatever you typed; only
// empty slides, and ones Preset wrote before, get new words.
// where: 'text' (on the slide) or 'frag' (the slide-by-slide caption)
// auto: writing as you go, so a slide you emptied yourself stays empty
export function writeSlides(post, byId, { where = 'text', seed = 1, all = false, auto = false } = {}) {
  const topic = topicOf(post);
  const r = rng(hashStr(post.id + ':' + where + ':' + seed));
  const used = new Set(post.slides.map(s => (s.gen?.[where] ? '' : s[where] || '').trim()).filter(Boolean));
  let prev = '';
  let n = 0;
  post.slides.forEach((s, i) => {
    if (i === 0) return;
    const mine = (s[where] || '').trim() && !s.gen?.[where];
    if (mine && !all) { prev = s[where]; return; }
    if (auto && s.gen?.[where] === false) return;
    // every other slide speaks in the title's voice, so the title carries through
    const line = lineFor(byId[s.photo], post, { r, used, prev, topic, focus: n % 2 === 0 });
    used.add(line);
    prev = line;
    s[where] = line;
    s.gen = { ...(s.gen || {}), [where]: true };
    n++;
  });
  return n;
}

// Ideas for a cover line, from the photos when there's no title yet.
export function coverIdeas(post, byId, seed = 1) {
  const topic = topicOf(post);
  const items = post.slides.map(s => byId[s.photo]).filter(Boolean);
  const t = items.map(timeOf).filter(Boolean).sort((a, b) => a - b);
  const month = t.length ? MONTHS[new Date(t[0]).getMonth()] : null;
  const day = t.length ? new Date(t[0]).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase() : null;
  const tods = [...new Set(items.map(i => timeOfDay(i.createTime)).filter(Boolean))];
  const v = { k: topic?.key, t: short(topic?.phrase), month, day, first: tods[0] === 'day' ? 'afternoon' : tods[0], last: tods.at(-1) === 'day' ? 'afternoon' : tods.at(-1) };
  const pool = [
    'a {month} diary', 'notes from {month}', 'a {day} kind of day', 'lately', 'stills from {k}', '{first} to {last}',
    'a little dump', 'proof i left the house', 'things i liked this week', 'soft days', 'the good bits', 'keep adding to the list',
    '{k}, in pieces', 'more {k} please', 'a {k} diary',
  ];
  const r = rng(hashStr(post.id + ':cover:' + seed));
  return pool.map(p => fill(p, v)).filter(Boolean).filter(s => !/^(\w+) to \1$/.test(s))
    .map(s => ({ s, k: r() })).sort((a, b) => a.k - b.k).map(x => x.s).slice(0, 6);
}

/* captions ------------------------------------------------------------------ */

const ONE = {
  any: ['proof i left the house', 'keep adding to the list', 'stills from {t}', '{t}, in pieces', 'it was a good one', 'my camera roll, curated', 'a little {k} dump', 'notes to self', 'lately', 'the good bits', 'a {month} diary', 'soft launch of my {month}'],
  trip: ['{place} looked good on us', '{place}, i’ll be back', 'postcards from {place}', 'ate, walked, repeat', 'out of office', 'i left my heart in {place} (and my sunglasses)'],
  celebrate: ['another lap around the sun', 'cake was had', 'we dressed up for this', 'cheers to that', 'best night, no notes'],
  food: ['a tasting menu of my week', 'ate well, slept well', 'eating my way through {month}', 'the food was the plan'],
  friends: ['my favourite people, my favourite place', 'group chat, but irl', 'friends who feel like home', 'the usual suspects'],
  reminders: ['friendly reminders', 'things that got me through {month}', 'notes for a softer week', 'saving this for a bad day', 'gentle reminders, for u and me'],
  faves: ['a few favourites', 'the highlights, in no order', 'things that made the list', 'my {month} favourites', 'the good bits, saved', 'top moments, no notes'],
  self: ['romanticising my own life again', 'slow days are good days', 'a date with myself', 'soft era, continued'],
  season: ['{season} things', '{month} was kind', '{season}, softly', 'a {season} diary'],
};
const OPEN = {
  any: ['a day of small things', 'how it went', 'in order:', 'a few favourites'],
  reminders: ['friendly reminders', 'a list, for later', 'things i keep coming back to'],
  trip: ['{place}, in order', 'the itinerary, roughly', 'day by day'],
  celebrate: ['the night, in parts', 'how we celebrated'],
  faves: ['in no order:', 'the highlights:', 'a few favourites:', 'made the list:'],
};
const EMOJI = { trip: ['🌴', '🩵'], celebrate: ['🥂', '🎀'], food: ['🍓', '🍝'], friends: ['🥰', '🫶'], reminders: ['🤍', '✨'], faves: ['🤍', '🍒'], self: ['🫧', '✨'], season: ['🍂'], any: ['✨'] };
const SEASON_EMOJI = { autumn: '🍂', winter: '❄️', spring: '🌷', summer: '☀️' };

// A few whole captions to choose from: one-liners and slide-by-slide.
export function captionIdeas(post, byId, seed = 1) {
  const topic = topicOf(post) || {};
  const items = post.slides.map(s => byId[s.photo]).filter(Boolean);
  const t = items.map(timeOf).filter(Boolean).sort((a, b) => a - b);
  const month = topic.month || (t.length ? MONTHS[new Date(t[0]).getMonth()] : null);
  const season = topic.season || (t.length ? Object.keys(SEASONS).find(k => SEASONS[k].includes(new Date(t[0]).getMonth())) : null);
  const v = { k: topic.key, t: short(topic.phrase), place: topic.place || (topic.vibe === 'trip' ? topic.key : null), month, season };
  const r = rng(hashStr(post.id + ':cap:' + seed));
  const vibe = topic.vibe || 'any';
  const shuffle = list => list.map(s => ({ s, k: r() })).sort((a, b) => a.k - b.k).map(x => x.s);
  const lines = shuffle([...(ONE[vibe] || []), ...(vibe === 'any' ? [] : ONE.any.slice(0, 6))].map(p => fill(p, v)).filter(Boolean));
  const em = topic.vibe === 'season' && SEASON_EMOJI[season] ? [SEASON_EMOJI[season]] : EMOJI[vibe] || EMOJI.any;
  const signoffs = SYSTEM.caption.signoffs;
  const ideas = lines.slice(0, 3).map((line, i) => ({ mode: 'oneliner', line, emoji: [em[i % em.length]], signoff: '' }));
  const opens = shuffle([...(OPEN[vibe] || []), ...OPEN.any].map(p => fill(p, v)).filter(Boolean));
  ideas.push({ mode: 'list', line: opens[0] || '', emoji: em.slice(0, 1), signoff: signoffs[Math.floor(r() * signoffs.length)] });
  return ideas;
}
