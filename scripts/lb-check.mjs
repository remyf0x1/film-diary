
import { _electron as electron } from 'playwright-core'
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
const root = 'Z:/repos/film-diary'
const ud = join(root, '.tmp-lb-userdata')
rmSync(ud, { recursive: true, force: true })
const app = await electron.launch({ args: ['.'], cwd: root, env: { ...process.env, KD_USER_DATA: ud, NODE_ENV: 'production' } })
const page = await app.firstWindow()
const errs = []
page.on('pageerror', e => errs.push('pageerror: ' + e.message))
page.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()))
await page.waitForLoadState('domcontentloaded')
await page.waitForTimeout(800)

const zipPath = join(root, '.tmp-lb/letterboxd.zip')
await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, zipPath)
const report = await page.evaluate(() => window.api.importer.run())
console.log('REPORT', JSON.stringify(report))

const cards = await page.evaluate(() => window.api.titles.list({}, { key: 'added', dir: 'desc' }))
console.log('titles in library:', cards.length)
const lists = await page.evaluate(() => window.api.lists.all())
console.log('lists:', lists.map(l => `${l.name}(${l.count}${l.kind === 'watchlist' ? ',wl' : ''})`).join(' | '))

const babylon = cards.find(c => c.titleLocalized === 'Babylon')
if (babylon) {
  const d = await page.evaluate((id) => window.api.titles.get(id), babylon.id)
  console.log('Babylon:', d.rating, d.entries.map(e => `${e.watchedOn} r=${e.rating} review=${e.reviewMd.slice(0, 50)}`).join(' || '))
} else console.log('Babylon NOT FOUND')

const diaryFilm = cards.find(c => c.entryCount > 1)
if (diaryFilm) console.log('multi-entry film:', diaryFilm.titleLocalized, diaryFilm.entryCount, diaryFilm.rating)

const stats = await page.evaluate(() => window.api.stats.get('1970-01-01', new Date().toISOString().slice(0,10)))
console.log('stats totals:', JSON.stringify(stats.totals))
console.log('statusCounts:', JSON.stringify(stats.statusCounts))
console.log('years sample:', cards.slice(0, 5).map(c => `${c.titleLocalized} (${c.year})`).join('; '))

// auto-export files
await page.waitForTimeout(1500)
const dir = join(ud, 'exports')
console.log('exports dir:', existsSync(dir) ? readdirSync(dir).join(', ') : 'MISSING')
if (existsSync(join(dir, 'Кинодневник.txt'))) {
  const txt = readFileSync(join(dir, 'Кинодневник.txt'), 'utf8')
  console.log('txt head:\n' + txt.split('\n').slice(0, 8).join('\n'))
  console.log('txt sections:', ['ПРОСМОТРЕНО', 'ХОЧУ ПОСМОТРЕТЬ', 'УДАЛЕНО', 'СМОТРЮ'].map(s => s + ':' + txt.includes(s)).join(' '))
}
console.log('exports errors:', errs.length ? errs.join('\n') : 'none')
await app.close()
