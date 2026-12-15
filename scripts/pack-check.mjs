
import { _electron as electron } from 'playwright-core'
import { rmSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
const root = 'Z:/repos/film-diary'
const userData = join(root, '.tmp-pack-userdata')
rmSync(userData, { recursive: true, force: true })
const app = await electron.launch({
  executablePath: join(root, 'dist/win-unpacked/Kinodnevnik.exe'),
  args: [],
  env: { ...process.env, KD_USER_DATA: userData }
})
const page = await app.firstWindow()
const errs = []
page.on('pageerror', e => errs.push('pageerror: ' + e.message))
page.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()))
await page.waitForLoadState('domcontentloaded')
await page.waitForTimeout(1500)
console.log('title:', await page.title())
console.log('empty state:', (await page.locator('body').innerText()).includes('Дневник пока пуст'))
await page.getByRole('button', { name: /Загрузить демо-записи/ }).click()
await page.waitForTimeout(1800)
const cards = await page.evaluate(() => window.api.titles.list({}, { key: 'added', dir: 'desc' }))
console.log('cards after seed:', cards.length)
await page.getByRole('link', { name: 'Статистика', exact: true }).click()
await page.waitForTimeout(1500)
console.log('stats heading:', await page.locator('h1').first().innerText())
const info = await page.evaluate(() => window.api.app.info())
console.log('info:', JSON.stringify(info))
await page.screenshot({ path: join(root, '.screenshots', 'packaged-stats.png') })
console.log('errors:', errs.length ? errs.join('\n') : 'none')
await app.close()
