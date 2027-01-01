// Copies the pixel art out of the design's source component into
// src/components/pixel/art/, so no path is ever typed by hand:
//
//   node scripts/pixel-art.mjs <path to SiteApp.dc.html>
//
// The design file isn't in the repo; run this again when the design changes.
import { readFileSync, writeFileSync } from 'node:fs'

const source = readFileSync(process.argv[2], 'utf8')

/** The JSON literal the design assigns to `name`, e.g. `PX.course = {...}`. */
function constant(name) {
  const line = source.split('\n').find((l) => l.startsWith(`${name} = `))
  if (!line) throw new Error(`The design has no "${name}"`)
  return JSON.parse(line.slice(name.length + 3).replace(/;\s*$/, ''))
}

// Pictures whose dark details sit outside the body, so they follow the text colour.
const loose = JSON.parse(source.match(/const LOOSE = (\[.*?\]);/)[1].replaceAll("'", '"'))

const EMPTY = 'M0 0'
// The design's one-letter layers, as the app names them.
const LAYERS = { G: 'body', g: 'shade', W: 'white', K: 'dark', m: 'mark' }
/** One picture as source: its layers, without the ones the design leaves empty. */
function art(layers, extra = {}) {
  const kept = Object.entries({ ...layers, ...extra })
    .filter(([, v]) => v !== EMPTY)
    .map(([k, v]) => [LAYERS[k] ?? k, v])
  return `{ ${kept.map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : v}`).join(', ')} }`
}

const key = (k) => (/^\w+$/.test(k) ? k : `'${k}'`)
const record = (entries, indent = '  ') => entries.map(([k, v]) => `${indent}${key(k)}: ${v},\n`).join('')

function write(file, body) {
  const head = "// Copied from the design by scripts/pixel-art.mjs. Don't edit by hand.\nimport type { Art } from '../PixelArt'\n\n"
  writeFileSync(new URL(`../src/components/pixel/art/${file}.ts`, import.meta.url), head + body)
}

const PX = constant('const PX')
const course = constant('PX.course')
const pic = constant('PX.pic')
const peek = constant('PX.peek')

// The design keys its animals by subject; the app names them.
const ANIMALS = { dist: 'rabbit', db: 'elephant', comp: 'crocodile', crypto: 'owl', ml: 'parrot', prob: 'cat' }
const animals = Object.entries(ANIMALS).map(([id, name]) => [name, art(PX.animal[id])])
write('animals', `export const ANIMALS = {\n${record([...animals, ['frog', art(peek.frog.front)]])}} satisfies Record<string, Art>\n`)

const faces = (host) =>
  `{\n${record(Object.entries(peek[host]).map(([face, layers]) => [face, art(layers)]), '    ')}  }`
const paw = [...source.matchAll(/<svg[^>]*viewBox="0 0 5 3".*?<\/svg>/g)][0][0]
const [G, g] = [...paw.matchAll(/ d="([^"]+)"/g)].map((m) => m[1])
write(
  'peeking',
  `/** The animals that look over a card, by where they look. \`shut\` covers its eyes; \`peek\` opens one. */\n` +
    `export const PEEKING = {\n${record([['rabbit', faces('dist')], ['frog', faces('frog')]])}} satisfies Record<string, Record<string, Art>>\n\n` +
    `export const PAW: Art = ${art({ G, g }, { view: '0 0 5 3' })}\n`,
)

const list = (entries) => record(Object.entries(entries).map(([k, v]) => [k, art(v, loose.includes(k) ? { loose: true } : {})]))
write('courses', `/** Each course's picture, by course id. */\nexport const COURSE_PICTURES = {\n${list(course)}} satisfies Record<string, Art>\n`)
write(
  'pictures',
  `/** Pictures for a course's chapters, with \`bag\` (what to bring) and \`bomb\` (what you'll break). */\n` +
    `export const PICTURES = {\n${list(pic)}} satisfies Record<string, Art>\n`,
)

const icon = (name) => `export const ${name.toUpperCase()}: Art = ${art({ ink: constant(`PX.${name}`) }, { view: '0 0 12 12' })}\n`
write('icons', icon('moon') + icon('sun'))
