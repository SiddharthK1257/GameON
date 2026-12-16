// GameON Turso (SQLite/libSQL) schema — CREATE TABLE/INDEX IF NOT EXISTS,
// applied every boot. Dialect notes vs the previous MySQL schema:
// - BIGINT AUTO_INCREMENT PKs -> INTEGER PRIMARY KEY AUTOINCREMENT
// - ENUM -> TEXT with CHECK constraint; JSON/DATETIME -> TEXT (JSON stored as
//   text, timestamps as 'YYYY-MM-DD HH:MM:SS' CURRENT_TIMESTAMP strings)
// - TINYINT(1) -> INTEGER; DOUBLE -> REAL; VARCHAR kept (TEXT affinity)
// - MySQL `ON UPDATE CURRENT_TIMESTAMP` -> AFTER UPDATE triggers below
//   (model saveDoc also sets updated_at explicitly; triggers cover ad-hoc SQL)
// - Non-unique MySQL KEYs -> separate CREATE INDEX statements

const TS = `created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP`;

const TABLES = [
`CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  avatar_url TEXT, banner_url TEXT,
  country TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
  email_verified INTEGER NOT NULL DEFAULT 0,
  email_verification_token TEXT DEFAULT NULL,
  password_reset_token TEXT DEFAULT NULL,
  password_reset_expires TEXT DEFAULT NULL,
  banned INTEGER NOT NULL DEFAULT 0,
  privacy_json TEXT DEFAULT NULL,
  notification_prefs_json TEXT DEFAULT NULL,
  last_active_at TEXT DEFAULT NULL,
  ${TS},
  UNIQUE (username),
  UNIQUE (email)
)`,

`CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL, name TEXT NOT NULL,
  description TEXT, icon TEXT NOT NULL DEFAULT 'gamepad',
  accent TEXT NOT NULL DEFAULT '#7c3aed', cover TEXT,
  \`order\` INTEGER NOT NULL DEFAULT 0,
  ${TS},
  UNIQUE (slug)
)`,

`CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL, title TEXT NOT NULL,
  description TEXT, short_description TEXT, cover_url TEXT, banner_url TEXT,
  screenshots_json TEXT DEFAULT NULL, trailer_url TEXT,
  developer TEXT NOT NULL DEFAULT '', publisher TEXT NOT NULL DEFAULT '',
  release_date TEXT DEFAULT NULL,
  category_slugs_json TEXT DEFAULT NULL, tags_json TEXT DEFAULT NULL, platforms_json TEXT DEFAULT NULL,
  price INTEGER NOT NULL DEFAULT 0, discount_percent INTEGER NOT NULL DEFAULT 0,
  is_free INTEGER NOT NULL DEFAULT 0,
  editions_json TEXT DEFAULT NULL, dlc_json TEXT DEFAULT NULL,
  available INTEGER NOT NULL DEFAULT 1,
  single_player INTEGER NOT NULL DEFAULT 1, multiplayer INTEGER NOT NULL DEFAULT 0,
  rating_avg REAL NOT NULL DEFAULT 0, rating_count INTEGER NOT NULL DEFAULT 0,
  positive_percent INTEGER NOT NULL DEFAULT 0, owners_count INTEGER NOT NULL DEFAULT 0,
  external_id TEXT DEFAULT NULL,
  source TEXT NOT NULL DEFAULT 'seed' CHECK(source IN ('seed','rawg')),
  sys_requirements_json TEXT DEFAULT NULL,
  download_size_gb REAL DEFAULT NULL,
  trailer_youtube_id TEXT NOT NULL DEFAULT '',
  videos_json TEXT DEFAULT NULL,
  featured INTEGER NOT NULL DEFAULT 0, trending INTEGER NOT NULL DEFAULT 0,
  ${TS},
  UNIQUE (slug)
)`,

`CREATE TABLE IF NOT EXISTS game_categories (
  game_id INTEGER NOT NULL, category_id INTEGER NOT NULL,
  PRIMARY KEY (game_id, category_id),
  CONSTRAINT fk_game_categories_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE CASCADE,
  CONSTRAINT fk_game_categories_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('percent','flat')),
  value INTEGER NOT NULL DEFAULT 0, min_subtotal INTEGER NOT NULL DEFAULT 0, max_discount INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1, expires_at TEXT DEFAULT NULL,
  used_count INTEGER NOT NULL DEFAULT 0, description TEXT NOT NULL DEFAULT '',
  ${TS},
  UNIQUE (code)
)`,

`CREATE TABLE IF NOT EXISTS carts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
  items_json TEXT DEFAULT NULL, coupon_code TEXT DEFAULT NULL,
  ${TS},
  UNIQUE (user_id),
  CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS wishlists (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
  items_json TEXT DEFAULT NULL,
  ${TS},
  UNIQUE (user_id),
  CONSTRAINT fk_wishlists_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS favourites (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
  games_json TEXT DEFAULT NULL,
  ${TS},
  UNIQUE (user_id),
  CONSTRAINT fk_favourites_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS libraries (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
  entries_json TEXT DEFAULT NULL,
  ${TS},
  UNIQUE (user_id),
  CONSTRAINT fk_libraries_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS discovery_states (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
  queue_json TEXT DEFAULT NULL, generated_at TEXT DEFAULT NULL,
  seen_json TEXT DEFAULT NULL, interested_json TEXT DEFAULT NULL, not_interested_json TEXT DEFAULT NULL,
  ${TS},
  UNIQUE (user_id),
  CONSTRAINT fk_discovery_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT NOT NULL, user_id INTEGER NOT NULL,
  items_json TEXT DEFAULT NULL,
  subtotal INTEGER NOT NULL DEFAULT 0, discount INTEGER NOT NULL DEFAULT 0,
  tax INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0,
  coupon_code TEXT DEFAULT NULL, coupon_discount INTEGER NOT NULL DEFAULT 0,
  billing_json TEXT DEFAULT NULL, payment_json TEXT DEFAULT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','failed','refunded','cancelled')),
  invoice_number TEXT DEFAULT NULL,
  ${TS},
  UNIQUE (order_number),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS refunds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
  reason TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','processed')),
  admin_note TEXT, processed_by INTEGER DEFAULT NULL, processed_at TEXT DEFAULT NULL,
  ${TS},
  CONSTRAINT fk_refunds_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_refunds_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_refunds_processed_by FOREIGN KEY (processed_by) REFERENCES users (id) ON DELETE SET NULL
)`,

`CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
  rating INTEGER NOT NULL, body TEXT NOT NULL,
  verified_owner INTEGER NOT NULL DEFAULT 0,
  helpful_count INTEGER NOT NULL DEFAULT 0, helpful_by_json TEXT DEFAULT NULL,
  reported INTEGER NOT NULL DEFAULT 0, report_count INTEGER NOT NULL DEFAULT 0,
  ${TS},
  UNIQUE (game_id, user_id),
  CONSTRAINT fk_reviews_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
  type TEXT NOT NULL, title TEXT NOT NULL, body TEXT,
  link TEXT NOT NULL DEFAULT '', \`read\` INTEGER NOT NULL DEFAULT 0,
  meta_json TEXT DEFAULT NULL,
  ${TS},
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL, user_id INTEGER NOT NULL,
  purpose TEXT NOT NULL CHECK(purpose IN ('email-verify','password-reset')), expires_at TEXT NOT NULL,
  ${TS},
  UNIQUE (token_hash),
  CONSTRAINT fk_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL, body TEXT, image_url TEXT,
  badge TEXT NOT NULL DEFAULT 'news' CHECK(badge IN ('news','sale','event','update','feature')),
  link TEXT NOT NULL DEFAULT '',
  important INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 0,
  starts_at TEXT DEFAULT NULL, ends_at TEXT DEFAULT NULL, published_at TEXT DEFAULT NULL,
  created_by INTEGER DEFAULT NULL,
  ${TS},
  CONSTRAINT fk_announcements_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
)`,

`CREATE TABLE IF NOT EXISTS announcement_reads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL, announcement_id INTEGER NOT NULL,
  read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ${TS},
  UNIQUE (user_id, announcement_id),
  CONSTRAINT fk_announcement_reads_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_announcement_reads_announcement FOREIGN KEY (announcement_id) REFERENCES announcements (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS \`groups\` (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, slug TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '', cover_url TEXT,
  game_id INTEGER DEFAULT NULL, owner_id INTEGER NOT NULL,
  admins_json TEXT DEFAULT NULL, members_json TEXT DEFAULT NULL, announcements_json TEXT DEFAULT NULL,
  ${TS},
  UNIQUE (name),
  UNIQUE (slug),
  CONSTRAINT fk_groups_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE SET NULL,
  CONSTRAINT fk_groups_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS community_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, author_id INTEGER NOT NULL,
  body TEXT NOT NULL, images_json TEXT DEFAULT NULL, clips_json TEXT DEFAULT NULL,
  game_id INTEGER DEFAULT NULL, group_id INTEGER DEFAULT NULL,
  likes_json TEXT DEFAULT NULL,
  comment_count INTEGER NOT NULL DEFAULT 0, share_count INTEGER NOT NULL DEFAULT 0,
  reported INTEGER NOT NULL DEFAULT 0, report_count INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0,
  ${TS},
  CONSTRAINT fk_posts_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_posts_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE SET NULL,
  CONSTRAINT fk_posts_group FOREIGN KEY (group_id) REFERENCES \`groups\` (id) ON DELETE SET NULL
)`,

`CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL, author_id INTEGER NOT NULL, parent_id INTEGER DEFAULT NULL,
  body TEXT NOT NULL, edited INTEGER NOT NULL DEFAULT 0,
  likes_json TEXT DEFAULT NULL, reported INTEGER NOT NULL DEFAULT 0,
  ${TS},
  CONSTRAINT fk_comments_post FOREIGN KEY (post_id) REFERENCES community_posts (id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_parent FOREIGN KEY (parent_id) REFERENCES comments (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS discussions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL, author_id INTEGER NOT NULL,
  title TEXT NOT NULL, body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general' CHECK(category IN ('general','tips','bug','update','question')),
  upvotes_json TEXT DEFAULT NULL, reply_count INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0, locked INTEGER NOT NULL DEFAULT 0,
  ${TS},
  CONSTRAINT fk_discussions_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE CASCADE,
  CONSTRAINT fk_discussions_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS discussion_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  discussion_id INTEGER NOT NULL, author_id INTEGER NOT NULL,
  body TEXT NOT NULL, upvotes_json TEXT DEFAULT NULL,
  ${TS},
  CONSTRAINT fk_replies_discussion FOREIGN KEY (discussion_id) REFERENCES discussions (id) ON DELETE CASCADE,
  CONSTRAINT fk_replies_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS friend_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_id INTEGER NOT NULL, recipient_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
  ${TS},
  UNIQUE (requester_id, recipient_id),
  CONSTRAINT fk_friend_requests_requester FOREIGN KEY (requester_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_friend_requests_recipient FOREIGN KEY (recipient_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS blocks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  blocker_id INTEGER NOT NULL, blocked_id INTEGER NOT NULL,
  ${TS},
  UNIQUE (blocker_id, blocked_id),
  CONSTRAINT fk_blocks_blocker FOREIGN KEY (blocker_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_blocks_blocked FOREIGN KEY (blocked_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL DEFAULT 'direct' CHECK(type IN ('direct','group')),
  participants_json TEXT DEFAULT NULL, name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT, created_by INTEGER DEFAULT NULL, last_message_json TEXT DEFAULT NULL,
  ${TS},
  CONSTRAINT fk_conversations_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
)`,

`CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL, sender_id INTEGER NOT NULL,
  body TEXT NOT NULL DEFAULT '', image_url TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id) REFERENCES users (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS game_activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL, game_id INTEGER NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('launched','played','purchased','added','completed','note','claimed','viewed')),
  minutes INTEGER NOT NULL DEFAULT 0, detail TEXT NOT NULL DEFAULT '',
  ${TS},
  CONSTRAINT fk_game_activities_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_game_activities_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE CASCADE
)`,

`CREATE TABLE IF NOT EXISTS install_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL, game_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'not_installed' CHECK(status IN ('not_installed','queued','installing','installed','update_available')),
  install_dir TEXT NOT NULL DEFAULT '', installed_at TEXT DEFAULT NULL,
  notes TEXT NOT NULL DEFAULT '',
  ${TS},
  UNIQUE (user_id, game_id),
  CONSTRAINT fk_install_records_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_install_records_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE CASCADE
)`,

// Polymorphic moderation reports: target_id has no single FK by design.
`CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, reporter_id INTEGER NOT NULL,
  target_type TEXT NOT NULL CHECK(target_type IN ('post','comment','review','user','discussion')),
  target_id INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK(reason IN ('spam','harassment','inappropriate','cheating','other')),
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved','dismissed')),
  resolved_by INTEGER DEFAULT NULL, resolution_note TEXT NOT NULL DEFAULT '',
  ${TS},
  CONSTRAINT fk_reports_reporter FOREIGN KEY (reporter_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_reports_resolved_by FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL
)`,
];

