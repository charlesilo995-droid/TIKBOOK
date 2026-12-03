-- Current production TIKBOOK D1 schema snapshot (2026-12-02).
-- Schema only; no user records or private content included.
-- For a fresh database only. Never apply directly to production without a reviewed migration plan.
PRAGMA foreign_keys = ON;

CREATE TABLE ad_campaigns (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,title TEXT NOT NULL,asset_type TEXT NOT NULL,asset_url TEXT NOT NULL,objective TEXT NOT NULL,platforms_json TEXT NOT NULL,budget_minor INTEGER NOT NULL,currency TEXT NOT NULL,country TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending_review',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE announcement_reads (user_id TEXT NOT NULL,announcement_id TEXT NOT NULL,read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,announcement_id));

CREATE TABLE auto_content_queue (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '', video_url TEXT NOT NULL, media_type TEXT NOT NULL DEFAULT 'video' CHECK(media_type IN ('image','video')), scheduled_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','publishing','published','cancelled')), post_id TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, published_at TEXT);

CREATE TABLE bookmarks (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id,post_id));

CREATE TABLE comments (
 id TEXT PRIMARY KEY,
 post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 body TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE content_reports (id TEXT PRIMARY KEY,reporter_id TEXT NOT NULL,target_type TEXT NOT NULL CHECK(target_type IN ('post','user')),target_id TEXT NOT NULL,reason TEXT NOT NULL,details TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'open',review_note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,reviewed_at TEXT);

CREATE TABLE creator_program_config (id INTEGER PRIMARY KEY CHECK(id=1),config_json TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE creator_verification_requests (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,creator_name TEXT NOT NULL,category TEXT NOT NULL,proof_url TEXT NOT NULL,statement TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',review_note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,reviewed_at TEXT);

CREATE TABLE external_ad_drafts (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,headline TEXT NOT NULL,description TEXT NOT NULL,destination_url TEXT NOT NULL,placements_json TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE follow_requests (id TEXT PRIMARY KEY, requester_id TEXT NOT NULL, target_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(requester_id,target_id));

CREATE TABLE follows (
 follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 followed_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (follower_id, followed_id),
 CHECK (follower_id <> followed_id)
);

CREATE TABLE founder_content (id TEXT PRIMARY KEY,kind TEXT NOT NULL CHECK(kind IN ('featured_post','announcement')),post_id TEXT,title TEXT NOT NULL DEFAULT '',body TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','queued')),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(kind,post_id));

CREATE TABLE hashtags (id TEXT PRIMARY KEY, tag TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE likes (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (user_id, post_id)
);

CREATE TABLE live_rooms (id TEXT PRIMARY KEY,host_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,audience TEXT NOT NULL DEFAULT 'public',category TEXT NOT NULL DEFAULT 'General',status TEXT NOT NULL DEFAULT 'ready',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, settings_json TEXT NOT NULL DEFAULT '{}', planned_start TEXT);

CREATE TABLE login_activity (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,activity TEXT NOT NULL,device_label TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE messages (id TEXT PRIMARY KEY, sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000), created_at TEXT NOT NULL DEFAULT (datetime('now')), read_at TEXT, CHECK(sender_id <> recipient_id));

CREATE TABLE notifications (id TEXT PRIMARY KEY, recipient_id TEXT NOT NULL, actor_id TEXT NOT NULL, type TEXT NOT NULL, post_id TEXT, message TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), read_at TEXT);

CREATE TABLE order_items (id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, product_id TEXT NOT NULL REFERENCES products(id), product_title TEXT NOT NULL, unit_price_minor INTEGER NOT NULL, quantity INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE orders (id TEXT PRIMARY KEY, buyer_id TEXT NOT NULL REFERENCES users(id), seller_id TEXT NOT NULL REFERENCES users(id), shop_id TEXT NOT NULL REFERENCES shops(id), total_minor INTEGER NOT NULL CHECK(total_minor>0), currency TEXT NOT NULL CHECK(currency IN ('NGN','USD')), quantity INTEGER NOT NULL CHECK(quantity>0), status TEXT NOT NULL DEFAULT 'pending_payment' CHECK(status IN ('pending_payment','paid','processing','shipped','delivered','cancelled','refunded')), payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','pending','paid','failed','refunded')), payment_provider TEXT, payment_reference TEXT, shipping_address TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE pinned_posts (user_id TEXT NOT NULL,post_id TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,post_id));

CREATE TABLE post_hashtags (post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, hashtag_id TEXT NOT NULL REFERENCES hashtags(id) ON DELETE CASCADE, PRIMARY KEY(post_id,hashtag_id));

CREATE TABLE post_views (id TEXT PRIMARY KEY, post_id TEXT NOT NULL, viewer_key TEXT NOT NULL, watch_seconds INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), viewer_user_id TEXT, eligible INTEGER NOT NULL DEFAULT 0, review_reason TEXT NOT NULL DEFAULT 'legacy_or_unverified', UNIQUE(post_id,viewer_key));

CREATE TABLE posts (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 body TEXT NOT NULL DEFAULT '',
 media_key TEXT,
 media_type TEXT CHECK (media_type IN ('image','video') OR media_type IS NULL),
 visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','followers','private')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
, location TEXT, sound_url TEXT, comment_permission TEXT NOT NULL DEFAULT 'everyone');

CREATE TABLE products (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT 'General', price_minor INTEGER NOT NULL CHECK(price_minor>0), currency TEXT NOT NULL CHECK(currency IN ('NGN','USD')), stock INTEGER NOT NULL DEFAULT 0 CHECK(stock>=0), media_url TEXT, media_type TEXT CHECK(media_type IN ('image','video') OR media_type IS NULL), is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE referral_codes (user_id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE referral_events (id TEXT PRIMARY KEY, referrer_user_id TEXT NOT NULL, event_type TEXT NOT NULL CHECK(event_type IN ('click','install','signup')), visitor_key TEXT, referred_user_id TEXT UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(referrer_user_id,event_type,visitor_key));

CREATE TABLE reports (
 id TEXT PRIMARY KEY,
 reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 target_type TEXT NOT NULL CHECK (target_type IN ('user','post','comment')),
 target_id TEXT NOT NULL,
 reason TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE reposts (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, caption TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id,post_id));

CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE shops (id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, shop_name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, description TEXT NOT NULL DEFAULT '', country TEXT NOT NULL CHECK(country IN ('NG','US')), currency TEXT NOT NULL CHECK(currency IN ('NGN','USD')), contact_email TEXT, contact_phone TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE sounds (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, artist TEXT NOT NULL DEFAULT '', audio_url TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE stories (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL DEFAULT '', media_key TEXT, media_type TEXT CHECK (media_type IN ('image','video') OR media_type IS NULL), expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, location TEXT, sound_url TEXT);

CREATE TABLE support_tickets (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,subject TEXT NOT NULL,category TEXT NOT NULL,message TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','resolved')),staff_reply TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE user_blocks (blocker_id TEXT NOT NULL, blocked_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(blocker_id, blocked_id), CHECK(blocker_id <> blocked_id));

CREATE TABLE users (
 id TEXT PRIMARY KEY,
 email TEXT NOT NULL UNIQUE,
 username TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,
 display_name TEXT NOT NULL,
 bio TEXT NOT NULL DEFAULT '',
 avatar_key TEXT,
 is_verified INTEGER NOT NULL DEFAULT 0 CHECK (is_verified IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
, account_visibility TEXT NOT NULL DEFAULT 'public', seller_enabled INTEGER NOT NULL DEFAULT 0, cover_url TEXT, creator_category TEXT NOT NULL DEFAULT '', website_url TEXT NOT NULL DEFAULT '', instagram_url TEXT NOT NULL DEFAULT '', tiktok_url TEXT NOT NULL DEFAULT '', youtube_url TEXT NOT NULL DEFAULT '', account_type TEXT NOT NULL DEFAULT 'personal', contact_email TEXT NOT NULL DEFAULT '', date_of_birth TEXT);

CREATE INDEX idx_comments_post_id ON comments(post_id, created_at);

CREATE INDEX idx_follows_followed_id ON follows(followed_id);

CREATE INDEX idx_messages_recipient_sender_time ON messages(recipient_id, sender_id, created_at);

CREATE INDEX idx_messages_sender_recipient_time ON messages(sender_id, recipient_id, created_at);

CREATE INDEX idx_notifications_recipient_created ON notifications(recipient_id,created_at DESC);

CREATE INDEX idx_posts_created_at ON posts(created_at DESC);

CREATE INDEX idx_posts_user_id ON posts(user_id, created_at DESC);

CREATE INDEX idx_sessions_expires_at ON sessions(expires_at);

CREATE INDEX idx_sessions_user_id ON sessions(user_id);

CREATE INDEX idx_stories_expiry ON stories(expires_at, created_at);

CREATE INDEX orders_buyer_created ON orders(buyer_id, created_at DESC);

CREATE INDEX orders_seller_created ON orders(seller_id, created_at DESC);

CREATE INDEX products_shop_created ON products(shop_id, is_active, created_at DESC);
