import type { EntryInput, SeedResult, TitleInput, TitleKind, WatchStatus } from '@shared/types'
import { addDays, todayISO } from '../util/date'
import { createTitle, getDetail, setStatus } from '../db/repo/titles'
import { addEntry } from '../db/repo/entries'
import { ensureSeasons } from '../db/repo/seasons'
import { addItem, createList } from '../db/repo/lists'
import { getDb } from '../db'

interface SeedEntry extends Omit<EntryInput, 'titleId'> {}

interface SeedTitle {
  input: Omit<TitleInput, 'watchStatus'> & { watchStatus?: WatchStatus }
  entries: SeedEntry[]
  seasons?: { seasonNumber: number; name: string; episodeCount: number; watched: number; startDaysAgo: number; stepDays: number }[]
}

const SEED_LIST_NAMES = ['Любимое', 'Для вечера с друзьями', 'Корейское кино', 'Шедевры (9+)']

function d(daysAgo: number): string {
  return addDays(todayISO(), -daysAgo)
}

const REVIEWS = {
  parasite: `**Паразиты** — редкий случай, когда фильм одновременно семейная трагикомедия, триллер и социальная притча, и ни одна из этих ипостасей не выглядит лишней.

Что цепляет:
- сценарий, где каждая деталь первого акта стреляет в третьем;
- переходы между тонами — от фарса к ужасу за пару минут;
- финальный поворот, после которого хочется пересмотреть начало.

> «Знаешь, какой план не может провалиться? Никакой.»`,
  darkKnight: `Пересмотрел спустя много лет — всё ещё эталон жанра. Хит Леджер здесь не «злодей», а сила природы, и фильм это понимает.

- Погоня с грузовиком снята без единого лишнего кадра.
- Готэм выглядит как настоящий город, а не декорация.
- Единственное, что постарело, — некоторые диалоги про «героя, которого заслуживает город».`,
  everything: `Сумасбродный монтаж, который на удивление складывается в очень тёплую историю про мать и дочь. Первые полчаса — чистый хаос, к середине понимаешь, что это осознанный приём.

Запомнился момент с камнями и молчанием — лучшее, что было в кино за год.`,
  onceHollywood: `Ностальгия по Голливуду конца 60-х, снятая как неспешная прогулка. ДиКаприо и Питт наконец-то играют не «звёзд», а людей.

- Лучшая сцена — в машине с Брюсом Ли и, конечно, финал с огнетушителем.
- Длительность чувствуется, но это скорее часть удовольствия.`,
  inception: `Нолан в лучшей форме: экспозиция на пальцах, но при этом финал, который до сих пор обсуждают. ДиКаприо держит эмоциональный центр, а сцена с вращающимся коридором не устарела совсем.`,
  truman: `Кино, которое с каждым годом становится всё более документальным. Керри играет без привычной гримасы — и это лучшая его роль.`,
  fightClub: `Стильный манифест, который сегодня читается иначе, чем в 99-м. Монтаж и звук всё ещё безупречны, а вот идеи кажутся прямее, чем помнилось.`,
  gentlemen: `Ричи вернулся к своим корням: быстрые диалоги, обаятельные негодяи и саундтрек, который делает половину работы. Не шедевр, но очень бодрое кино на вечер.`,
  spiderverse: `Анимация, которая делает то, что игровое кино разучилось: двигается свободно и осмысленно. Каждый кадр — плакат, но фильм при этом не устаёт от собственной красоты.`,
  dune2: `Масштаб, который ощущается физически: песок, солнце, гул. Вильнёв не разжёвывает политику, а доверяет зрителю — за это отдельное спасибо.`,
  breakingBad: `Пять сезонов, которые ни разу не сдают. Превращение Уолта Уайта прописано так подробно, что ловишь себя на мысли: «я бы тоже».`,
  severance: `Офисный сюрреализм с идеально выверенным ритмом. Первый сезон — почти безупречная головоломка, второй пока только разгоняется.`,
  titans: `Первый сезон — жёсткий, быстрый и без лишней пафосности. Анимация в динамике всё ещё очень мощная.`,
  stranger: `Первый сезон — идеальная машина ностальгии. Дальше сериал начинает повторяться, и я честно поставил на паузу.`
}