// FK columns and hot query paths (formerly inline MySQL KEYs).
const INDEXES = [
  'CREATE INDEX IF NOT EXISTS idx_users_last_active ON users (last_active_at)',
  'CREATE INDEX IF NOT EXISTS idx_users_role ON users (role)',
  'CREATE INDEX IF NOT EXISTS idx_game_categories_category ON game_categories (category_id)',
  'CREATE INDEX IF NOT EXISTS idx_games_developer ON games (developer)',
  'CREATE INDEX IF NOT EXISTS idx_games_publisher ON games (publisher)',
  'CREATE INDEX IF NOT EXISTS idx_games_release_date ON games (release_date)',
  'CREATE INDEX IF NOT EXISTS idx_games_price ON games (price)',
  'CREATE INDEX IF NOT EXISTS idx_games_rating ON games (rating_avg, rating_count)',
  'CREATE INDEX IF NOT EXISTS idx_games_owners ON games (owners_count)',
  'CREATE INDEX IF NOT EXISTS idx_games_external ON games (external_id)',
  'CREATE INDEX IF NOT EXISTS idx_games_available ON games (available)',
  'CREATE INDEX IF NOT EXISTS idx_orders_user ON orders (user_id)',
  'CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status)',
  'CREATE INDEX IF NOT EXISTS idx_refunds_order ON refunds (order_id)',
  'CREATE INDEX IF NOT EXISTS idx_refunds_user ON refunds (user_id)',
  'CREATE INDEX IF NOT EXISTS idx_refunds_status ON refunds (status)',
  'CREATE INDEX IF NOT EXISTS idx_reviews_user ON reviews (user_id)',
  'CREATE INDEX IF NOT EXISTS idx_reviews_game_created ON reviews (game_id, created_at)',
  'CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created ON notifications (user_id, `read`, created_at)',
  'CREATE INDEX IF NOT EXISTS idx_tokens_user ON tokens (user_id)',
  'CREATE INDEX IF NOT EXISTS idx_tokens_expires ON tokens (expires_at)',
  'CREATE INDEX IF NOT EXISTS idx_announcements_published ON announcements (published, published_at)',
  'CREATE INDEX IF NOT EXISTS idx_announcement_reads_announcement ON announcement_reads (announcement_id)',
  'CREATE INDEX IF NOT EXISTS idx_posts_author ON community_posts (author_id)',
  'CREATE INDEX IF NOT EXISTS idx_posts_created ON community_posts (created_at)',
  'CREATE INDEX IF NOT EXISTS idx_posts_game ON community_posts (game_id)',
  'CREATE INDEX IF NOT EXISTS idx_posts_group ON community_posts (group_id)',
  'CREATE INDEX IF NOT EXISTS idx_comments_post ON comments (post_id)',
  'CREATE INDEX IF NOT EXISTS idx_comments_author ON comments (author_id)',
  'CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments (parent_id)',
  'CREATE INDEX IF NOT EXISTS idx_discussions_game_created ON discussions (game_id, created_at)',
  'CREATE INDEX IF NOT EXISTS idx_discussions_author ON discussions (author_id)',
  'CREATE INDEX IF NOT EXISTS idx_replies_discussion ON discussion_replies (discussion_id)',
  'CREATE INDEX IF NOT EXISTS idx_friend_requests_recipient ON friend_requests (recipient_id)',
  'CREATE INDEX IF NOT EXISTS idx_friend_requests_status ON friend_requests (status)',
  'CREATE INDEX IF NOT EXISTS idx_conversations_updated ON conversations (updated_at)',
  'CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON messages (conversation_id, created_at)',
  'CREATE INDEX IF NOT EXISTS idx_game_activities_user_created ON game_activities (user_id, created_at)',
  'CREATE INDEX IF NOT EXISTS idx_game_activities_game ON game_activities (game_id)',
  'CREATE INDEX IF NOT EXISTS idx_reports_status_created ON reports (status, created_at)',
  'CREATE INDEX IF NOT EXISTS idx_reports_target ON reports (target_type, target_id)',
];

// updated_at maintenance for ad-hoc SQL updates (MySQL ON UPDATE equivalent).
// Tables whose model sets updated_at explicitly are unaffected (recursive
// triggers are off by default in SQLite, so the inner UPDATE won't refire).
const UPDATED_TABLES = ['users', 'categories', 'games', 'coupons', 'carts', 'wishlists',
  'favourites', 'libraries', 'discovery_states', 'orders', 'refunds', 'reviews',
  'notifications', 'tokens', 'announcements', 'announcement_reads', 'groups',
  'community_posts', 'comments', 'discussions', 'discussion_replies',
  'friend_requests', 'blocks', 'conversations', 'game_activities',
  'install_records', 'reports'];
const TRIGGERS = UPDATED_TABLES.map((t) =>
  `CREATE TRIGGER IF NOT EXISTS trg_${t}_updated_at AFTER UPDATE ON \`${t}\` FOR EACH ROW BEGIN UPDATE \`${t}\` SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id; END`);

export async function initSchema(pool) {
  for (const ddl of TABLES) await pool.query(ddl);
  for (const ddl of INDEXES) await pool.query(ddl);
  for (const ddl of TRIGGERS) await pool.query(ddl);
}
export { TABLES, INDEXES, TRIGGERS };
