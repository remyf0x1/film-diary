// Дымовой прогон собранного приложения: запускает Electron с отдельной папкой данных,
// проходит по основным экранам и складывает скриншоты в .screenshots для визуальной проверки.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const shots = join(root, '.screenshots')
const userData = join(root, '.tmp-userdata')
rmSync(userData, { recursive: true, force: true })
rmSync(shots, { recursive: true, force: true })
mkdirSync(shots, { recursive: true })

const errors = []

const app = await electron.launch({
  args: ['.'],
  cwd: root,
  env: { ...process.env, KD_USER_DATA: userData, NODE_ENV: 'production' }
})

const page = await app.firstWindow()
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`)
})

const shot = async (name) => {
  await page.waitForTimeout(350)
  await page.screenshot({ path: join(shots, `${name}.png`) })
  console.log('shot', name)
}

await page.waitForLoadState('domcontentloaded')
await page.setViewportSize({ width: 1380, height: 880 })
await page.waitForTimeout(900)
await shot('01-home-empty')

// демо-данные
await page.getByRole('button', { name: /Загрузить демо-записи/ }).click()
await page.waitForTimeout(1500)
await shot('02-home-seeded')

// библиотека
await page.getByRole('link', { name: 'Библиотека', exact: true }).click()
await page.waitForTimeout(900)
await shot('03-library-grid')

// таблица
await page.locator('button[title="Таблица"]').click()
await page.waitForTimeout(500)
await shot('04-library-table')
await page.locator('button[title="Сетка постеров"]').click()
await page.waitForTimeout(400)

// карточка фильма
await page.locator('a[href^="#/title/"]').first().click()
await page.waitForTimeout(900)
await shot('05-title-page')
await page.mouse.wheel(0, 700)
await page.waitForTimeout(400)
await shot('06-title-page-scrolled')

// сериал с сезонами
await page.goto(page.url().replace(/#\/title\/.*/, '#/library'))
await page.waitForTimeout(700)
await page.getByPlaceholder(/Название, режиссёр/).fill('Во все тяжкие')
await page.waitForTimeout(700)
await page.locator('a[href^="#/title/"]').first().click()
await page.waitForTimeout(900)
await page.mouse.wheel(0, 500)
await page.waitForTimeout(400)
await shot('07-title-series-seasons')

// статистика
await page.getByRole('link', { name: 'Статистика', exact: true }).click()
await page.waitForTimeout(1200)
await shot('08-stats-top')
await page.mouse.wheel(0, 780)
await page.waitForTimeout(500)
await shot('09-stats-mid')
await page.mouse.wheel(0, 900)
await page.waitForTimeout(500)
await shot('10-stats-bottom')

// списки
await page.getByRole('link', { name: 'Списки', exact: true }).click()
await page.waitForTimeout(800)
await shot('11-lists')
await page.locator('a[href^="#/lists/"]').first().click()
await page.waitForTimeout(800)
await shot('12-list-detail')

// watchlist
await page.goto(page.url().replace(/#\/lists\/.*/, '#/watchlist'))
await page.waitForTimeout(800)
await shot('13-watchlist')

// диалог добавления
await page.keyboard.press('Control+n')
await page.waitForTimeout(700)
await shot('14-add-dialog')
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

// палитра
await page.keyboard.press('Control+k')
await page.waitForTimeout(500)
await shot('15-palette')
await page.keyboard.press('Escape')

// настройки
await page.getByRole('link', { name: 'Настройки', exact: true }).click()
await page.waitForTimeout(800)
await shot('16-settings-top')
await page.mouse.wheel(0, 700)
await page.waitForTimeout(400)
await shot('17-settings-mid')

// светлая тема
await page.evaluate(() => document.documentElement.classList.remove('dark'))
await page.waitForTimeout(400)
await page.goto(page.url().replace(/#\/settings/, '#/'))
await page.waitForTimeout(900)
await shot('18-home-light')

console.log('\nERRORS:', errors.length ? errors.join('\n') : 'none')
await app.close()
process.exit(0)
