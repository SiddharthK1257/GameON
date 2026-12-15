// GameON MySQL schema (v1) — CREATE TABLE IF NOT EXISTS, applied every boot.
const TS = `created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`;

const TABLES = [
`CREATE TABLE IF NOT EXISTS users (
  id BIGINT NOT NULL AUTO_INCREMENT,
  username VARCHAR(20) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(40) NOT NULL DEFAULT '',
  bio VARCHAR(300) NOT NULL DEFAULT '',
  avatar_url TEXT, banner_url TEXT,
  country VARCHAR(100) NOT NULL DEFAULT '',
  role ENUM('user','admin') NOT NULL DEFAULT 'user',
  email_verified TINYINT(1) NOT NULL DEFAULT 0,
  email_verification_token VARCHAR(255) DEFAULT NULL,
  password_reset_token VARCHAR(255) DEFAULT NULL,
  password_reset_expires DATETIME DEFAULT NULL,
  banned TINYINT(1) NOT NULL DEFAULT 0,
  privacy_json JSON DEFAULT NULL,
  notification_prefs_json JSON DEFAULT NULL,
  last_active_at DATETIME DEFAULT NULL,
  ${TS},
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_last_active (last_active_at),
  KEY idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS categories (
  id BIGINT NOT NULL AUTO_INCREMENT,
  slug VARCHAR(80) NOT NULL, name VARCHAR(120) NOT NULL,
  description TEXT, icon VARCHAR(60) NOT NULL DEFAULT 'gamepad',
  accent VARCHAR(20) NOT NULL DEFAULT '#7c3aed', cover TEXT,
  \`order\` INT NOT NULL DEFAULT 0,
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_categories_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS games (
  id BIGINT NOT NULL AUTO_INCREMENT,
  slug VARCHAR(120) NOT NULL, title VARCHAR(255) NOT NULL,
  description LONGTEXT, short_description TEXT, cover_url TEXT, banner_url TEXT,
  screenshots_json JSON DEFAULT NULL, trailer_url TEXT,
  developer VARCHAR(255) NOT NULL DEFAULT '', publisher VARCHAR(255) NOT NULL DEFAULT '',
  release_date DATETIME DEFAULT NULL,
  category_slugs_json JSON DEFAULT NULL, tags_json JSON DEFAULT NULL, platforms_json JSON DEFAULT NULL,
  price INT NOT NULL DEFAULT 0, discount_percent INT NOT NULL DEFAULT 0,
  is_free TINYINT(1) NOT NULL DEFAULT 0,
  editions_json JSON DEFAULT NULL, dlc_json JSON DEFAULT NULL,
  available TINYINT(1) NOT NULL DEFAULT 1,
  single_player TINYINT(1) NOT NULL DEFAULT 1, multiplayer TINYINT(1) NOT NULL DEFAULT 0,
  rating_avg DOUBLE NOT NULL DEFAULT 0, rating_count INT NOT NULL DEFAULT 0,
  positive_percent INT NOT NULL DEFAULT 0, owners_count INT NOT NULL DEFAULT 0,
  external_id VARCHAR(80) DEFAULT NULL,
  source ENUM('seed','rawg') NOT NULL DEFAULT 'seed',
  sys_requirements_json JSON DEFAULT NULL,
  download_size_gb DOUBLE DEFAULT NULL,
  trailer_youtube_id VARCHAR(40) NOT NULL DEFAULT '',
  videos_json JSON DEFAULT NULL,
  featured TINYINT(1) NOT NULL DEFAULT 0, trending TINYINT(1) NOT NULL DEFAULT 0,
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_games_slug (slug),
  KEY idx_games_developer (developer), KEY idx_games_publisher (publisher),
  KEY idx_games_release_date (release_date), KEY idx_games_price (price),
  KEY idx_games_rating (rating_avg, rating_count), KEY idx_games_owners (owners_count),
  KEY idx_games_external (external_id), KEY idx_games_available (available)
  -- NOTE: no FULLTEXT index (search uses LIKE) so the schema also applies
  -- cleanly on TiDB Cloud, which does not support FULLTEXT indexes.
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS game_categories (
  game_id BIGINT NOT NULL, category_id BIGINT NOT NULL,
  PRIMARY KEY (game_id, category_id), KEY idx_game_categories_category (category_id),
  CONSTRAINT fk_game_categories_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE CASCADE,
  CONSTRAINT fk_game_categories_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS coupons (
  id BIGINT NOT NULL AUTO_INCREMENT,
  code VARCHAR(40) NOT NULL, type ENUM('percent','flat') NOT NULL,
  value INT NOT NULL DEFAULT 0, min_subtotal INT NOT NULL DEFAULT 0, max_discount INT NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1, expires_at DATETIME DEFAULT NULL,
  used_count INT NOT NULL DEFAULT 0, description VARCHAR(500) NOT NULL DEFAULT '',
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_coupons_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS carts (
  id BIGINT NOT NULL AUTO_INCREMENT, user_id BIGINT NOT NULL,
  items_json JSON DEFAULT NULL, coupon_code VARCHAR(40) DEFAULT NULL,
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_carts_user (user_id),
  CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS wishlists (
  id BIGINT NOT NULL AUTO_INCREMENT, user_id BIGINT NOT NULL,
  items_json JSON DEFAULT NULL,
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_wishlists_user (user_id),
  CONSTRAINT fk_wishlists_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS favourites (
  id BIGINT NOT NULL AUTO_INCREMENT, user_id BIGINT NOT NULL,
  games_json JSON DEFAULT NULL,
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_favourites_user (user_id),
  CONSTRAINT fk_favourites_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS libraries (
  id BIGINT NOT NULL AUTO_INCREMENT, user_id BIGINT NOT NULL,
  entries_json JSON DEFAULT NULL,
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_libraries_user (user_id),
  CONSTRAINT fk_libraries_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS discovery_states (
  id BIGINT NOT NULL AUTO_INCREMENT, user_id BIGINT NOT NULL,
  queue_json JSON DEFAULT NULL, generated_at DATETIME DEFAULT NULL,
  seen_json JSON DEFAULT NULL, interested_json JSON DEFAULT NULL, not_interested_json JSON DEFAULT NULL,
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_discovery_user (user_id),
  CONSTRAINT fk_discovery_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS orders (
  id BIGINT NOT NULL AUTO_INCREMENT,
  order_number VARCHAR(40) NOT NULL, user_id BIGINT NOT NULL,
  items_json JSON DEFAULT NULL,
  subtotal INT NOT NULL DEFAULT 0, discount INT NOT NULL DEFAULT 0,
  tax INT NOT NULL DEFAULT 0, total INT NOT NULL DEFAULT 0,
  coupon_code VARCHAR(40) DEFAULT NULL, coupon_discount INT NOT NULL DEFAULT 0,
  billing_json JSON DEFAULT NULL, payment_json JSON DEFAULT NULL,
  status ENUM('pending','paid','failed','refunded','cancelled') NOT NULL DEFAULT 'pending',
  invoice_number VARCHAR(60) DEFAULT NULL,
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_orders_number (order_number),
  KEY idx_orders_user (user_id), KEY idx_orders_status (status),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS refunds (
  id BIGINT NOT NULL AUTO_INCREMENT,
  order_id BIGINT NOT NULL, user_id BIGINT NOT NULL,
  reason VARCHAR(1000) NOT NULL, amount INT NOT NULL DEFAULT 0,
  status ENUM('pending','approved','rejected','processed') NOT NULL DEFAULT 'pending',
  admin_note TEXT, processed_by BIGINT DEFAULT NULL, processed_at DATETIME DEFAULT NULL,
  ${TS}, PRIMARY KEY (id),
  KEY idx_refunds_order (order_id), KEY idx_refunds_user (user_id), KEY idx_refunds_status (status),
  CONSTRAINT fk_refunds_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_refunds_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_refunds_processed_by FOREIGN KEY (processed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS reviews (
  id BIGINT NOT NULL AUTO_INCREMENT,
  game_id BIGINT NOT NULL, user_id BIGINT NOT NULL,
  rating INT NOT NULL, body TEXT NOT NULL,
  verified_owner TINYINT(1) NOT NULL DEFAULT 0,
  helpful_count INT NOT NULL DEFAULT 0, helpful_by_json JSON DEFAULT NULL,
  reported TINYINT(1) NOT NULL DEFAULT 0, report_count INT NOT NULL DEFAULT 0,
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_reviews_game_user (game_id, user_id),
  KEY idx_reviews_user (user_id), KEY idx_reviews_game_created (game_id, created_at),
  CONSTRAINT fk_reviews_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT NOT NULL AUTO_INCREMENT, user_id BIGINT NOT NULL,
  type VARCHAR(30) NOT NULL, title VARCHAR(255) NOT NULL, body TEXT,
  link VARCHAR(500) NOT NULL DEFAULT '', \`read\` TINYINT(1) NOT NULL DEFAULT 0,
  meta_json JSON DEFAULT NULL,
  ${TS}, PRIMARY KEY (id), KEY idx_notifications_user_read_created (user_id, \`read\`, created_at),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS tokens (
  id BIGINT NOT NULL AUTO_INCREMENT,
  token_hash VARCHAR(255) NOT NULL, user_id BIGINT NOT NULL,
  purpose ENUM('email-verify','password-reset') NOT NULL, expires_at DATETIME NOT NULL,
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_tokens_hash (token_hash),
  KEY idx_tokens_user (user_id), KEY idx_tokens_expires (expires_at),
  CONSTRAINT fk_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS announcements (
  id BIGINT NOT NULL AUTO_INCREMENT,
  title VARCHAR(140) NOT NULL, body TEXT, image_url TEXT,
  badge ENUM('news','sale','event','update','feature') NOT NULL DEFAULT 'news',
  link VARCHAR(500) NOT NULL DEFAULT '',
  important TINYINT(1) NOT NULL DEFAULT 0, published TINYINT(1) NOT NULL DEFAULT 0,
  starts_at DATETIME DEFAULT NULL, ends_at DATETIME DEFAULT NULL, published_at DATETIME DEFAULT NULL,
  created_by BIGINT DEFAULT NULL,
  ${TS}, PRIMARY KEY (id), KEY idx_announcements_published (published, published_at),
  CONSTRAINT fk_announcements_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS announcement_reads (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NOT NULL, announcement_id BIGINT NOT NULL,
  read_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_announcement_reads_pair (user_id, announcement_id),
  KEY idx_announcement_reads_announcement (announcement_id),
  CONSTRAINT fk_announcement_reads_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_announcement_reads_announcement FOREIGN KEY (announcement_id) REFERENCES announcements (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS \`groups\` (
  id BIGINT NOT NULL AUTO_INCREMENT,
  name VARCHAR(60) NOT NULL, slug VARCHAR(80) NOT NULL,
  description VARCHAR(1000) NOT NULL DEFAULT '', cover_url TEXT,
  game_id BIGINT DEFAULT NULL, owner_id BIGINT NOT NULL,
  admins_json JSON DEFAULT NULL, members_json JSON DEFAULT NULL, announcements_json JSON DEFAULT NULL,
  ${TS}, PRIMARY KEY (id),
  UNIQUE KEY uq_groups_name (name), UNIQUE KEY uq_groups_slug (slug),
  CONSTRAINT fk_groups_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE SET NULL,
  CONSTRAINT fk_groups_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS community_posts (
  id BIGINT NOT NULL AUTO_INCREMENT, author_id BIGINT NOT NULL,
  body TEXT NOT NULL, images_json JSON DEFAULT NULL, clips_json JSON DEFAULT NULL,
  game_id BIGINT DEFAULT NULL, group_id BIGINT DEFAULT NULL,
  likes_json JSON DEFAULT NULL,
  comment_count INT NOT NULL DEFAULT 0, share_count INT NOT NULL DEFAULT 0,
  reported TINYINT(1) NOT NULL DEFAULT 0, report_count INT NOT NULL DEFAULT 0,
  pinned TINYINT(1) NOT NULL DEFAULT 0,
  ${TS}, PRIMARY KEY (id),
  KEY idx_posts_author (author_id), KEY idx_posts_created (created_at),
  KEY idx_posts_game (game_id), KEY idx_posts_group (group_id),
  CONSTRAINT fk_posts_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_posts_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE SET NULL,
  CONSTRAINT fk_posts_group FOREIGN KEY (group_id) REFERENCES \`groups\` (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS comments (
  id BIGINT NOT NULL AUTO_INCREMENT,
  post_id BIGINT NOT NULL, author_id BIGINT NOT NULL, parent_id BIGINT DEFAULT NULL,
  body VARCHAR(2000) NOT NULL, edited TINYINT(1) NOT NULL DEFAULT 0,
  likes_json JSON DEFAULT NULL, reported TINYINT(1) NOT NULL DEFAULT 0,
  ${TS}, PRIMARY KEY (id),
  KEY idx_comments_post (post_id), KEY idx_comments_author (author_id), KEY idx_comments_parent (parent_id),
  CONSTRAINT fk_comments_post FOREIGN KEY (post_id) REFERENCES community_posts (id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_comments_parent FOREIGN KEY (parent_id) REFERENCES comments (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS discussions (
  id BIGINT NOT NULL AUTO_INCREMENT,
  game_id BIGINT NOT NULL, author_id BIGINT NOT NULL,
  title VARCHAR(200) NOT NULL, body TEXT NOT NULL,
  category ENUM('general','tips','bug','update','question') NOT NULL DEFAULT 'general',
  upvotes_json JSON DEFAULT NULL, reply_count INT NOT NULL DEFAULT 0,
  pinned TINYINT(1) NOT NULL DEFAULT 0, locked TINYINT(1) NOT NULL DEFAULT 0,
  ${TS}, PRIMARY KEY (id),
  KEY idx_discussions_game_created (game_id, created_at), KEY idx_discussions_author (author_id),
  CONSTRAINT fk_discussions_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE CASCADE,
  CONSTRAINT fk_discussions_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS discussion_replies (
  id BIGINT NOT NULL AUTO_INCREMENT,
  discussion_id BIGINT NOT NULL, author_id BIGINT NOT NULL,
  body TEXT NOT NULL, upvotes_json JSON DEFAULT NULL,
  ${TS}, PRIMARY KEY (id), KEY idx_replies_discussion (discussion_id),
  CONSTRAINT fk_replies_discussion FOREIGN KEY (discussion_id) REFERENCES discussions (id) ON DELETE CASCADE,
  CONSTRAINT fk_replies_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS friend_requests (
  id BIGINT NOT NULL AUTO_INCREMENT,
  requester_id BIGINT NOT NULL, recipient_id BIGINT NOT NULL,
  status ENUM('pending','accepted','declined') NOT NULL DEFAULT 'pending',
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_friend_requests_pair (requester_id, recipient_id),
  KEY idx_friend_requests_recipient (recipient_id), KEY idx_friend_requests_status (status),
  CONSTRAINT fk_friend_requests_requester FOREIGN KEY (requester_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_friend_requests_recipient FOREIGN KEY (recipient_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS blocks (
  id BIGINT NOT NULL AUTO_INCREMENT,
  blocker_id BIGINT NOT NULL, blocked_id BIGINT NOT NULL,
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_blocks_pair (blocker_id, blocked_id),
  CONSTRAINT fk_blocks_blocker FOREIGN KEY (blocker_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_blocks_blocked FOREIGN KEY (blocked_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS conversations (
  id BIGINT NOT NULL AUTO_INCREMENT,
  type ENUM('direct','group') NOT NULL DEFAULT 'direct',
  participants_json JSON DEFAULT NULL, name VARCHAR(255) NOT NULL DEFAULT '',
  avatar_url TEXT, created_by BIGINT DEFAULT NULL, last_message_json JSON DEFAULT NULL,
  ${TS}, PRIMARY KEY (id), KEY idx_conversations_updated (updated_at),
  CONSTRAINT fk_conversations_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS messages (
  id BIGINT NOT NULL AUTO_INCREMENT,
  conversation_id BIGINT NOT NULL, sender_id BIGINT NOT NULL,
  body VARCHAR(4000) NOT NULL DEFAULT '', image_url TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id), KEY idx_messages_conversation_created (conversation_id, created_at),
  CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS game_activities (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NOT NULL, game_id BIGINT NOT NULL,
  action ENUM('launched','played','purchased','added','completed','note','claimed','viewed') NOT NULL,
  minutes INT NOT NULL DEFAULT 0, detail VARCHAR(500) NOT NULL DEFAULT '',
  ${TS}, PRIMARY KEY (id),
  KEY idx_game_activities_user_created (user_id, created_at), KEY idx_game_activities_game (game_id),
  CONSTRAINT fk_game_activities_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_game_activities_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

`CREATE TABLE IF NOT EXISTS install_records (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NOT NULL, game_id BIGINT NOT NULL,
  status ENUM('not_installed','queued','installing','installed','update_available') NOT NULL DEFAULT 'not_installed',
  install_dir VARCHAR(500) NOT NULL DEFAULT '', installed_at DATETIME DEFAULT NULL,
  notes VARCHAR(300) NOT NULL DEFAULT '',
  ${TS}, PRIMARY KEY (id), UNIQUE KEY uq_install_records_pair (user_id, game_id),
  CONSTRAINT fk_install_records_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_install_records_game FOREIGN KEY (game_id) REFERENCES games (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

// Polymorphic moderation reports: target_id has no single FK by design.
`CREATE TABLE IF NOT EXISTS reports (
  id BIGINT NOT NULL AUTO_INCREMENT, reporter_id BIGINT NOT NULL,
  target_type ENUM('post','comment','review','user','discussion') NOT NULL,
  target_id BIGINT NOT NULL,
  reason ENUM('spam','harassment','inappropriate','cheating','other') NOT NULL,
  details VARCHAR(1000) NOT NULL DEFAULT '',
  status ENUM('open','resolved','dismissed') NOT NULL DEFAULT 'open',
  resolved_by BIGINT DEFAULT NULL, resolution_note VARCHAR(1000) NOT NULL DEFAULT '',
  ${TS}, PRIMARY KEY (id),
  KEY idx_reports_status_created (status, created_at), KEY idx_reports_target (target_type, target_id),
  CONSTRAINT fk_reports_reporter FOREIGN KEY (reporter_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_reports_resolved_by FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function initSchema(pool) {
  for (const ddl of TABLES) await pool.query(ddl);
}
export { TABLES };
