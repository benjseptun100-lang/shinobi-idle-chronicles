-- Shinobi - Idle Chronicles : schéma PostgreSQL
-- Tables de progression, guildes et marché.
-- Application : psql "$DATABASE_URL" -f db/schema.sql

-- ---------------------------------------------------------------------------
-- Progression des joueurs
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS players (
  id            TEXT PRIMARY KEY,            -- UUID client
  pseudo        TEXT NOT NULL,
  level         INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  exp           INTEGER NOT NULL DEFAULT 0 CHECK (exp >= 0),
  ryo           INTEGER NOT NULL DEFAULT 0 CHECK (ryo >= 0),
  fragments     INTEGER NOT NULL DEFAULT 0 CHECK (fragments >= 0),
  pity          INTEGER NOT NULL DEFAULT 0 CHECK (pity >= 0),
  vip           BOOLEAN NOT NULL DEFAULT FALSE,
  vip_since     TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  state         JSONB NOT NULL              -- sauvegarde complète (serialize)
);

CREATE INDEX IF NOT EXISTS players_level_idx ON players (level DESC);

-- Ninjas possédés par joueur
CREATE TABLE IF NOT EXISTS player_ninjas (
  player_id       TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  ninja_id        TEXT NOT NULL,
  in_team         BOOLEAN NOT NULL DEFAULT FALSE,
  -- Grade (étoiles 1 à 5), éveil (0 à 3, au-delà du grade max), affinité cumulée,
  -- niveau de ninja (1 à 30, nourri par les missions) et son exp.
  grade           INTEGER NOT NULL DEFAULT 1 CHECK (grade BETWEEN 1 AND 5),
  awakenings      INTEGER NOT NULL DEFAULT 0 CHECK (awakenings BETWEEN 0 AND 3),
  affinity_points INTEGER NOT NULL DEFAULT 0,
  level           INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 30),
  exp             INTEGER NOT NULL DEFAULT 0,
  talents         TEXT[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (player_id, ninja_id)
);

-- ---------------------------------------------------------------------------
-- Guildes
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS guilds (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  tag        TEXT NOT NULL UNIQUE,
  motto      TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS guild_members (
  guild_id      TEXT NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  player_id     TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  contribution  INTEGER NOT NULL DEFAULT 0 CHECK (contribution >= 0),
  joined_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guild_id, player_id)
);

CREATE INDEX IF NOT EXISTS guild_members_contrib_idx
  ON guild_members (guild_id, contribution DESC);

-- ---------------------------------------------------------------------------
-- Marché / Échoppe
-- ---------------------------------------------------------------------------

-- Catalogue dérivé de src/lib/rpg.ts (EQUIPMENT) : reference au premier
-- déploiement, puis alimente l'échoppe partagée entre joueurs.
CREATE TABLE IF NOT EXISTS market_items (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  slot      TEXT NOT NULL CHECK (slot IN ('arme', 'artefact', 'tenue', 'talisman')),
  rarity    TEXT NOT NULL CHECK (rarity IN ('commun', 'rare', 'epique')),
  price     INTEGER NOT NULL CHECK (price >= 0),
  bonuses   JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS player_inventory (
  player_id  TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  item_id    TEXT NOT NULL REFERENCES market_items(id),
  equipped   BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (player_id, item_id)
);

-- Transactions du marché (journal d'audit)
CREATE TABLE IF NOT EXISTS market_trades (
  id         BIGSERIAL PRIMARY KEY,
  player_id  TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  item_id    TEXT NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('achat', 'vente')),
  amount     INTEGER NOT NULL,
  traded_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Abonnements VIP (source de vérité du webhook /api/webhook)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS vip_subscriptions (
  player_id    TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  active       BOOLEAN NOT NULL DEFAULT TRUE,
  session_id   TEXT,
  started_at   TIMESTAMPTZ,
  renewed_at   TIMESTAMPTZ,
  canceled_at  TIMESTAMPTZ
);

-- ---------------------------------------------------------------------------
-- Missions de combat (bonus de première victoire, suivi serveur)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS player_missions (
  player_id        TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  mission_id       TEXT NOT NULL,
  victories        INTEGER NOT NULL DEFAULT 1,
  first_cleared_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_cleared_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, mission_id)
);

CREATE INDEX IF NOT EXISTS idx_player_missions_player ON player_missions(player_id);

-- ---------------------------------------------------------------------------
-- Classement global (scores de puissance, source serveur /api/leaderboard)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS leaderboard_entries (
  pseudo      TEXT PRIMARY KEY,
  level       INTEGER NOT NULL,
  power       INTEGER NOT NULL,
  guild_tag   TEXT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_power ON leaderboard_entries(power DESC);