const SEED: SeedTitle[] = [
  {
    input: {
      kind: 'movie',
      titleLocalized: 'Паразиты',
      titleOriginal: '기생충',
      year: 2019,
      runtimeMin: 132,
      countries: ['Южная Корея'],
      director: 'Пон Джун-хо',
      genres: ['Драма', 'Триллер', 'Комедия'],
      cast: ['Сон Кан-хо', 'Ли Сон-гюн', 'Чо Ё-джон', 'Чхве У-щик', 'Пак Со-дам'],
      overview:
        'Семья безработных Ким постепенно проникает в дом богатых Пак, и их совместная жизнь начинает рушиться после неожиданного поворота событий.',
      accentColor: '#4E7C5B',
      tags: ['корейское кино', 'пересмотреть'],
      mood: 'напряжённое',
      tmdbRating: 8.5,
      imdbRating: 8.5,
      watchStatus: 'completed'
    },
    entries: [
      { watchedOn: d(5), rating: 9.5, reviewMd: REVIEWS.parasite },
      { watchedOn: d(2), rating: 9.5, reviewMd: 'Пересмотр — замечаешь, как в первых сценах уже спрятан весь фильм.', isRewatch: true }
    ]
  },
  {
    input: {
      kind: 'movie',
      titleLocalized: 'Всё везде и сразу',
      titleOriginal: 'Everything Everywhere All at Once',
      year: 2022,
      runtimeMin: 139,
      countries: ['США'],
      director: 'Дэн Кван, Дэниел Шайнерт',
      genres: ['Фантастика', 'Комедия', 'Приключения'],
      cast: ['Мишель Йео', 'Ку Хуэй Цюань', 'Стефани Сюй', 'Джейми Ли Кёртис', 'Джейсон Шэн'],
      overview: 'Владелица прачечной Эвелин узнаёт, что должна спасти мультивселенную, а заодно разобраться в собственной семье.',
      accentColor: '#C4558A',
      tags: ['мультивселенная'],
      mood: 'тёплое',
      tmdbRating: 7.8,
      imdbRating: 7.8,
      watchStatus: 'completed'
    },
    entries: [{ watchedOn: d(12), rating: 8.5, reviewMd: REVIEWS.everything }]
  },
  {
    input: {
      kind: 'movie',
      titleLocalized: 'Тёмный рыцарь',
      titleOriginal: 'The Dark Knight',
      year: 2008,
      runtimeMin: 152,
      countries: ['США', 'Великобритания'],
      director: 'Кристофер Нолан',
      genres: ['Боевик', 'Драма', 'Триллер'],
      cast: ['Кристиан Бэйл', 'Хит Леджер', 'Аарон Экхарт', 'Майкл Кейн', 'Гэри Олдмен'],
      overview: 'Бэтмен объединяется с комиссаром Гордоном и прокурором Харви Дентом, чтобы остановить Джокера — преступника, который сеет хаос в Готэме.',
      accentColor: '#3E5C76',
      tags: ['нолан', 'пересмотреть'],
      mood: 'мрачное',
      tmdbRating: 8.5,
      imdbRating: 9.0,
      watchStatus: 'completed'
    },
    entries: [
      { watchedOn: d(40), rating: 10, reviewMd: REVIEWS.darkKnight, isRewatch: true },
      { watchedOn: d(320), rating: 10, reviewMd: '' }
    ]
  },
  {
    input: {
      kind: 'movie',
      titleLocalized: 'Однажды в Голливуде',
      titleOriginal: 'Once Upon a Time... in Hollywood',
      year: 2019,
      runtimeMin: 161,
      countries: ['США', 'Великобритания'],
      director: 'Квентин Тарантино',
      genres: ['Драма', 'Комедия'],
      cast: ['Леонардо ДиКаприо', 'Брэд Питт', 'Марго Робби', 'Эмиль Хирш', 'Маргарет Куэлли'],
      overview: 'Актёр Рик Далтон и его дублёр Клифф Бут пытаются найти себя в меняющемся Голливуде 1969 года.',
      accentColor: '#C98A3C',
      tags: ['тарантино'],
      mood: 'ностальгическое',
      tmdbRating: 7.4,
      imdbRating: 7.6,
      watchStatus: 'completed'
    },
    entries: [{ watchedOn: d(65), rating: 8, reviewMd: REVIEWS.onceHollywood }]
  },
  {
    input: {
      kind: 'movie',
      titleLocalized: 'Дюна: Часть вторая',
      titleOriginal: 'Dune: Part Two',
      year: 2024,
      runtimeMin: 166,
      countries: ['США'],
      director: 'Дени Вильнёв',
      genres: ['Фантастика', 'Приключения', 'Драма'],
      cast: ['Тимоти Шаламе', 'Зендея', 'Ребекка Фергюсон', 'Хавьер Бардем', 'Остин Батлер'],
      overview: 'Пол Атрейдес объединяется с фременами, чтобы отомстить за свою семью и предотвратить ужасное будущее.',
      accentColor: '#C08445',
      tags: ['эпик'],
      mood: 'эпическое',
      tmdbRating: 8.2,
      imdbRating: 8.5,
      watchStatus: 'completed'
    },
    entries: [{ watchedOn: d(9), rating: 9, reviewMd: REVIEWS.dune2 }]
  },
  {
    input: {
      kind: 'movie',
      titleLocalized: 'Начало',
      titleOriginal: 'Inception',
      year: 2010,
      runtimeMin: 148,
      countries: ['США', 'Великобритания'],
      director: 'Кристофер Нолан',
      genres: ['Фантастика', 'Боевик', 'Триллер'],
      cast: ['Леонардо ДиКаприо', 'Джозеф Гордон-Левитт', 'Эллиот Пейдж', 'Том Харди', 'Киллиан Мёрфи'],
      overview: 'Вор, специализирующийся на краже идей из снов, получает задачу внедрить идею в сознание другого человека.',
      accentColor: '#4A6B8A',
      tags: ['нолан'],
      mood: 'загадочное',
      tmdbRating: 8.4,
      imdbRating: 8.8,
      watchStatus: 'completed'
    },
    entries: [{ watchedOn: d(120), rating: 9, reviewMd: REVIEWS.inception }]
  },
  {
    input: {
      kind: 'movie',
      titleLocalized: 'Человек-паук: Через вселенные',
      titleOriginal: 'Spider-Man: Into the Spider-Verse',
      year: 2018,
      runtimeMin: 117,
      countries: ['США'],
      director: 'Боб Персикетти, Питер Рэмзи',
      genres: ['Мультфильм', 'Фантастика', 'Боевик'],
      cast: ['Шамейк Мур', 'Джейк Джонсон', 'Хейли Стайнфелд', 'Лили Томлин', 'Николас Кейдж'],
      overview: 'Подросток Майлз Моралес становится Человеком-пауком и объединяется с пауками из других вселенных.',
      accentColor: '#B0455A',
      tags: ['анимация'],
      mood: 'яркое',
      tmdbRating: 8.4,
      imdbRating: 8.4,
      watchStatus: 'completed'
    },
    entries: [{ watchedOn: d(150), rating: 9, reviewMd: REVIEWS.spiderverse }]
  },
  {
    input: {
      kind: 'movie',
      titleLocalized: 'Шоу Трумана',
      titleOriginal: 'The Truman Show',
      year: 1998,
      runtimeMin: 103,
      countries: ['США'],
      director: 'Питер Уир',
      genres: ['Драма', 'Комедия'],
      cast: ['Джим Керри', 'Лора Линни', 'Эд Харрис', 'Ноа Эммерих', 'Наташа Макэлхон'],
      overview: 'Страховой агент Труман Бёрбанк не подозревает, что вся его жизнь — реалити-шоу, и весь мир вокруг — декорация.',
      accentColor: '#4E8FA3',
      tags: [],
      mood: 'философское',
      tmdbRating: 8.1,
      imdbRating: 8.2,
      watchStatus: 'completed'
    },
    entries: [{ watchedOn: d(220), rating: 8.5, reviewMd: REVIEWS.truman }]
  },
  {
    input: {
      kind: 'movie',
      titleLocalized: 'Бойцовский клуб',
      titleOriginal: 'Fight Club',
      year: 1999,
      runtimeMin: 139,
      countries: ['США', 'Германия'],
      director: 'Дэвид Финчер',
      genres: ['Драма', 'Триллер'],
      cast: ['Брэд Питт', 'Эдвард Нортон', 'Хелена Бонем Картер', 'Мит Лоуф', 'Зак Гренье'],
      overview: 'Офисный работник и продавец мыла создают подпольный бойцовский клуб, который превращается в нечто большее.',
      accentColor: '#A34E4E',
      tags: ['финчер'],
      mood: 'мрачное',
      tmdbRating: 8.4,
      imdbRating: 8.8,
      watchStatus: 'completed'
    },
    entries: [{ watchedOn: d(260), rating: 8, reviewMd: REVIEWS.fightClub }]
  },
  {
    input: {
      kind: 'movie',
      titleLocalized: 'Джентльмены',
      titleOriginal: 'The Gentlemen',
      year: 2019,
      runtimeMin: 113,
      countries: ['Великобритания', 'США'],
      director: 'Гай Ричи',
      genres: ['Криминал', 'Комедия', 'Боевик'],
      cast: ['Мэттью Макконахи', 'Чарли Ханнэм', 'Генри Голдинг', 'Хью Грант', 'Колин Фаррелл'],
      overview: 'Американский эмигрант Микки Пирсон пытается продать свою империю марихуаны в Лондоне, но вокруг начинается игра на опережение.',
      accentColor: '#7A6A3F',
      tags: [],
      mood: 'задорное',
      tmdbRating: 7.7,
      imdbRating: 7.8,
      watchStatus: 'completed'
    },
    entries: [{ watchedOn: d(18), rating: 8, reviewMd: REVIEWS.gentlemen }]
  },
  {
    input: {
      kind: 'series',
      titleLocalized: 'Во все тяжкие',
      titleOriginal: 'Breaking Bad',
      year: 2008,
      runtimeMin: 47,
      countries: ['США'],
      director: 'Винс Гиллиган',
      genres: ['Драма', 'Криминал', 'Триллер'],
      cast: ['Брайан Крэнстон', 'Аарон Пол', 'Анна Ганн', 'Дин Норрис', 'Боб Оденкёрк'],
      overview: 'Учитель химии Уолтер Уайт после диагноза рака начинает производить метамфетамин вместе с бывшим учеником Джесси Пинкманом.',
      accentColor: '#4E7A3E',
      tags: ['сериалы', 'пересмотреть'],
      mood: 'напряжённое',
      tmdbRating: 8.9,
      imdbRating: 9.5,
      watchStatus: 'watching',
      totalSeasons: 5,
      totalEpisodes: 62
    },
    entries: [{ watchedOn: d(90), rating: 9.5, reviewMd: REVIEWS.breakingBad }],
    seasons: [
      { seasonNumber: 1, name: 'Сезон 1', episodeCount: 7, watched: 7, startDaysAgo: 105, stepDays: 2 },
      { seasonNumber: 2, name: 'Сезон 2', episodeCount: 13, watched: 13, startDaysAgo: 85, stepDays: 2 },
      { seasonNumber: 3, name: 'Сезон 3', episodeCount: 13, watched: 5, startDaysAgo: 14, stepDays: 2 },
      { seasonNumber: 4, name: 'Сезон 4', episodeCount: 13, watched: 0, startDaysAgo: 0, stepDays: 1 },
      { seasonNumber: 5, name: 'Сезон 5', episodeCount: 16, watched: 0, startDaysAgo: 0, stepDays: 1 }
    ]
  },
  {
    input: {
      kind: 'series',
      titleLocalized: 'Разделение',
      titleOriginal: 'Severance',
      year: 2022,
      runtimeMin: 50,
      countries: ['США'],
      director: 'Дэн Эриксон',
      genres: ['Фантастика', 'Триллер', 'Драма'],
      cast: ['Адам Скотт', 'Бритт Лоуэр', 'Зак Черри', 'Джон Туртурро', 'Трэмелл Тиллман'],
      overview: 'Сотрудники корпорации «Люмон» соглашаются на процедуру разделения, которая отделяет рабочие воспоминания от личных.',
      accentColor: '#5B7FA6',
      tags: ['сериалы'],
      mood: 'загадочное',
      tmdbRating: 8.4,
      imdbRating: 8.7,
      watchStatus: 'watching',
      totalSeasons: 2,
      totalEpisodes: 19
    },
    entries: [{ watchedOn: d(30), rating: 9, reviewMd: REVIEWS.severance }],
    seasons: [
      { seasonNumber: 1, name: 'Сезон 1', episodeCount: 9, watched: 9, startDaysAgo: 60, stepDays: 3 },
      { seasonNumber: 2, name: 'Сезон 2', episodeCount: 10, watched: 4, startDaysAgo: 10, stepDays: 2 }
    ]
  },
  {
    input: {
      kind: 'anime',
      titleLocalized: 'Атака титанов',
      titleOriginal: '進撃の巨人',
      year: 2013,
      runtimeMin: 24,
      countries: ['Япония'],
      director: 'Тэцуро Араки',
      genres: ['Аниме', 'Боевик', 'Фэнтези'],
      cast: ['Юки Кадзи', 'Марина Иноуэ', 'Юи Исикава', 'Коити Хагивара'],
      overview: 'Человечество живёт за стенами, защищаясь от гигантских титанов, пока юный Эрен Йегер не решает дать им бой.',
      accentColor: '#8A5A3C',
      tags: ['сериалы', 'аниме'],
      mood: 'эпическое',
      tmdbRating: 8.7,
      imdbRating: 9.1,
      watchStatus: 'postponed',
      totalSeasons: 4,
      totalEpisodes: 87
    },
    entries: [{ watchedOn: d(200), rating: 8.5, reviewMd: REVIEWS.titans }],
    seasons: [
      { seasonNumber: 1, name: 'Сезон 1', episodeCount: 25, watched: 25, startDaysAgo: 240, stepDays: 1 },
      { seasonNumber: 2, name: 'Сезон 2', episodeCount: 12, watched: 0, startDaysAgo: 0, stepDays: 1 }
    ]
  },
  {
    input: {
      kind: 'series',
      titleLocalized: 'Очень странные дела',
      titleOriginal: 'Stranger Things',
      year: 2016,
      runtimeMin: 50,
      countries: ['США'],
      director: 'Братья Даффер',
      genres: ['Фантастика', 'Драма', 'Детектив'],
      cast: ['Милли Бобби Браун', 'Финн Вулфхард', 'Дэвид Харбор', 'Вайнона Райдер', 'Гейтен Матараццо'],
      overview: 'В городке Хоукинс пропадает мальчик, и его друзья сталкиваются с девочкой со сверхспособностями и тайнами лаборатории.',
      accentColor: '#A3404E',
      tags: ['сериалы'],
      mood: 'ностальгическое',
      tmdbRating: 8.6,
      imdbRating: 8.6,
      watchStatus: 'dropped',
      totalSeasons: 4,
      totalEpisodes: 34
    },
    entries: [{ watchedOn: d(300), rating: 7.5, reviewMd: REVIEWS.stranger }],
    seasons: [
      { seasonNumber: 1, name: 'Сезон 1', episodeCount: 8, watched: 8, startDaysAgo: 360, stepDays: 2 },
      { seasonNumber: 2, name: 'Сезон 2', episodeCount: 9, watched: 9, startDaysAgo: 340, stepDays: 2 },
      { seasonNumber: 3, name: 'Сезон 3', episodeCount: 8, watched: 8, startDaysAgo: 320, stepDays: 2 },
      { seasonNumber: 4, name: 'Сезон 4', episodeCount: 9, watched: 3, startDaysAgo: 305, stepDays: 1 }
    ]
  },
  {
    input: {
      kind: 'movie',
      titleLocalized: 'Оппенгеймер',
      titleOriginal: 'Oppenheimer',
      year: 2023,
      runtimeMin: 180,
      countries: ['США', 'Великобритания'],
      director: 'Кристофер Нолан',
      genres: ['Драма', 'История', 'Биография'],
      cast: ['Киллиан Мёрфи', 'Эмили Блант', 'Роберт Дауни-младший', 'Мэтт Дэймон', 'Флоренс Пью'],
      overview: 'История физика Роберта Оппенгеймера и его роли в создании первой атомной бомбы.',
      accentColor: '#B5651D',
      tags: ['нолан'],
      mood: 'эпическое',
      tmdbRating: 8.0,
      imdbRating: 8.3,
      watchStatus: 'planned'
    },
    entries: []
  },
  {
    input: {
      kind: 'movie',
      titleLocalized: 'Бедные-несчастные',
      titleOriginal: 'Poor Things',
      year: 2023,
      runtimeMin: 141,
      countries: ['Великобритания', 'Ирландия', 'США'],
      director: 'Йоргос Лантимос',
      genres: ['Комедия', 'Драма', 'Фэнтези'],
      cast: ['Эмма Стоун', 'Марк Руффало', 'Уиллем Дефо', 'Рами Юссеф', 'Кэтрин Хантер'],
      overview: 'Воскрешённая учёным молодая женщина Белла открывает для себя мир и отправляется в путешествие по континентам.',
      accentColor: '#7A5AA3',
      tags: [],
      mood: 'странное',
      tmdbRating: 7.8,
      imdbRating: 8.0,
      watchStatus: 'planned'
    },
    entries: []
  }
]

