// Функциональный прогон: реальные действия через UI и window.api в собранном приложении.
// Запуск: node scripts/e2e.mjs (после pnpm build)
import { _electron as electron } from 'playwright-core'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const userData = join(root, '.tmp-e2e-userdata')
const outDir = join(root, '.tmp-e2e-out')
rmSync(userData, { recursive: true, force: true })
rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

const results = []
const errors = []
const check = (name, ok, extra = '') => {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`)
}

async function launch() {
  const app = await electron.launch({
    args: ['.'],
    cwd: root,
    env: { ...process.env, KD_USER_DATA: userData, NODE_ENV: 'production' }
  })
  const page = await app.firstWindow()
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
  await page.waitForLoadState('domcontentloaded')
  await page.waitForTimeout(900)
  return { app, page }
}

let { app, page } = await launch()

// 1. Демо-данные
await page.getByRole('button', { name: /Загрузить демо-записи/ }).click()
await page.waitForTimeout(1600)
let cards = await page.evaluate(() => window.api.titles.list({}, { key: 'added', dir: 'desc' }))
check('seed: 16 записей', cards.length === 16, `получено ${cards.length}`)
const seedTitles = cards.length

// 2. Ручное создание записи через Ctrl+N
await page.keyboard.press('Control+n')
await page.waitForTimeout(500)
await page.getByRole('tab', { name: 'Заполнить вручную' }).click()
await page.getByPlaceholder('Так, как вы его называете').fill('Тестовый фильм')
await page.getByPlaceholder('Оригинальное название').fill('Test Movie')
await page.getByPlaceholder('2024').fill('2021')
await page.getByPlaceholder('120').fill('95')
await page.getByPlaceholder('Имя Фамилия', { exact: true }).fill('Иван Тестов')
await page.getByPlaceholder('Драма, Триллер').fill('Драма, Тест')
await page.getByPlaceholder('США, Франция').fill('Россия')
await page.getByPlaceholder('любимое, пересмотреть').fill('тест')
await page.getByPlaceholder('уютное').fill('уютное')
await page.getByPlaceholder('Несколько слов о фильме…').fill('**Отличный** тест\n\n- пункт один\n- пункт два')
await page.locator('[role="dialog"] [role="slider"]').click({ position: { x: 60, y: 10 } })
await page.getByRole('button', { name: 'Сохранить запись' }).click()
await page.waitForTimeout(1200)
cards = await page.evaluate(() => window.api.titles.list({ q: 'Тестовый' }, { key: 'added', dir: 'desc' }))
check('создание записи вручную', cards.length === 1 && cards[0].year === 2021 && cards[0].director === 'Иван Тестов', JSON.stringify(cards[0]?.genres))
check('оценка сохранена (1–10, шаг 0.5)', cards[0]?.rating != null && cards[0].rating >= 1 && cards[0].rating <= 10, String(cards[0]?.rating))
let testId = cards[0]?.id
let detail = await page.evaluate((id) => window.api.titles.get(id), testId)
check('запись получила статус completed и 1 просмотр', detail?.watchStatus === 'completed' && detail?.entries?.length === 1)

// 3. Пересмотр и редактирование оценки
await page.evaluate((id) => window.api.entries.add({ titleId: id, watchedOn: new Date().toISOString().slice(0, 10), rating: 9.5, reviewMd: 'Пересмотр', isRewatch: true }), testId)
detail = await page.evaluate((id) => window.api.titles.get(id), testId)
check('пересмотр добавляет второй просмотр', detail.entries.length === 2 && detail.entries.some((e) => e.isRewatch))
check('оценка берётся из последнего просмотра', detail.rating === 9.5, String(detail.rating))
await page.evaluate(() => window.api.settings.set({ theme: 'dark' }))

// 4. Поиск без ключа и с неверным ключом
const noKey = await page.evaluate(() => window.api.titles.search('matrix'))
check('поиск без ключа возвращает no_key', noKey.ok === false && noKey.error === 'no_key', JSON.stringify(noKey))
await page.evaluate(() => window.api.settings.set({ tmdbKey: 'invalid-key-123' }))
const badKey = await page.evaluate(() => window.api.titles.search('matrix'))
check('неверный ключ TMDB: аккуратная ошибка', badKey.ok === false && badKey.error === 'api' && /401|отклонил/i.test(badKey.message || ''), badKey.message)
await page.evaluate(() => window.api.settings.set({ tmdbKey: '' }))

// 5. Сезоны: отметить эпизод и весь сезон
const series = (await page.evaluate(() => window.api.titles.list({ q: 'Во все тяжкие' }, { key: 'added', dir: 'desc' })))[0]
let seasons = await page.evaluate((id) => window.api.seasons.list(id), series.id)
const before = seasons.reduce((s, x) => s + x.episodes.filter((e) => e.watched).length, 0)
const s4 = seasons.find((s) => s.seasonNumber === 4)
seasons = await page.evaluate(([sid]) => window.api.seasons.toggleSeason(sid, true), [s4.id])
const after = seasons.reduce((s, x) => s + x.episodes.filter((e) => e.watched).length, 0)
check('отметка сезона добавляет эпизоды', after === before + 13, `${before} -> ${after}`)
const s5 = seasons.find((s) => s.seasonNumber === 5)
seasons = await page.evaluate(([sid]) => window.api.seasons.toggleSeason(sid, true), [s5.id])
const s3 = seasons.find((s) => s.seasonNumber === 3)
seasons = await page.evaluate(([sid]) => window.api.seasons.toggleSeason(sid, true), [s3.id])
const seriesDetail = await page.evaluate((id) => window.api.titles.get(id), series.id)
check('все серии отмечены → статус completed', seriesDetail.watchStatus === 'completed', seriesDetail.watchStatus)
await page.evaluate(([sid]) => window.api.seasons.toggleEpisode(sid, 1, false), [s5.id])
const seriesDetail2 = await page.evaluate((id) => window.api.titles.get(id), series.id)
check('снятая серия → статус watching', seriesDetail2.watchStatus === 'watching', seriesDetail2.watchStatus)

// 6. Списки: создание, добавление, ручной порядок, умный список, удаление
const newList = await page.evaluate(() => window.api.lists.create({ name: 'E2E список', description: 'проверка', color: '#5B8DEF' }))
check('создание списка', newList.id && newList.count === 0)
await page.evaluate(([lid, tid]) => window.api.lists.addItem(lid, tid), [newList.id, testId])
await page.evaluate(([lid, tid]) => window.api.lists.addItem(lid, tid), [newList.id, series.id])
let listDetail = await page.evaluate((id) => window.api.lists.get(id), newList.id)
check('добавление в список', listDetail.items.length === 2)
await page.evaluate(([lid, ids]) => window.api.lists.reorder(lid, ids), [newList.id, [series.id, testId]])
listDetail = await page.evaluate((id) => window.api.lists.get(id), newList.id)
check('ручной порядок сохраняется', listDetail.items[0].id === series.id, listDetail.items.map((i) => i.titleLocalized).join(' | '))
const smart = await page.evaluate(() => window.api.lists.create({ name: 'E2E умный', kind: 'smart', filter: { ratingMin: 9 } }))
const smartDetail = await page.evaluate((id) => window.api.lists.get(id), smart.id)
check('умный список сам наполняется', smartDetail.items.length > 0 && smartDetail.items.every((i) => i.rating >= 9), `${smartDetail.items.length} записей`)
const membership = await page.evaluate(() => window.api.lists.membership())
check('карта членства в списках', Array.isArray(membership[testId]) && membership[testId].includes(newList.id))
const allLists = await page.evaluate(() => window.api.lists.all())
const watchlist = allLists.find((l) => l.id === 'watchlist')
check('watchlist: плановые записи попадают в очередь', watchlist.count >= 2, `в очереди ${watchlist.count}`)

// 7. Watchlist → просмотрено (перенос из очереди)
const planned = (await page.evaluate(() => window.api.lists.get('watchlist'))).items[0]
await page.evaluate((id) => window.api.entries.add({ titleId: id, watchedOn: new Date().toISOString().slice(0, 10), rating: 8, reviewMd: '' }), planned.id)
const wlAfter = await page.evaluate(() => window.api.lists.get('watchlist'))
const plannedAfter = await page.evaluate((id) => window.api.titles.get(id), planned.id)
check('просмотр переносит из «Хочу посмотреть»', !wlAfter.items.some((i) => i.id === planned.id) && plannedAfter.watchStatus === 'completed')

// 8. Статистика
const today = new Date()
const pad = (n) => String(n).padStart(2, '0')
const todayISO = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
const stats = await page.evaluate(([to]) => window.api.stats.get('1970-01-01', to), [todayISO])
check('статистика: есть итоги и рекорды', stats.totals.entries > 0 && stats.totals.minutes > 0 && stats.heatmap.length === 371 && !!stats.records.longestStreak, `entries=${stats.totals.entries} min=${stats.totals.minutes}`)
check('статистика: распределения не пустые', stats.genres.length > 0 && stats.ratings.length === 19 && stats.decades.length > 0 && stats.directors.length > 0)

// 9. Экспорт во все форматы (диалог сохранения подменяем в main)
await app.evaluate(({ dialog }) => {
  globalThis.__savePath = null
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: globalThis.__savePath })
})
const formats = ['md', 'txt', 'csv', 'json', 'xlsx']
const exportPaths = {}
for (const fmt of formats) {
  const p = join(outDir, `export.${fmt}`)
  await app.evaluate((_e, path) => {
    globalThis.__savePath = path
  }, p)
  const res = await page.evaluate((f) => window.api.exporter.run(f, { type: 'all' }), fmt)
  exportPaths[fmt] = res?.path
  check(`экспорт ${fmt}`, !!res && existsSync(p) && statSync(p).size > 200, res ? `${statSync(p).size} байт, записей ${res.count}` : 'нет результата')
}
const md = readFileSync(exportPaths.md, 'utf8')
check('MD: заголовки, таблица, рецензия', md.includes('# Кинодневник') && md.includes('| Название |') && md.includes('### Просмотры'))
const csv = readFileSync(exportPaths.csv, 'utf8')
check('CSV: BOM и заголовки', csv.charCodeAt(0) === 0xfeff && csv.includes('Название,Оригинальное название,Тип'))
const json = JSON.parse(readFileSync(exportPaths.json, 'utf8'))
check('JSON: структура бэкапа', json.app === 'film-diary' && json.titles.length === seedTitles + 1 && Array.isArray(json.lists))

// 10. Импорт JSON (все записи уже есть → дубликаты пропускаются)
await app.evaluate(({ dialog }, path) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
}, exportPaths.json)
const report = await page.evaluate(() => window.api.importer.run())
check('импорт JSON: дубликаты пропущены', report && report.titles === 0 && report.skipped > 0, JSON.stringify(report))

// 11. Импорт CSV после очистки одной записи
const removed = await page.evaluate((id) => window.api.titles.remove(id), testId)
await page.evaluate((t) => window.api.titles.restore(t), removed)
check('удаление и восстановление записи', (await page.evaluate((id) => window.api.titles.get(id), testId))?.titleLocalized === 'Тестовый фильм')

// 11b. Импорт CSV: удаляем запись и восстанавливаем её из CSV-экспорта
await page.evaluate((id) => window.api.titles.remove(id), testId)
await app.evaluate(({ dialog }, path) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
}, exportPaths.csv)
const csvReport = await page.evaluate(() => window.api.importer.run())
const afterCsv = await page.evaluate(() => window.api.titles.list({ q: 'Тестовый' }, { key: 'added', dir: 'desc' }))
const csvDetail = afterCsv[0] ? await page.evaluate((id) => window.api.titles.get(id), afterCsv[0].id) : null
check('импорт CSV восстанавливает запись с просмотрами', csvReport.titles === 1 && csvDetail?.entries.length === 2 && csvDetail?.genres.includes('Тест'), JSON.stringify({ report: csvReport, entries: csvDetail?.entries.length }))
testId = afterCsv[0]?.id

// 12. Резервная копия
const backup = await page.evaluate(() => window.api.backup.create())
const backups = await page.evaluate(() => window.api.backup.list())
check('резервная копия создаётся', backups.length >= 1 && existsSync(backup.path) && backups.length <= 5, `${backups.length} копий`)

// 13. Настройки сохраняются
await page.evaluate(() => window.api.settings.set({ theme: 'light', sidebarCollapsed: true }))
const s = await page.evaluate(() => window.api.settings.get())
check('настройки сохраняются', s.theme === 'light' && s.sidebarCollapsed === true)

// 14. Перезапуск: данные и бэкап при выходе
await app.close()
check('бэкап при закрытии приложения', existsSync(join(userData, 'backups')) && (await import('node:fs')).readdirSync(join(userData, 'backups')).length >= 2, 'копий: ' + (await import('node:fs')).readdirSync(join(userData, 'backups')).length)
;({ app, page } = await launch())
const afterRestart = await page.evaluate(() => window.api.titles.list({}, { key: 'added', dir: 'desc' }))
check('данные сохраняются после перезапуска', afterRestart.length === seedTitles + 1, `${afterRestart.length} записей`)

// 15. Восстановление из копии
const restore = await page.evaluate((file) => window.api.backup.restore(file), backups[0].file)
check('восстановление из копии', restore.ok === true, JSON.stringify(restore))

// 16. Удаление демо-данных не трогает пользовательские
await page.waitForTimeout(1200)
const seedRemoved = await page.evaluate(() => window.api.seed.remove())
const afterSeedRemove = await page.evaluate(() => window.api.titles.list({}, { key: 'added', dir: 'desc' }))
check('удаление демо-записей сохраняет свои', seedRemoved.removed >= 1 && afterSeedRemove.length === 1 && afterSeedRemove[0].titleLocalized === 'Тестовый фильм', `осталось ${afterSeedRemove.length}`)

// ══ Новые возможности: журнал удалённых, живые Excel/TXT, статусы в CSV, Letterboxd ══
const fs = await import('node:fs')
const { default: AdmZip } = await import('adm-zip')
const { default: ExcelJS } = await import('exceljs')
const exportsDir = join(userData, 'exports')
const txtPath = join(exportsDir, 'Кинодневник.txt')
const xlsxPath = join(exportsDir, 'Кинодневник.xlsx')
const todayForStats = todayISO

// 17. Журнал удалённых и статистика удалённых
const throwaway = await page.evaluate(() =>
  window.api.titles.create({ kind: 'movie', titleLocalized: 'Удаляемый фильм', titleOriginal: 'Deleted Movie', year: 1999, watchStatus: 'planned' })
)
await page.evaluate((id) => window.api.titles.remove(id), throwaway.id)
let st = await page.evaluate(([to]) => window.api.stats.get('1970-01-01', to), [todayForStats])
check(
  'удалённая запись попадает в статистику удалённых',
  st.statusCounts.deletedTotal === 1 && st.deletedInPeriod.some((d) => d.titleLocalized === 'Удаляемый фильм' && d.year === 1999),
  JSON.stringify(st.deletedInPeriod)
)
const t2 = await page.evaluate(() =>
  window.api.titles.create({ kind: 'movie', titleLocalized: 'Восстанавливаемый', titleOriginal: 'Restore Me', year: 2000, watchStatus: 'completed' })
)
const snap2 = await page.evaluate((id) => window.api.titles.remove(id), t2.id)
await page.evaluate((s) => window.api.titles.restore(s), snap2)
st = await page.evaluate(([to]) => window.api.stats.get('1970-01-01', to), [todayForStats])
check('восстановление записи убирает её из удалённых', st.statusCounts.deletedTotal === 1 && !st.deletedInPeriod.some((d) => d.titleLocalized === 'Восстанавливаемый'), `deletedTotal=${st.statusCounts.deletedTotal}`)

// 18. Живые Excel и TXT
await page.evaluate(() => window.api.settings.set({ autoExportEnabled: true, autoExportDir: '' }))
const autoStatus = await page.evaluate(() => window.api.autoExport.status())
check('живые файлы: папка по умолчанию и включённое автообновление', autoStatus.enabled && autoStatus.dir === exportsDir, autoStatus.dir)
await page.waitForTimeout(1400)
check(
  'живые файлы созданы автоматически',
  fs.existsSync(txtPath) && fs.existsSync(xlsxPath) && fs.statSync(xlsxPath).size > 5000,
  fs.existsSync(xlsxPath) ? `${fs.statSync(xlsxPath).size} байт` : 'нет xlsx'
)
let txt = fs.existsSync(txtPath) ? fs.readFileSync(txtPath, 'utf8') : ''
check(
  'TXT: разделы по статусам, пользовательская запись и удалённая',
  txt.includes('ПРОСМОТРЕНО') && txt.includes('УДАЛЕНО') && txt.includes('Тестовый фильм') && txt.includes('Удаляемый фильм')
)
const live = await page.evaluate(() =>
  window.api.titles.create({ kind: 'movie', titleLocalized: 'Живая таблица', titleOriginal: 'Live Sheet', year: 2024, watchStatus: 'planned' })
)
await page.waitForTimeout(1300)
txt = fs.readFileSync(txtPath, 'utf8')
check('новая запись сразу появляется в TXT', txt.includes('Живая таблица') && txt.includes('ХОЧУ ПОСМОТРЕТЬ'))
await page.evaluate((id) => window.api.entries.add({ titleId: id, watchedOn: new Date().toISOString().slice(0, 10), rating: 9, reviewMd: 'Живой отзыв' }), live.id)
await page.waitForTimeout(1300)
txt = fs.readFileSync(txtPath, 'utf8')
check('оценка и рецензия сразу попадают в TXT', txt.includes('Живой отзыв') && txt.includes('9/10'))
await page.evaluate((id) => window.api.titles.remove(id), live.id)
await page.waitForTimeout(1300)
txt = fs.readFileSync(txtPath, 'utf8')
check('удаление отражается в TXT (раздел УДАЛЕНО)', txt.includes('Живая таблица') && txt.split('УДАЛЕНО')[1]?.includes('Живая таблица'), '')
const wbLive = new ExcelJS.Workbook()
await wbLive.xlsx.readFile(xlsxPath)
const sheetNames = wbLive.worksheets.map((w) => w.name)
check(
  'XLSX: листы живого учёта',
  ['Фильмы', 'Просмотры', 'Хочу посмотреть', 'Списки', 'Статистика', 'Удалённые'].every((n) => sheetNames.includes(n)),
  sheetNames.join(', ')
)
const deletedSheet = wbLive.getWorksheet('Удалённые')
check('XLSX: лист «Удалённые» содержит удалённую запись', deletedSheet.rowCount >= 3 && JSON.stringify(deletedSheet.getSheetValues()).includes('Живая таблица'), `строк ${deletedSheet.rowCount}`)

// выключение автообновления и ручное «Обновить сейчас»
await page.evaluate(() => window.api.settings.set({ autoExportEnabled: false }))
const offTitle = await page.evaluate(() =>
  window.api.titles.create({ kind: 'movie', titleLocalized: 'Без автообновления', titleOriginal: 'No Auto', year: 2020, watchStatus: 'planned' })
)
await page.waitForTimeout(1000)
txt = fs.readFileSync(txtPath, 'utf8')
check('при выключенном автообновлении файлы не меняются', !txt.includes('Без автообновления'))
const forced = await page.evaluate(() => window.api.autoExport.syncNow())
txt = fs.readFileSync(txtPath, 'utf8')
check('«Обновить сейчас» обновляет файлы при выключенном автообновлении', forced.lastError === null && txt.includes('Без автообновления'))
await page.evaluate(() => window.api.settings.set({ autoExportEnabled: true }))
await page.evaluate((id) => window.api.titles.remove(id), offTitle.id)
await page.waitForTimeout(1200)

// 19. Универсальный CSV со статусами: просмотрено / смотрю / буду смотреть / удалено
const statusCsv = join(outDir, 'statuses.csv')
fs.writeFileSync(
  statusCsv,
  '\ufeffНазвание,Год,Статус,Оценка,Дата,Рецензия\n' +
    [
      '"ЦСВ Просмотрен",2001,просмотрено,8.5,2024-05-01,"Отзыв из CSV"',
      '"ЦСВ План",2002,буду смотреть,,,',
      '"ЦСВ Удалён",2003,удалено,,,',
      '"ЦСВ Смотрю",2004,смотрю,7,2024-06-01,'
    ].join('\n'),
  'utf8'
)
await app.evaluate(({ dialog }, p) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] })
}, statusCsv)
const statusReport = await page.evaluate(() => window.api.importer.run())
check(
  'CSV со статусами: формат и счётчики',
  statusReport.format === 'csv' && statusReport.titles === 3 && statusReport.entries === 2 && statusReport.deleted === 1,
  JSON.stringify(statusReport)
)
const csvTitles = await page.evaluate(() => window.api.titles.list({ q: 'ЦСВ' }, { key: 'title', dir: 'asc' }))
const byName = Object.fromEntries(csvTitles.map((c) => [c.titleLocalized, c]))
check(
  'CSV: статусы разложены (просмотрено / смотрю / буду смотреть)',
  byName['ЦСВ Просмотрен']?.watchStatus === 'completed' &&
    byName['ЦСВ Просмотрен']?.rating === 8.5 &&
    byName['ЦСВ Смотрю']?.watchStatus === 'watching' &&
    byName['ЦСВ План']?.watchStatus === 'planned',
  csvTitles.map((c) => `${c.titleLocalized}:${c.watchStatus}:${c.rating}`).join(' | ')
)
const wlCsv = await page.evaluate(() => window.api.lists.get('watchlist'))
check('CSV: «буду смотреть» попадает в очередь «Хочу посмотреть»', wlCsv.items.some((i) => i.titleLocalized === 'ЦСВ План'))
st = await page.evaluate(([to]) => window.api.stats.get('1970-01-01', to), [todayForStats])
check(
  'CSV: удалённые и планы учтены в статистике',
  st.deletedInPeriod.some((d) => d.titleLocalized === 'ЦСВ Удалён') && st.statusCounts.deletedTotal >= 2 && st.statusCounts.plannedAddedInPeriod >= 1,
  JSON.stringify({ deletedTotal: st.statusCounts.deletedTotal, plannedAdded: st.statusCounts.plannedAddedInPeriod })
)

// 20. Импорт экспорта Letterboxd (ZIP)
const lbZip = new AdmZip()
lbZip.addFile('watched.csv', Buffer.from('\ufeffDate,Name,Year,Letterboxd URI\n2026-01-10,LB Watched,2010,https://boxd.it/a\n2026-01-11,LB Diary Film,2015,https://boxd.it/b\n', 'utf8'))
lbZip.addFile(
  'diary.csv',
  Buffer.from(
    '\ufeffDate,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2026-02-01,LB Diary Film,2015,https://boxd.it/b,4.5,Yes,"tag1,tag2",2026-01-15\n2026-03-01,LB Diary Film,2015,https://boxd.it/b,3,,,2026-02-20\n',
    'utf8'
  )
)
lbZip.addFile('ratings.csv', Buffer.from('\ufeffDate,Name,Year,Letterboxd URI,Rating\n2026-01-11,LB Diary Film,2015,https://boxd.it/b,4.5\n2026-01-10,LB Watched,2010,https://boxd.it/a,4\n', 'utf8'))
lbZip.addFile(
  'reviews.csv',
  Buffer.from(
    '\ufeffDate,Name,Year,Letterboxd URI,Rating,Rewatch,Review,Tags,Watched Date\n2026-02-01,LB Diary Film,2015,https://boxd.it/b,4.5,Yes,"Отличный фильм,\nдве строки",,2026-01-15\n',
    'utf8'
  )
)
lbZip.addFile('watchlist.csv', Buffer.from('\ufeffDate,Name,Year,Letterboxd URI\n2026-02-05,LB Planned,2022,https://boxd.it/c\n', 'utf8'))
lbZip.addFile('deleted/diary.csv', Buffer.from('\ufeffDate,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2026-02-07,LB Deleted,2018,https://boxd.it/d,,,,\n', 'utf8'))
lbZip.addFile('likes/films.csv', Buffer.from('\ufeffDate,Name,Year,Letterboxd URI\n2026-01-10,LB Watched,2010,https://boxd.it/a\n', 'utf8'))
lbZip.addFile(
  'lists/best.csv',
  Buffer.from(
    '\ufeffLetterboxd list export v7\nDate,Name,Tags,URL,Description\n2026-02-01,LB Best,profile,https://boxd.it/l1,Лучшее из Letterboxd\n\nPosition,Name,Year,URL,Description\n1,LB Diary Film,2015,,\n2,LB Watched,2010,,\n3,Неизвестный фильм,1990,,\n',
    'utf8'
  )
)
const lbZipPath = join(outDir, 'letterboxd.zip')
lbZip.writeZip(lbZipPath)
await app.evaluate(({ dialog }, p) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] })
}, lbZipPath)
const lbReport = await page.evaluate(() => window.api.importer.run())
check(
  'Letterboxd ZIP: записи, просмотры, списки, удалённые',
  lbReport.format === 'letterboxd-zip' && lbReport.titles === 3 && lbReport.entries === 3 && lbReport.lists === 2 && lbReport.deleted === 1 && lbReport.errors.length === 0,
  JSON.stringify(lbReport)
)
const lbCards = await page.evaluate(() => window.api.titles.list({ q: 'LB ' }, { key: 'title', dir: 'asc' }))
const lbDiaryCard = lbCards.find((c) => c.titleLocalized === 'LB Diary Film')
const lbWatchedCard = lbCards.find((c) => c.titleLocalized === 'LB Watched')
const lbPlannedCard = lbCards.find((c) => c.titleLocalized === 'LB Planned')
const lbDiaryDetail = await page.evaluate((id) => window.api.titles.get(id), lbDiaryCard.id)
const lbWatchedDetail = await page.evaluate((id) => window.api.titles.get(id), lbWatchedCard.id)
check(
  'Letterboxd: звёзды переведены в 1–10, пересмотры и даты сохранены',
  lbDiaryDetail.entries.length === 2 &&
    lbDiaryDetail.entries.some((e) => e.watchedOn === '2026-01-15' && e.rating === 9 && e.isRewatch === true) &&
    lbDiaryDetail.entries.some((e) => e.watchedOn === '2026-02-20' && e.rating === 6) &&
    lbDiaryDetail.rating === 6 &&
    lbWatchedDetail.rating === 8 &&
    lbWatchedDetail.entries[0]?.watchedOn === '2026-01-10',
  JSON.stringify(lbDiaryDetail.entries.map((e) => [e.watchedOn, e.rating, e.isRewatch]))
)
check(
  'Letterboxd: рецензия и теги перенесены',
  lbDiaryDetail.entries.some((e) => e.reviewMd.includes('Отличный фильм') && e.reviewMd.includes('две строки')) &&
    lbDiaryDetail.tags.includes('tag1') &&
    lbDiaryDetail.tags.includes('tag2'),
  JSON.stringify(lbDiaryDetail.tags)
)
const lbWatchlist = await page.evaluate(() => window.api.lists.get('watchlist'))
check('Letterboxd: watchlist попал в «Хочу посмотреть»', lbPlannedCard?.watchStatus === 'planned' && lbWatchlist.items.some((i) => i.titleLocalized === 'LB Planned'))
const lbLists = await page.evaluate(() => window.api.lists.all())
const lbBest = lbLists.find((l) => l.name === 'LB Best')
const lbFav = lbLists.find((l) => l.name === 'Любимое')
const lbBestDetail = lbBest ? await page.evaluate((id) => window.api.lists.get(id), lbBest.id) : null
check(
  'Letterboxd: списки созданы, в списке только известные фильмы',
  !!lbBest && lbBest.count === 2 && lbBest.description === 'Лучшее из Letterboxd' && lbBestDetail.items.some((i) => i.titleLocalized === 'LB Watched'),
  `LB Best=${lbBest?.count}`
)
check('Letterboxd: лайки собраны в список «Любимое»', !!lbFav && lbFav.count === 1 && lbFav.kind === 'custom', `Любимое=${lbFav?.count}`)
st = await page.evaluate(([to]) => window.api.stats.get('1970-01-01', to), [todayForStats])
check('Letterboxd: удалённый фильм попал в статистику удалённых', st.deletedInPeriod.some((d) => d.titleLocalized === 'LB Deleted' && d.deletedOn === '2026-02-07'))

// 21. Экспорт в формате Letterboxd и повторный импорт (дубликаты пропускаются)
const lbOut = join(outDir, 'letterboxd-export.zip')
await app.evaluate(({ dialog }, p) => {
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: p })
}, lbOut)
const lbExport = await page.evaluate(() => window.api.exporter.run('letterboxd', { type: 'all' }))
const outZip = new AdmZip(lbOut)
const zipNames = outZip.getEntries().map((e) => e.entryName)
const lbDiaryCsv = outZip.readAsText('diary.csv')
const lbReviewsCsv = outZip.readAsText('reviews.csv')
check(
  'экспорт Letterboxd: структура ZIP',
  !!lbExport &&
    ['watched.csv', 'diary.csv', 'ratings.csv', 'reviews.csv', 'watchlist.csv', 'deleted/diary.csv'].every((n) => zipNames.includes(n)) &&
    zipNames.some((n) => n.startsWith('lists/')),
  zipNames.slice(0, 8).join(', ')
)
check(
  'экспорт Letterboxd: оценки в звёздах, рецензии и удалённые на месте',
  /LB Diary Film,2015,,\d(\.\d)?,/.test(lbDiaryCsv) && lbDiaryCsv.includes('2026-01-15') && lbReviewsCsv.includes('Отличный фильм') && outZip.readAsText('deleted/diary.csv').includes('LB Deleted'),
  lbDiaryCsv.split('\n').slice(1, 3).join(' | ')
)
await app.evaluate(({ dialog }, p) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] })
}, lbOut)
const reimport = await page.evaluate(() => window.api.importer.run())
check('повторный импорт Letterboxd-экспорта: всё пропущено как дубликаты', reimport.titles === 0 && reimport.entries === 0 && reimport.skipped >= 3, JSON.stringify(reimport))

await app.close()

console.log(results.join('\n'))
console.log('\nОшибки консоли/страницы:', errors.length ? '\n' + errors.join('\n') : 'нет')
const failed = results.filter((r) => r.startsWith('FAIL')).length
console.log(`\nИтого: ${results.length - failed} OK, ${failed} FAIL`)
process.exit(failed ? 1 : 0)
