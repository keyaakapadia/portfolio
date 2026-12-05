# Preset

Turn your own photos into Instagram carousels. It starts from one system, **Diary** (warm flash, one thin lowercase font, a day told morning to night, a caption that barely tries), and lets you go anywhere from there: pastel looks, more faces and colours, things you add and it places, lines written from your title, and other ways to curate.

Everything runs on your computer. Each person signs in with their own Google account and picks photos in Google's own picker; Preset saves those photos to this folder and nowhere else.

## Run it

```bash
npm install      # fonts (10 families), the on-device detector, and its model (~7 MB, once)
npm start        # → http://localhost:5178
```

Node 20 or newer. No build step.

Or, in Finder, double-click **Open Preset.command** in this folder: it installs on first run, starts Preset and opens it in your browser. Keep its Terminal window open while you use Preset; close it to stop.

## Connect Google Photos (once)

Google requires every app that reads Photos to have its own OAuth client. The app walks you through it at **/#/setup**; in short:

1. [Google Cloud Console](https://console.cloud.google.com/projectcreate) → new project.
2. APIs & Services → Library → enable **Google Photos Picker API**.
   (The older Library API no longer lets apps read a whole library; the Picker is the supported way since 2025.)
3. Google Auth Platform → audience **External**, publishing status **Testing**. Add every person who will use Preset as a **test user** (up to 100).
4. Clients → Create client → **Desktop app**.
5. Paste the client ID and secret into Preset's setup screen (saved to `data/config.local.json`), or put them in `.env` (see `.env.example`).

Google will say the app isn't verified; for your own testing client that's expected, so choose Continue.

## What's where

| Path | What |
| --- | --- |
| `data/accounts/<person>/` | Each signed-in person: their tokens (`google.json`, mode 600), photo library, posts, saved looks |
| `exports/<person>/<date>-<post>/` | Exported slides `01.jpg…`, `caption.txt`, `post.json` |
| `data/config.local.json` | Your OAuth client, if you pasted it in the app |
| `models/` | On-device object detector (MediaPipe EfficientDet-Lite0) |

`data/`, `exports/`, `models/`, `node_modules/` and `.env` are git-ignored. **Forget me on this computer** in the account menu deletes that person's photos, posts and tokens, and revokes Google access.

## How it works

- **Bringing photos in.** *Pick from Google Photos* opens Google's picker in a new window. Once you press Done, Preset downloads what you picked (photos at up to 2400 px, plus videos) because Google's links expire after an hour. You can also drop JPEG/PNG/WebP files on the page; Preset reads the EXIF date so the day still sorts.
- **Reading photos.** In the browser, on your machine: an on-device detector finds people, food and things (coffee, cake, a dog, a book), and colour/edge heuristics find sky and greenery. That gives a first guess at *person · place · detail · food*, a cover-strength score, a "calm map" of where words can sit, and a fingerprint for spotting near-duplicates. Guesses show a `?`; one click confirms or changes them.
- **Curations.** Five ways to pick and order a post, switchable any time (words and added things stay with their photos):
  - *Day in order*: strongest shot first, then morning to night, alternating person → place → detail → food, one filler landscape.
  - *Best of*: only the strongest shots, in time order.
  - *Colour story*: the photos run as a gradient, colour into colour.
  - *One mood*: keeps the shots that feel like the cover (same light, warmth, colour).
  - *Loose mix*: shuffled like a real dump, never two of a kind in a row. Pick again for a new mix.
- **Looks.** A look is a grade, a face, a colour and a way of setting words. Built in: Diary (the original), Sorbet, Dreamy, Cloud, Scrapbook, Film, Postcard, Editorial. Change any part of it; *Lock in this look* saves your version (to `data/accounts/<person>/looks.json`) so every post can start from it.
- **Grades.** Warm flash, Candlelit, Sun-bleached, Pastel, Dreamy, Mint, Peach, Film, Clean. One per post, applied to every slide.
- **Words.** 14 local faces (thin sans, serifs and italics, handwritten Caveat, DM Mono, bold), 14 pale and pastel colours plus any colour you pick, lowercase / as typed / upper, 2–4 words a line / up to 6 / your own breaks, plain / soft shadow / a pastel tab behind each line. Words are placed where the slide is quiet. *Keep words readable* turns pale words into a deep shade of the same colour (lilac → plum) when they land somewhere bright.
- **Add things.** Under the slide: Text, Title, Date, Place, @ Tag, Emoji, Note. Each one is placed for you in a quiet spot clear of everything else; then click it to edit (face, colour, style, size, tilt), drag it, ⌃-scroll to resize, *Lock in place*, *Find a spot* again, or put it on *Every slide* (a date picks up each photo's own date).
- **Writing from your title.** Name the post or give the cover a line and the rest fills in as you go: a list post gets a short line on each slide, a dump gets its caption (a line per photo, or the one line). Each line comes from the title's voice (a trip, a celebration, favourites, a list of reminders, a season…) and what's in each photo. Change the name and what Preset wrote follows; your own words are never replaced, a line you emptied stays empty, and `⌘Z` takes it back. *Shuffle* gives another set, *Clear written* takes them away, *Fill empty slides* writes on-photo words for a dump too, and *Write as I go* turns it off. All of this runs locally from word banks: no AI service, nothing sent anywhere.
- **Caption.** *Ideas* offers whole captions written the same way: one-liners, or slide-by-slide with a line per photo and a sign-off. Or build it yourself: one-liner or slide-by-slide (fragments, `item @brand` credits, sign-off), any emoji, lowercase on by default. Linted live, with Loosen (slang) and Tidy.
- **Check.** Loose by default: Diary's rules (10–20 slides, morning to night, one filler, lowercase, two emojis) show as suggestions and only real problems count. Turn on *Strict Diary rules* to have them count.
- **Reels.** A plan, not a video editor: slow vlog for a solo day or fast montage for a trip, with shot durations (on the beat for montages), the hook frame, and audio direction.

Keys in the editor: `← →` slides, `⌥← ⌥→` move a slide, hold `B` to see the original, `⌘Z` / `⇧⌘Z`, `Delete` removes the selected thing, `Esc` deselects.

## Security notes

The server listens on 127.0.0.1 only and refuses other Host headers (so other websites can't rebind to it). Every write needs an `X-Preset` header, which no other site can send without a CORS preflight that Preset never grants. OAuth uses PKCE. Photos are served only to the person they belong to.
