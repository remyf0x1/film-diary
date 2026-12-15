export interface Migration {
  version: number
  name: string
  sql: string
}

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial-schema',
    sql: `
      CREATE TABLE titles (
        id TEXT PRIMARY KEY,
        tmdb_id INTEGER,
        imdb_id TEXT,
        kind TEXT NOT NULL DEFAULT 'movie'
          CHECK (kind IN ('movie','series','miniseries','anime','documentary')),
        title_original TEXT NOT NULL DEFAULT '',
        title_localized TEXT NOT NULL DEFAULT '',
        year INTEGER,
        runtime_min INTEGER,
        countries TEXT NOT NULL DEFAULT '[]',
        overview TEXT NOT NULL DEFAULT '',
        director TEXT NOT NULL DEFAULT '',
        cast_json TEXT NOT NULL DEFAULT '[]',
        genres_json TEXT NOT NULL DEFAULT '[]',
        tags_json TEXT NOT NULL DEFAULT '[]',
        mood TEXT NOT NULL DEFAULT '',
        poster_path TEXT,
        backdrop_path TEXT,
        accent_color TEXT,
        tmdb_rating REAL,
        imdb_rating REAL,
        total_seasons INTEGER,
        total_episodes INTEGER,
        watch_status TEXT NOT NULL DEFAULT 'planned'
          CHECK (watch_status IN ('planned','watching','completed','dropped','postponed')),
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE entries (
        id TEXT PRIMARY KEY,
        title_id TEXT NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
        watched_on TEXT NOT NULL,
        rating REAL CHECK (rating IS NULL OR (rating >= 1 AND rating <= 10)),
        review_md TEXT NOT NULL DEFAULT '',
        is_rewatch INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE seasons (
        id TEXT PRIMARY KEY,
        title_id TEXT NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
        season_number INTEGER NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        episode_count INTEGER NOT NULL DEFAULT 0,
        UNIQUE (title_id, season_number)
      );

      CREATE TABLE episodes (
        id TEXT PRIMARY KEY,
        season_id TEXT NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
        episode_number INTEGER NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        runtime_min INTEGER,
        watched INTEGER NOT NULL DEFAULT 0,
        watched_on TEXT,
        UNIQUE (season_id, episode_number)
      );

      CREATE TABLE lists (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        color TEXT NOT NULL DEFAULT '#E8A33D',
        kind TEXT NOT NULL DEFAULT 'custom' CHECK (kind IN ('custom','watchlist','smart')),
        filter_json TEXT,
        is_system INTEGER NOT NULL DEFAULT 0,
        position INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE list_items (
        list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
        title_id TEXT NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
        position REAL NOT NULL DEFAULT 0,
        added_at TEXT NOT NULL,
        PRIMARY KEY (list_id, title_id)
      );

      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE INDEX idx_titles_kind ON titles(kind);
      CREATE INDEX idx_titles_year ON titles(year);
      CREATE INDEX idx_titles_status ON titles(watch_status);
      CREATE INDEX idx_titles_title_localized ON titles(title_localized);
      CREATE INDEX idx_entries_title ON entries(title_id);
      CREATE INDEX idx_entries_watched_on ON entries(watched_on);
      CREATE INDEX idx_seasons_title ON seasons(title_id);
      CREATE INDEX idx_episodes_season ON episodes(season_id);
      CREATE INDEX idx_episodes_watched ON episodes(watched, watched_on);
      CREATE INDEX idx_list_items_list ON list_items(list_id, position);
      CREATE INDEX idx_list_items_title ON list_items(title_id);
    `
  },
  {
    version: 2,
    name: 'builtin-watchlist',
    sql: `
      INSERT INTO lists (id, name, description, color, kind, is_system, position, created_at, updated_at)
      VALUES (
        'watchlist',
        'Хочу посмотреть',
        'Фильмы и сериалы, которые ждут своего часа',
        '#5B8DEF',
        'watchlist',
        1,
        0,
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      );
    `
  },
  {
    version: 3,
    name: 'deleted-titles-ledger',
    sql: `
      CREATE TABLE deleted_titles (
        id TEXT PRIMARY KEY,
        title_localized TEXT NOT NULL,
        title_original TEXT NOT NULL DEFAULT '',
        kind TEXT NOT NULL DEFAULT 'movie',
        year INTEGER,
        rating REAL,
        status_before TEXT,
        deleted_on TEXT NOT NULL,
        deleted_at TEXT NOT NULL
      );
      CREATE INDEX idx_deleted_titles_deleted_on ON deleted_titles(deleted_on);
    `
  }
]
