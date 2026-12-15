
import { _electron as electron } from 'playwright-core'
import { existsSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import AdmZip from 'adm-zip'
const root = 'Z:/repos/film-diary'
const ud = join(root, '.tmp-lb-userdata')
const outZip = join(root, '.tmp-lb-out.zip')
rmSync(outZip, { force: true })

// 1) экспорт Letterboxd из уже импортированного профиля
let app = await electron.launch({ args: ['.'], cwd: root, env: { ...process.env, KD_USER_DATA: ud, NODE_ENV: 'production' } })
let page = await app.firstWindow()
await page.waitForLoadState('domcontentloaded')
await page.waitForTimeout(700)
await app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }) }, outZip)
const res = await page.evaluate(() => window.api.exporter.run('letterboxd', { type: 'all' }))
console.log('export result:', JSON.stringify(res), 'exists:', existsSync(outZip), 'size:', existsSync(outZip) ? statSync(outZip).size : 0)
await app.close()

if (existsSync(outZip)) {
  const zip = new AdmZip(outZip)
  const names = zip.getEntries().filter(e => !e.isDirectory).map(e => e.entryName)
  console.log('zip entries:', names.length, names.slice(0, 8).join(', '), '... lists:', names.filter(n => n.startsWith('lists/')).length)
  console.log('diary head:', zip.getEntry('diary.csv').getData().toString('utf8').split('\n').slice(0, 3).join(' | '))
  console.log('reviews rows:', zip.getEntry('reviews.csv').getData().toString('utf8').split('\n').length - 2)

  // 2) импорт этого ZIP в чистый профиль
  const ud2 = join(root, '.tmp-lb-userdata2')
  rmSync(ud2, { recursive: true, force: true })
  app = await electron.launch({ args: ['.'], cwd: root, env: { ...process.env, KD_USER_DATA: ud2, NODE_ENV: 'production' } })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await page.waitForTimeout(700)
  await app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, outZip)
  const report = await page.evaluate(() => window.api.importer.run())
  console.log('roundtrip report:', JSON.stringify(report))
  const stats = await page.evaluate(() => window.api.stats.get('1970-01-01', new Date().toISOString().slice(0, 10)))
  console.log('roundtrip statusCounts:', JSON.stringify(stats.statusCounts), 'entries:', stats.totals.entries, 'rewatches:', stats.totals.rewatches)
  await app.close()
}