export function applySeed(): SeedResult {
  const db = getDb()
  let entries = 0
  db.exec('BEGIN')
  try {
    const createdIds: Record<string, string> = {}
    for (const seed of SEED) {
      const status = seed.input.watchStatus ?? 'completed'
      const detail = createTitle({ ...seed.input, watchStatus: status }, { isDemo: true })
      createdIds[seed.input.titleLocalized] = detail.id
      for (const e of seed.entries) {
        addEntry({ ...e, titleId: detail.id })
        entries += 1
      }
      if (seed.seasons?.length) {
        ensureSeasons(
          detail.id,
          seed.seasons.map((s) => ({ seasonNumber: s.seasonNumber, name: s.name, episodeCount: s.episodeCount }))
        )
        const seasons = getDetail(detail.id)!.seasons
        for (const s of seed.seasons) {
          if (s.watched <= 0) continue
          const season = seasons.find((x) => x.seasonNumber === s.seasonNumber)
          if (!season) continue
          const stmt = db.prepare(
            'UPDATE episodes SET watched = 1, watched_on = ? WHERE season_id = ? AND episode_number <= ?'
          )
          for (let i = 1; i <= s.watched; i++) {
            const date = d(s.startDaysAgo - (i - 1) * s.stepDays)
            stmt.run(date, season.id, i)
          }
        }
      }
      setStatus(detail.id, status)
    }

    const pick = (names: string[]) => names.map((n) => createdIds[n]).filter(Boolean)
    const lists: { name: string; description: string; color: string; items: string[]; smart?: boolean }[] = [
      {
        name: 'Любимое',
        description: 'Фильмы и сериалы, к которым хочется возвращаться',
        color: '#D9644A',
        items: pick(['Паразиты', 'Тёмный рыцарь', 'Во все тяжкие', 'Дюна: Часть вторая'])
      },
      {
        name: 'Для вечера с друзьями',
        description: 'Динамичное кино, которое заходит большой компании',
        color: '#5B8DEF',
        items: pick(['Всё везде и сразу', 'Джентльмены', 'Человек-паук: Через вселенные'])
      },
      {
        name: 'Корейское кино',
        description: '',
        color: '#4FA37A',
        items: pick(['Паразиты'])
      },
      {
        name: 'Шедевры (9+)',
        description: 'Умный список: всё, что оценено на 9 и выше',
        color: '#C9A227',
        items: [],
        smart: true
      }
    ]
    for (const l of lists) {
      const created = createList({
        name: l.name,
        description: l.description,
        color: l.color,
        kind: l.smart ? 'smart' : 'custom',
        filter: l.smart ? { ratingMin: 9 } : null
      })
      for (const id of l.items) addItem(created.id, id)
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
  return { titles: SEED.length, entries }
}

export function removeSeed(): { removed: number } {
  const db = getDb()
  const demoCount = (db.prepare('SELECT COUNT(*) AS c FROM titles WHERE is_demo = 1').get() as { c: number }).c
  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM titles WHERE is_demo = 1').run()
    const placeholders = SEED_LIST_NAMES.map(() => '?').join(',')
    db.prepare(`DELETE FROM lists WHERE is_system = 0 AND name IN (${placeholders})`).run(...SEED_LIST_NAMES)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
  return { removed: demoCount }
}
