CREATE TABLE IF NOT EXISTS guild_settings (
  guild_id TEXT PRIMARY KEY,
  welcome_channel_id TEXT,
  log_channel_id TEXT,
  ticket_category_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  xp BIGINT NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 0,
  messages BIGINT NOT NULL DEFAULT 0,
  spins_today INTEGER NOT NULL DEFAULT 0,
  spins_reset_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (guild_id, user_id)
);

CREATE TABLE IF NOT EXISTS oc_characters (
  id BIGSERIAL PRIMARY KEY,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  race TEXT,
  kingdom TEXT,
  class TEXT,
  grimoire TEXT,
  combat_rank TEXT,
  family TEXT,
  rarity TEXT NOT NULL,
  rarity_score INTEGER NOT NULL,
  generated_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS oc_drafts (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'race',
  stage_index INTEGER NOT NULL DEFAULT 0,
  draft_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (guild_id, user_id)
);

CREATE TABLE IF NOT EXISTS unique_grimoire_claims (
  grimoire TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS oc_characters_owner_idx
  ON oc_characters (guild_id, user_id);

CREATE TABLE IF NOT EXISTS giveaways (
  message_id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  prize TEXT NOT NULL,
  winner_count INTEGER NOT NULL CHECK (winner_count > 0),
  ends_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  host_id TEXT NOT NULL,
  winner_ids TEXT[] NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS giveaways_active_end_idx
  ON giveaways (ends_at) WHERE ended_at IS NULL;

CREATE TABLE IF NOT EXISTS giveaway_entries (
  message_id TEXT NOT NULL REFERENCES giveaways (message_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (message_id, user_id)
);

CREATE TABLE IF NOT EXISTS mod_applications (
  id BIGSERIAL PRIMARY KEY,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  answers JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS mod_applications_one_pending_idx
  ON mod_applications (guild_id, user_id) WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS mod_applications_pending_queue_idx
  ON mod_applications (guild_id, created_at) WHERE status = 'pending';
