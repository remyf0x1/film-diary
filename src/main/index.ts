import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, Menu, net, protocol, shell, type MenuItemConstructorOptions } from 'electron'
import { closeDatabase, openDatabase } from './db'
import { registerIpc } from './ipc'
import { getPostersDir, initPosters } from './services/posters'
import { createBackup, initBackups } from './services/backup'
import { appDocumentsDefaultDir, flushAutoExport, initAutoExport, isAutoExportPending } from './services/autoExport'

// Единая папка данных для dev- и prod-запуска (electron-builder задаёт productName Kinodnevnik).
// Переменная KD_USER_DATA позволяет запустить приложение с отдельной папкой данных (портативный режим, тесты).
const userDataDir = process.env.KD_USER_DATA || join(app.getPath('appData'), 'Kinodnevnik')
app.setPath('userData', userDataDir)

// Схема poster:// отдаёт локальный кэш постеров в renderer без доступа к файловой системе
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'poster',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
  }
])

let mainWindow: BrowserWindow | null = null
let backupDone = false
let quitFlushing = false

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  app.whenReady().then(() => {
    initStorage()
    registerIpc(() => mainWindow)
    setupMenu()
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('before-quit', (event) => {
    if (backupDone) return
    // если «живые» Excel/TXT ещё не дописаны — даём им секунду, затем выходим
    if (!quitFlushing && isAutoExportPending()) {
      event.preventDefault()
      quitFlushing = true
      void flushAutoExport().finally(() => {
        finalizeQuit()
        app.quit()
      })
      return
    }
    finalizeQuit()
  })
}

function finalizeQuit(): void {
  if (backupDone) return
  backupDone = true
  try {
    createBackup()
  } catch (err) {
    console.error('Резервная копия при закрытии не создана:', err)
  }
  closeDatabase()
}

function initStorage(): void {
  const userData = app.getPath('userData')
  const dataDir = join(userData, 'data')
  mkdirSync(dataDir, { recursive: true })
  openDatabase(join(dataDir, 'diary.db'))
  initPosters(join(userData, 'posters'))
  initBackups(join(userData, 'backups'))
  // «Живые» таблицы: в обычном режиме — в «Документы\Кинодневник», в портативном/тестовом — рядом с данными
  initAutoExport(process.env.KD_USER_DATA ? join(userData, 'exports') : appDocumentsDefaultDir())

  protocol.handle('poster', (request) => {
    try {
      const url = new URL(request.url)
      const name = decodeURIComponent(url.pathname).replace(/^\/+/, '')
      if (!/^[\w.\-]+$/.test(name)) return new Response('Bad request', { status: 400 })
      const full = join(getPostersDir(), name)
      if (!existsSync(full)) return new Response('Not found', { status: 404 })
      return net.fetch(pathToFileURL(full).toString())
    } catch {
      return new Response('Bad request', { status: 400 })
    }
  })
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1040,
    minHeight: 680,
    show: false,
    backgroundColor: '#121110',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#121110', symbolColor: '#F1EDE6', height: 44 },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void mainWindow.loadURL(devUrl)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function setupMenu(): void {
  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Файл',
      submenu: [{ role: 'quit', label: 'Выход' }]
    },
    {
      label: 'Правка',
      submenu: [
        { role: 'undo', label: 'Отменить' },
        { role: 'redo', label: 'Повторить' },
        { type: 'separator' },
        { role: 'cut', label: 'Вырезать' },
        { role: 'copy', label: 'Копировать' },
        { role: 'paste', label: 'Вставить' },
        { role: 'selectAll', label: 'Выделить всё' }
      ]
    },
    {
      label: 'Вид',
      submenu: [
        { role: 'reload', label: 'Обновить' },
        { role: 'toggleDevTools', label: 'Инструменты разработчика' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Масштаб 100%' },
        { role: 'zoomIn', label: 'Увеличить' },
        { role: 'zoomOut', label: 'Уменьшить' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Полный экран' }
      ]
    },
    {
      label: 'Окно',
      submenu: [
        { role: 'minimize', label: 'Свернуть' },
        { role: 'close', label: 'Закрыть' }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
