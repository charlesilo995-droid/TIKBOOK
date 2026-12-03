const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
const corsHeaders = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS", "access-control-allow-headers": "Content-Type, Authorization", "access-control-max-age": "86400" };
const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
const unhex = value => new Uint8Array(value.match(/.{2}/g).map(x => parseInt(x, 16)));
async function digest(value) { return hex(await crypto.subtle.digest("SHA-256", encoder.encode(value))); }
async function createMentionNotifications(env,content,actorId,postId,message){
 const tags=[...new Set((String(content||"").match(/@([a-z0-9_.-]{2,30})/gi)||[]).map(x=>x.slice(1).toLowerCase()))].filter(Boolean).slice(0,10);
 for(const username of tags){
  const target=await env.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE").bind(username).first();
  if(target&&target.id!==actorId)await env.DB.prepare("INSERT INTO notifications(id,recipient_id,actor_id,type,post_id,message) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),target.id,actorId,"mention",postId||null,message).run();
 }
}
async function ensureReferralTables(env){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS referral_codes (user_id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS referral_events (id TEXT PRIMARY KEY, referrer_user_id TEXT NOT NULL, event_type TEXT NOT NULL CHECK(event_type IN ('click','install','signup')), visitor_key TEXT, referred_user_id TEXT UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(referrer_user_id,event_type,visitor_key))").run();
}
async function hashPassword(password, saltHex) {
  const salt = saltHex ? unhex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256);
  return { salt: hex(salt), hash: hex(bits) };
}
async function verifyPassword(password, stored) {
  const [salt, expected] = String(stored || "").split(":");
  if (!salt || !expected) return false;
  const actual = await hashPassword(password, salt);
  return actual.hash === expected;
}
function publicUser(row) {
  const accountType = ['personal','creator','business'].includes(row.account_type) ? row.account_type : 'personal';
  return { id: row.id, email: row.email, username: row.username, displayName: row.display_name, bio: row.bio || "", avatarKey: row.avatar_key || null, coverUrl: row.cover_url || null, creatorCategory: row.creator_category || "", websiteUrl: row.website_url || "", instagramUrl: row.instagram_url || "", tiktokUrl: row.tiktok_url || "", youtubeUrl: row.youtube_url || "", isVerified: Boolean(row.is_verified), createdAt: row.created_at, accountVisibility: row.account_visibility || "public", sellerEnabled: Boolean(row.seller_enabled), accountType, contactEmail: row.contact_email || "" };
}
async function ensureLoginActivityTable(env){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS login_activity (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,activity TEXT NOT NULL,device_label TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
}
function loginDeviceLabel(request){
 const ua=String(request.headers.get("user-agent")||"").slice(0,500);
 const device=/Android/i.test(ua)?"Android":/iPhone|iPad|iPod/i.test(ua)?"iPhone/iPad":/Windows/i.test(ua)?"Windows":/Macintosh|Mac OS/i.test(ua)?"Mac":/Linux/i.test(ua)?"Linux":"Unknown device";
 const browser=/Edg/i.test(ua)?"Edge":/Chrome/i.test(ua)&&!/Edg/i.test(ua)?"Chrome":/Firefox/i.test(ua)?"Firefox":/Safari/i.test(ua)&&!/Chrome/i.test(ua)?"Safari":"Browser";
 return device+" · "+browser;
}
async function recordLoginActivity(env,request,userId,activity){
 await ensureLoginActivityTable(env);
 await env.DB.prepare("INSERT INTO login_activity(id,user_id,activity,device_label) VALUES(?,?,?,?)").bind(crypto.randomUUID(),userId,activity,loginDeviceLabel(request)).run();
}
async function createSession(env, userId) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await digest(token);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), userId, tokenHash, expiresAt).run();
  return { token, expiresAt };
}
async function authenticatedUser(request, env) {
  const match = (request.headers.get("authorization") || "").match(/^Bearer\s+([a-f0-9]{64})$/i);
  if (!match) return null;
  const tokenHash = await digest(match[1]);
  return await env.DB.prepare("SELECT u.id, u.email, u.username, u.display_name, u.bio, u.avatar_key, u.cover_url, u.creator_category, u.website_url, u.instagram_url, u.tiktok_url, u.youtube_url, u.is_verified, u.created_at, u.account_visibility, u.seller_enabled, u.account_type, u.contact_email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?").bind(tokenHash, new Date().toISOString()).first();
}
export default {
 async scheduled(controller, env, ctx) {
  const due=await env.DB.prepare("SELECT id,owner_id,caption,video_url,media_type FROM auto_content_queue WHERE status='scheduled' AND datetime(scheduled_at)<=datetime('now') ORDER BY scheduled_at ASC LIMIT 20").all();
  for(const item of (due.results||[])){
   const claim=await env.DB.prepare("UPDATE auto_content_queue SET status='publishing' WHERE id=? AND status='scheduled'").bind(item.id).run();
   if(!claim.meta||claim.meta.changes!==1)continue;
   try{const studio=await env.DB.prepare("SELECT id FROM users WHERE username='tikbookstudio' COLLATE NOCASE LIMIT 1").first();const postId=crypto.randomUUID();const mediaType=item.media_type==="image"?"image":"video";await env.DB.prepare("INSERT INTO posts(id,user_id,body,media_key,media_type,visibility,comment_permission) VALUES(?,?,?,?,?,'public','everyone')").bind(postId,studio?.id||item.owner_id,item.caption,item.video_url,mediaType).run();await env.DB.prepare("UPDATE auto_content_queue SET status='published',post_id=?,published_at=CURRENT_TIMESTAMP WHERE id=? AND status='publishing'").bind(postId,item.id).run();}
   catch(error){console.error('AUTO_PUBLISH_FAILED',item.id,error?.message||error);await env.DB.prepare("UPDATE auto_content_queue SET status='scheduled' WHERE id=? AND status='publishing'").bind(item.id).run();}
  }
 },
 async fetch(request, env) {
  const url = new URL(request.url), path = url.pathname;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  const userCols = await env.DB.prepare("PRAGMA table_info(users)").all();
  const userColNames = (userCols.results || []).map(c => c.name);
  if (!userColNames.includes("account_type")) await env.DB.prepare("ALTER TABLE users ADD COLUMN account_type TEXT NOT NULL DEFAULT 'personal'").run();
  if (!userColNames.includes("contact_email")) await env.DB.prepare("ALTER TABLE users ADD COLUMN contact_email TEXT NOT NULL DEFAULT ''").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS creator_verification_requests (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,creator_name TEXT NOT NULL,category TEXT NOT NULL,proof_url TEXT NOT NULL,statement TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',review_note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,reviewed_at TEXT)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS user_blocks (blocker_id TEXT NOT NULL,blocked_id TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(blocker_id,blocked_id),CHECK(blocker_id<>blocked_id))").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS post_views (id TEXT PRIMARY KEY, post_id TEXT NOT NULL, viewer_key TEXT NOT NULL, watch_seconds INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(post_id,viewer_key))").run();
  const viewColumns=await env.DB.prepare("PRAGMA table_info(post_views)").all();
  const viewColumnNames=(viewColumns.results||[]).map(c=>c.name);
  if(!viewColumnNames.includes("viewer_user_id"))await env.DB.prepare("ALTER TABLE post_views ADD COLUMN viewer_user_id TEXT").run();
  if(!viewColumnNames.includes("eligible"))await env.DB.prepare("ALTER TABLE post_views ADD COLUMN eligible INTEGER NOT NULL DEFAULT 0").run();
  if(!viewColumnNames.includes("review_reason"))await env.DB.prepare("ALTER TABLE post_views ADD COLUMN review_reason TEXT NOT NULL DEFAULT 'legacy_or_unverified'").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS creator_program_config (id INTEGER PRIMARY KEY CHECK(id=1),config_json TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS founder_content (id TEXT PRIMARY KEY,kind TEXT NOT NULL CHECK(kind IN ('featured_post','announcement')),post_id TEXT,title TEXT NOT NULL DEFAULT '',body TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','queued')),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(kind,post_id))").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS announcement_reads (user_id TEXT NOT NULL,announcement_id TEXT NOT NULL,read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,announcement_id))").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS support_tickets (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,subject TEXT NOT NULL,category TEXT NOT NULL,message TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','resolved')),staff_reply TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
  const draftProgram={status:"pending_review",minFollowers:1000,minViews30Days:10000,minPublicPosts:10,minAccountAgeDays:30,requireVerified:false};
  await env.DB.prepare("INSERT OR IGNORE INTO creator_program_config(id,config_json) VALUES(1,?)").bind(JSON.stringify(draftProgram)).run();
  if (["/", "/health", "/api/health"].includes(path)) {
   if (request.method !== "GET") return json({ ok:false, error:"Method not allowed" },405,corsHeaders);
   try {
    const result = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE '_cf_%' ORDER BY name").all();
    return json({ ok:true, service:"TIKBOOK API", database:"connected", tables:(result.results || []).map(row=>row.name), timestamp:new Date().toISOString() },200,corsHeaders);
   } catch { return json({ ok:false, service:"TIKBOOK API", database:"error" },500,corsHeaders); }
  }
  let stage = "request";
  try {

   if(path==="/api/social/supabase-status"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);
    if(!user)return json({ok:false,error:"Sign in to check the social database connection"},401,corsHeaders);
    if(!env.SUPABASE_SECRET_KEY)return json({ok:false,configured:false,connected:false,error:"The Supabase secret is missing from the tikbook-api Worker settings."},503,corsHeaders);
    try{
     const check=await fetch("https://wtwzevtmavsjjbetbath.supabase.co/rest/v1/social_users?select=id&limit=1",{method:"GET",headers:{apikey:String(env.SUPABASE_SECRET_KEY).trim(),authorization:"Bearer "+String(env.SUPABASE_SECRET_KEY).trim(),accept:"application/json"}});
     if(!check.ok){
      const raw=await check.text();
      let detail={};
      try{const parsed=JSON.parse(raw);detail={code:typeof parsed.code==="string"?parsed.code.slice(0,80):undefined,message:typeof parsed.message==="string"?parsed.message.slice(0,300):undefined,hint:typeof parsed.hint==="string"?parsed.hint.slice(0,200):undefined};}
      catch{detail={message:raw.slice(0,250)};}
      console.error("SUPABASE_SOCIAL_CONNECTION_FAILED",check.status,detail.code||"",detail.message||"");
      return json({ok:false,configured:true,connected:false,status:check.status,details:detail,error:"Supabase connection failed. See the safe diagnostic details."},502,corsHeaders);
     }
     return json({ok:true,configured:true,connected:true,message:"TIKBOOK is securely connected to the social database."},200,corsHeaders);
    }catch(error){
     console.error("SUPABASE_SOCIAL_CONNECTION_ERROR",error?.message||"unknown");
     return json({ok:false,configured:true,connected:false,error:"TIKBOOK could not reach Supabase. Try again shortly."},502,corsHeaders);
    }
   }
   if(path==="/api/blocks"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to manage blocked accounts"},401,corsHeaders);
    const rows=await env.DB.prepare("SELECT u.id,u.username,u.display_name,u.avatar_key,b.created_at FROM user_blocks b JOIN users u ON u.id=b.blocked_id WHERE b.blocker_id=? ORDER BY b.created_at DESC").bind(user.id).all();
    return json({ok:true,blocked:rows.results||[]},200,corsHeaders);
   }
   const blockRoute=path.match(/^\/api\/users\/([a-f0-9-]+)\/block$/i);
   if(blockRoute&&(request.method==="POST"||request.method==="DELETE")){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to manage blocked accounts"},401,corsHeaders);
    const targetId=blockRoute[1];if(targetId===user.id)return json({ok:false,error:"You cannot block your own account"},400,corsHeaders);
    const target=await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(targetId).first();if(!target)return json({ok:false,error:"Account not found"},404,corsHeaders);
    if(request.method==="POST"){
     await env.DB.prepare("INSERT OR IGNORE INTO user_blocks(blocker_id,blocked_id) VALUES(?,?)").bind(user.id,targetId).run();
     await env.DB.prepare("DELETE FROM follows WHERE (follower_id=? AND followed_id=?) OR (follower_id=? AND followed_id=?)").bind(user.id,targetId,targetId,user.id).run();
     await env.DB.prepare("DELETE FROM follow_requests WHERE (requester_id=? AND target_id=?) OR (requester_id=? AND target_id=?)").bind(user.id,targetId,targetId,user.id).run();
     return json({ok:true,blocked:true},200,corsHeaders);
    }
    await env.DB.prepare("DELETE FROM user_blocks WHERE blocker_id=? AND blocked_id=?").bind(user.id,targetId).run();
    return json({ok:true,blocked:false},200,corsHeaders);
   }
   if(path==="/api/notifications"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view notifications"},401,corsHeaders);
    const rows=await env.DB.prepare("SELECT n.id,n.type,n.post_id,n.message,n.created_at,n.read_at,u.username,u.display_name AS actor_display_name FROM notifications n JOIN users u ON u.id=n.actor_id WHERE n.recipient_id=? ORDER BY n.created_at DESC LIMIT 100").bind(user.id).all();
    const announcements=await env.DB.prepare("SELECT a.id,a.title,a.body,a.created_at,r.read_at FROM founder_content a LEFT JOIN announcement_reads r ON r.announcement_id=a.id AND r.user_id=? WHERE a.kind='announcement' AND a.status='queued' ORDER BY a.created_at DESC LIMIT 20").bind(user.id).all();
    const announcementItems=(announcements.results||[]).map(a=>({id:"announcement:"+a.id,type:"announcement",post_id:null,message:(a.title?a.title+": ":"")+a.body,created_at:a.created_at,read_at:a.read_at||null,username:"tikbook",actor_display_name:"TIKBOOK"}));
    const allItems=[...(rows.results||[]),...announcementItems].sort((a,b)=>new Date(String(b.created_at||"").replace(" ","T")+"Z")-new Date(String(a.created_at||"").replace(" ","T")+"Z")).slice(0,120);
    const unread=await env.DB.prepare("SELECT COUNT(*) AS count FROM notifications WHERE recipient_id=? AND read_at IS NULL").bind(user.id).first();
    const announcementUnread=announcementItems.filter(item=>!item.read_at).length;
    const grouped=await env.DB.prepare("SELECT type,COUNT(*) AS count FROM notifications WHERE recipient_id=? AND read_at IS NULL GROUP BY type").bind(user.id).all();
    const unreadByType={};for(const item of grouped.results||[])unreadByType[item.type]=item.count;unreadByType.announcement=announcementUnread;
    return json({ok:true,notifications:allItems,unreadCount:(unread?.count||0)+announcementUnread,unreadByType},200,corsHeaders);
   }
   if(path==="/api/notifications/read"&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to update notifications"},401,corsHeaders);
    let body={};try{body=await request.json()}catch{}
    if(body.all){
     await env.DB.prepare("UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE recipient_id=? AND read_at IS NULL").bind(user.id).run();
     await env.DB.prepare("INSERT OR IGNORE INTO announcement_reads(user_id,announcement_id) SELECT ?,id FROM founder_content WHERE kind='announcement' AND status='queued'").bind(user.id).run();
    }else if(body.id){
     const id=String(body.id);
     if(id.startsWith("announcement:"))await env.DB.prepare("INSERT OR IGNORE INTO announcement_reads(user_id,announcement_id) SELECT ?,id FROM founder_content WHERE id=? AND kind='announcement' AND status='queued'").bind(user.id,id.slice(13)).run();
     else await env.DB.prepare("UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE id=? AND recipient_id=?").bind(id,user.id).run();
    }
    return json({ok:true},200,corsHeaders);
   }
   if(path==="/api/stories"&&request.method==="GET"){
    const viewer=await authenticatedUser(request,env);const rows=await env.DB.prepare("SELECT s.id,s.user_id,s.body,s.media_key,s.media_type,s.sound_url,s.location,s.created_at,s.expires_at,u.username,u.display_name,u.avatar_key FROM stories s JOIN users u ON u.id=s.user_id WHERE s.expires_at>? AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) AND (u.account_visibility='public' OR u.username='tikbookstudio' OR (u.account_visibility='private' AND EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=u.id)) OR u.id=?) ORDER BY s.created_at DESC LIMIT 100").bind(new Date().toISOString(),viewer?.id||"",viewer?.id||"",viewer?.id||"",viewer?.id||"").all();
    return json({ok:true,stories:rows.results||[]},200,corsHeaders);
   }
   if(path==="/api/stories"&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to publish a story"},401,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid JSON body"},400,corsHeaders)}
    const content=String(body.body||"").trim(),mediaKey=String(body.mediaUrl||"").trim(),mediaType=body.mediaType==="video"?"video":body.mediaType==="image"?"image":null,location=String(body.location||"").trim().slice(0,80),soundUrl=String(body.soundUrl||"").trim();
    if(soundUrl&&!soundUrl.startsWith("https://"))return json({ok:false,error:"Sound must be a secure HTTPS audio link"},400,corsHeaders);
    if(content.length>500||(!content&&!mediaKey))return json({ok:false,error:"Add story text or media. Text limit is 500 characters."},400,corsHeaders);
    if(mediaKey&&(!mediaKey.startsWith("https://")||!mediaType))return json({ok:false,error:"Story media must be an HTTPS image or video URL."},400,corsHeaders);
    const id=crypto.randomUUID(),expires=new Date(Date.now()+24*60*60*1000).toISOString();
    await env.DB.prepare("INSERT INTO stories(id,user_id,body,media_key,media_type,location,sound_url,expires_at) VALUES(?,?,?,?,?,?,?,?)").bind(id,user.id,content,mediaKey||null,mediaType,location||null,soundUrl||null,expires).run();
    return json({ok:true,story:{id,body:content,media_key:mediaKey||null,media_type:mediaType,location:location||null,expires_at:expires}},201,corsHeaders);
   }
   if(path==="/api/bookmarks"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view bookmarks"},401,corsHeaders);
    const rows=await env.DB.prepare("SELECT p.id,p.user_id,p.body,p.location,p.media_key,p.media_type,p.sound_url,p.created_at,u.username,u.display_name,u.avatar_key,u.is_verified,(u.id=(SELECT id FROM users ORDER BY created_at ASC LIMIT 1)) AS is_founder,(SELECT COUNT(*) FROM post_views pv WHERE pv.post_id=p.id) AS view_count,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS like_count,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comment_count,1 AS bookmarked FROM bookmarks b JOIN posts p ON p.id=b.post_id JOIN users u ON u.id=p.user_id WHERE b.user_id=? ORDER BY b.created_at DESC LIMIT 100").bind(user.id).all();
    return json({ok:true,posts:rows.results||[]},200,corsHeaders);
   }
   const bookmarkRoute=path.match(/^\/api\/posts\/([a-f0-9-]+)\/bookmark$/i);
   if(bookmarkRoute&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to save posts"},401,corsHeaders);
    const postId=bookmarkRoute[1];if(!(await canViewPostForInteraction(postId,user.id)))return json({ok:false,error:"Post not found or unavailable"},404,corsHeaders);
    const prior=await env.DB.prepare("SELECT 1 AS yes FROM bookmarks WHERE user_id=? AND post_id=?").bind(user.id,postId).first();
    if(prior)await env.DB.prepare("DELETE FROM bookmarks WHERE user_id=? AND post_id=?").bind(user.id,postId).run();else await env.DB.prepare("INSERT INTO bookmarks(user_id,post_id) VALUES(?,?)").bind(user.id,postId).run();
    const saveCount=await env.DB.prepare("SELECT COUNT(*) AS count FROM bookmarks WHERE post_id=?").bind(postId).first();
    return json({ok:true,bookmarked:!prior,saveCount:saveCount?.count||0},200,corsHeaders);
   }
   const repostRoute=path.match(/^\/api\/posts\/([a-f0-9-]+)\/repost$/i);
   if(repostRoute&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to repost"},401,corsHeaders);
    const postId=repostRoute[1];if(!(await canViewPostForInteraction(postId,user.id)))return json({ok:false,error:"Post not found or unavailable"},404,corsHeaders);
    const prior=await env.DB.prepare("SELECT 1 AS yes FROM reposts WHERE user_id=? AND post_id=?").bind(user.id,postId).first();
    if(prior)await env.DB.prepare("DELETE FROM reposts WHERE user_id=? AND post_id=?").bind(user.id,postId).run();else {await env.DB.prepare("INSERT INTO reposts(user_id,post_id) VALUES(?,?)").bind(user.id,postId).run();const owner=await env.DB.prepare("SELECT user_id FROM posts WHERE id=?").bind(postId).first();if(owner&&owner.user_id!==user.id)await env.DB.prepare("INSERT INTO notifications(id,recipient_id,actor_id,type,post_id,message) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),owner.user_id,user.id,"repost",postId,"reposted your post").run();}
    const count=await env.DB.prepare("SELECT COUNT(*) AS count FROM reposts WHERE post_id=?").bind(postId).first();
    return json({ok:true,reposted:!prior,repostCount:count.count},200,corsHeaders);
   }
   if(path==="/api/hashtags/trending"&&request.method==="GET"){
    const rows=await env.DB.prepare("SELECT h.tag,COUNT(ph.post_id) AS post_count FROM hashtags h JOIN post_hashtags ph ON ph.hashtag_id=h.id JOIN posts p ON p.id=ph.post_id WHERE p.visibility='public' GROUP BY h.id,h.tag ORDER BY post_count DESC,h.tag ASC LIMIT 20").all();
    return json({ok:true,hashtags:rows.results||[]},200,corsHeaders);
   }
   const hashtagRoute=path.match(/^\/api\/hashtags\/([a-z0-9_]{1,40})$/i);
   if(hashtagRoute&&request.method==="GET"){
    const tag=hashtagRoute[1].toLowerCase();
    const viewer=await authenticatedUser(request,env);const rows=await env.DB.prepare("SELECT p.id,p.user_id,p.body,p.location,p.media_key,p.media_type,p.sound_url,p.created_at,u.username,u.display_name,u.avatar_key,u.is_verified,(u.id=(SELECT id FROM users ORDER BY created_at ASC LIMIT 1)) AS is_founder,(SELECT COUNT(*) FROM post_views pv WHERE pv.post_id=p.id) AS view_count,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS like_count,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comment_count,(SELECT COUNT(*) FROM reposts r WHERE r.post_id=p.id) AS repost_count FROM hashtags h JOIN post_hashtags ph ON ph.hashtag_id=h.id JOIN posts p ON p.id=ph.post_id JOIN users u ON u.id=p.user_id WHERE h.tag=? AND p.visibility='public' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) AND (u.account_visibility='public' OR u.username='tikbookstudio' OR (u.account_visibility='private' AND EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=u.id)) OR u.id=?) ORDER BY p.created_at DESC LIMIT 50").bind(tag,viewer?.id||"",viewer?.id||"",viewer?.id||"",viewer?.id||"").all();
    return json({ok:true,tag,posts:rows.results||[]},200,corsHeaders);
   }
   if(path==="/api/sounds"&&request.method==="GET"){
    const rows=await env.DB.prepare("SELECT s.id,s.title,s.artist,s.audio_url,s.created_at,u.username,u.display_name FROM sounds s JOIN users u ON u.id=s.user_id ORDER BY s.created_at DESC LIMIT 100").all();
    return json({ok:true,sounds:rows.results||[]},200,corsHeaders);
   }
   if(path==="/api/sounds"&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to add a sound"},401,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid JSON body"},400,corsHeaders)}
    const title=String(body.title||"").trim(),artist=String(body.artist||user.display_name).trim(),audioUrl=String(body.audioUrl||"").trim();
    if(title.length<2||title.length>80||artist.length>60||!/^https:\/\//i.test(audioUrl))return json({ok:false,error:"Enter a sound title and a direct HTTPS audio URL."},400,corsHeaders);
    const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO sounds(id,user_id,title,artist,audio_url) VALUES(?,?,?,?,?)").bind(id,user.id,title,artist,audioUrl).run();
    return json({ok:true,sound:{id,title,artist,audio_url:audioUrl,username:user.username}},201,corsHeaders);
   }

   if (path === "/api/posts" && request.method === "GET") {
    const viewer=await authenticatedUser(request,env);
    const rows=await env.DB.prepare("SELECT p.id,p.user_id,p.body,p.location,p.media_key,p.media_type,p.sound_url,p.visibility,p.created_at,u.username,u.display_name,u.avatar_key,u.is_verified,(u.id=(SELECT id FROM users ORDER BY created_at ASC LIMIT 1)) AS is_founder,(SELECT COUNT(*) FROM post_views pv WHERE pv.post_id=p.id) AS view_count,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS like_count,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comment_count,CASE WHEN ? IS NOT NULL AND EXISTS(SELECT 1 FROM likes lx WHERE lx.post_id=p.id AND lx.user_id=?) THEN 1 ELSE 0 END AS liked FROM posts p JOIN users u ON u.id=p.user_id WHERE (p.visibility='public' OR (p.visibility='followers' AND EXISTS(SELECT 1 FROM follows pf WHERE pf.follower_id=? AND pf.followed_id=p.user_id)) OR (p.visibility='private' AND p.user_id=?)) AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) AND (u.account_visibility='public' OR u.username='tikbookstudio' OR (u.account_visibility='private' AND EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=u.id)) OR u.id=?) ORDER BY p.created_at DESC LIMIT 50").bind(viewer?.id||"",viewer?.id||"",viewer?.id||"",viewer?.id||"",viewer?.id||"",viewer?.id||"",viewer?.id||"",viewer?.id||"").all();
    return json({ok:true,posts:rows.results||[]},200,corsHeaders);
   }
   if (path === "/api/posts" && request.method === "POST") {
    const user=await authenticatedUser(request,env); if(!user)return json({ok:false,error:"Sign in to publish a post"},401,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid JSON body"},400,corsHeaders)}
    const content=String(body.body||"").trim(),mediaKey=String(body.mediaUrl||"").trim(),mediaType=body.mediaType==="video"?"video":body.mediaType==="image"?"image":null,location=String(body.location||"").trim().slice(0,80),soundUrl=String(body.soundUrl||"").trim(); if(soundUrl&&!soundUrl.startsWith("https://"))return json({ok:false,error:"Sound must be a secure HTTPS audio link"},400,corsHeaders); if(content.length>2000||(!content&&!mediaKey))return json({ok:false,error:"Add text or media; text limit is 2,000 characters"},400,corsHeaders); if(mediaKey&&(!mediaKey.startsWith("https://")||!mediaType))return json({ok:false,error:"Media must be an HTTPS URL with image or video selected"},400,corsHeaders);
    const id=crypto.randomUUID(); const commentPermission=["everyone","following","off"].includes(body.commentPermission)?body.commentPermission:"everyone"; const visibility=["public","followers","private"].includes(body.audience)?body.audience:"public"; await env.DB.prepare("INSERT INTO posts (id,user_id,body,location,media_key,media_type,sound_url,visibility,comment_permission) VALUES (?,?,?,?,?,?,?,?,?)").bind(id,user.id,content,location||null,mediaKey||null,mediaType,soundUrl||null,visibility,commentPermission).run();
    await createMentionNotifications(env,content,user.id,id,"mentioned you in a post");
    const tags=[...new Set((content.match(/#[a-z0-9_]{2,40}/gi)||[]).map(x=>x.slice(1).toLowerCase()))].slice(0,10);
    for(const tag of tags){await env.DB.prepare("INSERT OR IGNORE INTO hashtags(id,tag) VALUES(?,?)").bind(crypto.randomUUID(),tag).run();const found=await env.DB.prepare("SELECT id FROM hashtags WHERE tag=?").bind(tag).first();if(found)await env.DB.prepare("INSERT OR IGNORE INTO post_hashtags(post_id,hashtag_id) VALUES(?,?)").bind(id,found.id).run();}
    const post=await env.DB.prepare("SELECT p.id,p.user_id,p.body,p.location,p.media_key,p.media_type,p.sound_url,p.visibility,p.created_at,u.username,u.display_name,u.avatar_key,u.is_verified,0 AS like_count,0 AS comment_count,0 AS liked FROM posts p JOIN users u ON u.id=p.user_id WHERE p.id=?").bind(id).first();
    return json({ok:true,post},201,corsHeaders);
   }
   const singlePostRoute=path.match(/^\/api\/posts\/([a-f0-9-]+)$/i);
   if(singlePostRoute&&request.method==="GET"){
    const viewer=await authenticatedUser(request,env),id=singlePostRoute[1];
    const post=await env.DB.prepare("SELECT p.id,p.user_id,p.body,p.location,p.media_key,p.media_type,p.sound_url,p.created_at,u.username,u.display_name,u.avatar_key,u.is_verified,(u.id=(SELECT id FROM users ORDER BY created_at ASC LIMIT 1)) AS is_founder,(SELECT COUNT(*) FROM post_views pv WHERE pv.post_id=p.id) AS view_count,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS like_count,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comment_count,(SELECT COUNT(*) FROM reposts r WHERE r.post_id=p.id) AS repost_count,EXISTS(SELECT 1 FROM likes lx WHERE lx.post_id=p.id AND lx.user_id=?) AS liked,EXISTS(SELECT 1 FROM bookmarks bx WHERE bx.post_id=p.id AND bx.user_id=?) AS bookmarked FROM posts p JOIN users u ON u.id=p.user_id WHERE p.id=? AND p.visibility='public' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) AND (u.account_visibility='public' OR u.username='tikbookstudio' OR (u.account_visibility='private' AND EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=u.id)) OR u.id=?)").bind(viewer?.id||"",viewer?.id||"",id,viewer?.id||"",viewer?.id||"",viewer?.id||"",viewer?.id||"").first();
    if(!post)return json({ok:false,error:"Post not found or no longer public"},404,corsHeaders);
    return json({ok:true,post},200,corsHeaders);
   }
   const canViewPostForInteraction=async(postId,viewerId)=>{
    const post=await env.DB.prepare("SELECT p.user_id,p.visibility,p.comment_permission,u.account_visibility,u.username FROM posts p JOIN users u ON u.id=p.user_id WHERE p.id=?").bind(postId).first();
    if(!post)return false;
    if(post.user_id===viewerId)return true;
    if(post.visibility!=="public"||(post.account_visibility==="only_me"&&post.username!=="tikbookstudio"))return false;
    const blocked=await env.DB.prepare("SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").bind(viewerId,post.user_id,post.user_id,viewerId).first();
    if(blocked)return false;
    if(post.account_visibility==="private"){
      const follows=await env.DB.prepare("SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?").bind(viewerId,post.user_id).first();
      if(!follows)return false;
    }
    return true;
   };
      const likeRoute=path.match(/^\/api\/posts\/([a-f0-9-]+)\/like$/i);
   if(likeRoute&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to like posts"},401,corsHeaders);
    const postId=likeRoute[1];if(!(await canViewPostForInteraction(postId,user.id)))return json({ok:false,error:"Post not found or unavailable"},404,corsHeaders);
    const prior=await env.DB.prepare("SELECT 1 AS yes FROM likes WHERE user_id=? AND post_id=?").bind(user.id,postId).first();
    if(prior)await env.DB.prepare("DELETE FROM likes WHERE user_id=? AND post_id=?").bind(user.id,postId).run();else {await env.DB.prepare("INSERT INTO likes(user_id,post_id) VALUES(?,?)").bind(user.id,postId).run();const owner=await env.DB.prepare("SELECT user_id FROM posts WHERE id=?").bind(postId).first();if(owner&&owner.user_id!==user.id)await env.DB.prepare("INSERT INTO notifications(id,recipient_id,actor_id,type,post_id,message) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),owner.user_id,user.id,"like",postId,"liked your post").run();}
    const count=await env.DB.prepare("SELECT COUNT(*) AS count FROM likes WHERE post_id=?").bind(postId).first();
    return json({ok:true,liked:!prior,likeCount:count.count},200,corsHeaders);
   }
   const commentsRoute=path.match(/^\/api\/posts\/([a-f0-9-]+)\/comments$/i);
   if(commentsRoute&&(request.method==="GET"||request.method==="POST")){
    const viewer=await authenticatedUser(request,env);
    const post=await env.DB.prepare("SELECT p.user_id,p.visibility,u.account_visibility,u.username FROM posts p JOIN users u ON u.id=p.user_id WHERE p.id=?").bind(commentsRoute[1]).first();
    if(!post)return json({ok:false,error:"Post not found"},404,corsHeaders);
    const isOwner=!!viewer&&viewer.id===post.user_id;
    let canComment=post.comment_permission!=="off"&&(post.comment_permission!=="following"||isOwner);
    if(!isOwner&&post.comment_permission==="following"){const followsCreator=!!viewer&&!!(await env.DB.prepare("SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?").bind(viewer.id,post.user_id).first());canComment=followsCreator;}
    if(!isOwner){
     if(post.visibility!=="public"||(post.account_visibility==="only_me"&&post.username!=="tikbookstudio"))return json({ok:false,error:"Comments are unavailable for this post"},404,corsHeaders);
     if(viewer){
      const blocked=await env.DB.prepare("SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").bind(viewer.id,post.user_id,post.user_id,viewer.id).first();
      if(blocked)return json({ok:false,error:"Comments are unavailable for this post"},404,corsHeaders);
      if(post.account_visibility==="private"){
       const follows=await env.DB.prepare("SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?").bind(viewer.id,post.user_id).first();
       if(!follows)return json({ok:false,error:"Follow this private account to view comments"},403,corsHeaders);
      }
     }else if(post.account_visibility!=="public")return json({ok:false,error:"Sign in and follow this private account to view comments"},403,corsHeaders);
    }
    if(request.method==="GET"){
     const rows=await env.DB.prepare("SELECT c.id,c.body,c.user_id,c.created_at,u.username,u.display_name FROM comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=? ORDER BY c.created_at ASC LIMIT 100").bind(commentsRoute[1]).all();
     return json({ok:true,comments:rows.results||[],commentPermission:post.comment_permission||"everyone",canComment},200,corsHeaders);
    }
    if(!viewer)return json({ok:false,error:"Sign in to comment"},401,corsHeaders);
    if(!canComment)return json({ok:false,error:post.comment_permission==="off"?"The creator has turned comments off":"Only people who follow this creator can comment"},403,corsHeaders);
    const user=viewer;
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid JSON body"},400,corsHeaders)}
    const content=String(body.body||"").trim();if(!content||content.length>1000)return json({ok:false,error:"Comment must contain 1–1,000 characters"},400,corsHeaders);
    const recent=await env.DB.prepare("SELECT COUNT(*) AS count FROM comments WHERE user_id=? AND datetime(created_at)>=datetime('now','-1 minute')").bind(user.id).first();if(Number(recent?.count||0)>=8)return json({ok:false,error:"You are commenting too quickly. Please wait a minute before commenting again."},429,corsHeaders);
    const duplicate=await env.DB.prepare("SELECT 1 FROM comments WHERE post_id=? AND user_id=? AND lower(trim(body))=lower(?) AND datetime(created_at)>=datetime('now','-5 minutes') LIMIT 1").bind(commentsRoute[1],user.id,content).first();if(duplicate)return json({ok:false,error:"You already posted this comment. Try adding something new."},429,corsHeaders);
    const last=await env.DB.prepare("SELECT created_at FROM comments WHERE user_id=? ORDER BY created_at DESC LIMIT 1").bind(user.id).first();if(last&&Date.now()-new Date(last.created_at+"Z").getTime()<2000)return json({ok:false,error:"Please wait a moment before sending another comment."},429,corsHeaders);
    const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO comments(id,post_id,user_id,body) VALUES(?,?,?,?)").bind(id,commentsRoute[1],user.id,content).run();const owner=await env.DB.prepare("SELECT user_id FROM posts WHERE id=?").bind(commentsRoute[1]).first();if(owner&&owner.user_id!==user.id)await env.DB.prepare("INSERT INTO notifications(id,recipient_id,actor_id,type,post_id,message) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),owner.user_id,user.id,"comment",commentsRoute[1],"commented on your post").run();await createMentionNotifications(env,content,user.id,commentsRoute[1],"mentioned you in a comment");
    return json({ok:true,comment:{id,body:content,username:user.username,display_name:user.display_name}},201,corsHeaders);
   }
   const deleteCommentRoute=path.match(/^\/api\/comments\/([a-f0-9-]+)$/i);
   if(deleteCommentRoute&&request.method==="DELETE"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to manage comments"},401,corsHeaders);
    const comment=await env.DB.prepare("SELECT c.id,c.post_id,c.user_id,p.user_id AS post_owner_id FROM comments c JOIN posts p ON p.id=c.post_id WHERE c.id=?").bind(deleteCommentRoute[1]).first();
    if(!comment)return json({ok:false,error:"Comment not found"},404,corsHeaders);
    if(comment.user_id!==user.id&&comment.post_owner_id!==user.id)return json({ok:false,error:"Only the comment author or post owner can remove this comment"},403,corsHeaders);
    await env.DB.prepare("DELETE FROM comments WHERE id=?").bind(comment.id).run();
    const count=await env.DB.prepare("SELECT COUNT(*) AS count FROM comments WHERE post_id=?").bind(comment.post_id).first();
    return json({ok:true,deleted:true,postId:comment.post_id,commentCount:count?.count||0},200,corsHeaders);
   }
   if(path==="/api/conversations"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view your inbox"},401,corsHeaders);
    const rows=await env.DB.prepare("SELECT u.id,u.username,u.display_name,u.avatar_key,u.is_verified,(SELECT m.body FROM messages m WHERE (m.sender_id=u.id AND m.recipient_id=?) OR (m.sender_id=? AND m.recipient_id=u.id) ORDER BY m.created_at DESC,m.rowid DESC LIMIT 1) AS last_message,(SELECT m.created_at FROM messages m WHERE (m.sender_id=u.id AND m.recipient_id=?) OR (m.sender_id=? AND m.recipient_id=u.id) ORDER BY m.created_at DESC,m.rowid DESC LIMIT 1) AS last_message_at,(SELECT COUNT(*) FROM messages m WHERE m.sender_id=u.id AND m.recipient_id=? AND m.read_at IS NULL) AS unread_count FROM users u WHERE u.id<>? AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=u.id AND b.blocked_id=?) OR (b.blocker_id=? AND b.blocked_id=u.id)) AND EXISTS(SELECT 1 FROM messages m WHERE (m.sender_id=u.id AND m.recipient_id=?) OR (m.sender_id=? AND m.recipient_id=u.id)) ORDER BY last_message_at DESC LIMIT 100").bind(user.id,user.id,user.id,user.id,user.id,user.id,user.id,user.id,user.id,user.id).all();
    return json({ok:true,conversations:rows.results||[]},200,corsHeaders);
   }
   const messageRoute=path.match(/^\/api\/messages\/([a-z0-9_.-]{2,30})$/i);
   if(messageRoute&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view messages"},401,corsHeaders);
    const other=await env.DB.prepare("SELECT id,username,display_name,avatar_key,is_verified FROM users WHERE username=?").bind(messageRoute[1].toLowerCase()).first();
    if(!other)return json({ok:false,error:"Creator not found"},404,corsHeaders);
    const blocked=await env.DB.prepare("SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").bind(user.id,other.id,other.id,user.id).first();if(blocked)return json({ok:false,error:"Messaging is unavailable for these accounts"},403,corsHeaders);
    await env.DB.prepare("UPDATE messages SET read_at=datetime('now') WHERE sender_id=? AND recipient_id=? AND read_at IS NULL").bind(other.id,user.id).run();
    const rows=await env.DB.prepare("SELECT m.id,m.sender_id,m.recipient_id,m.body,m.created_at,m.read_at,u.username,u.display_name,u.avatar_key FROM messages m JOIN users u ON u.id=m.sender_id WHERE (m.sender_id=? AND m.recipient_id=?) OR (m.sender_id=? AND m.recipient_id=?) ORDER BY m.created_at ASC,m.rowid ASC LIMIT 300").bind(user.id,other.id,other.id,user.id).all();
    return json({ok:true,creator:other,messages:rows.results||[]},200,corsHeaders);
   }
   if(messageRoute&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to send a message"},401,corsHeaders);
    const other=await env.DB.prepare("SELECT id,username,display_name FROM users WHERE username=?").bind(messageRoute[1].toLowerCase()).first();
    if(!other)return json({ok:false,error:"Creator not found"},404,corsHeaders);
    const blocked=await env.DB.prepare("SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").bind(user.id,other.id,other.id,user.id).first();if(blocked)return json({ok:false,error:"Messaging is unavailable for these accounts"},403,corsHeaders);
    if(other.id===user.id)return json({ok:false,error:"You cannot message yourself"},400,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid JSON body"},400,corsHeaders)}
    const content=String(body.body||"").trim();if(!content||content.length>2000)return json({ok:false,error:"Message must contain 1–2,000 characters"},400,corsHeaders);
    const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO messages(id,sender_id,recipient_id,body) VALUES(?,?,?,?)").bind(id,user.id,other.id,content).run();
    await env.DB.prepare("INSERT INTO notifications(id,recipient_id,actor_id,type,post_id,message) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),other.id,user.id,"message",null,"sent you a message").run();
    const created=await env.DB.prepare("SELECT m.id,m.sender_id,m.recipient_id,m.body,m.created_at,m.read_at,u.username,u.display_name,u.avatar_key FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.id=?").bind(id).first();
    return json({ok:true,message:created},201,corsHeaders);
   }

   if(path==="/api/verification/me"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view verification"},401,corsHeaders);
    const row=await env.DB.prepare("SELECT id,creator_name,category,proof_url,statement,status,review_note,created_at,reviewed_at FROM creator_verification_requests WHERE user_id=? ORDER BY created_at DESC LIMIT 1").bind(user.id).first();
    return json({ok:true,request:row||null,isVerified:Boolean(user.is_verified)},200,corsHeaders);
   }
   if(path==="/api/verification/me"&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to request verification"},401,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid request"},400,corsHeaders)}
    const creatorName=String(body.creatorName||"").trim().slice(0,100),category=String(body.category||"").trim().slice(0,50),rawProofUrl=String(body.proofUrl||"").trim(),statement=String(body.statement||"").trim().slice(0,1000);
    let proofUrl="";try{const proof=new URL(rawProofUrl),host=proof.hostname.toLowerCase(),ipLike=/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)||host.includes(":");if(proof.protocol!=="https:"||proof.username||proof.password||host==="localhost"||!host.includes(".")||ipLike||host.endsWith(".local")||host.endsWith(".internal")||host.endsWith(".test"))throw new Error("invalid proof host");proof.hash="";proofUrl=proof.href}catch{return json({ok:false,error:"Use a public HTTPS website or social profile link. Private/local addresses and links containing login credentials are not accepted."},400,corsHeaders)}
    if(creatorName.length<2||category.length<2||rawProofUrl.length>500||statement.length<30)return json({ok:false,error:"Enter your public creator name, category, a valid HTTPS proof link, and at least 30 characters explaining your public presence."},400,corsHeaders);
    if(user.is_verified)return json({ok:false,error:"Your account is already verified."},409,corsHeaders);
    const pending=await env.DB.prepare("SELECT id FROM creator_verification_requests WHERE user_id=? AND status='pending'").bind(user.id).first();
    if(pending)return json({ok:false,error:"You already have a request awaiting review."},409,corsHeaders);
    const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO creator_verification_requests(id,user_id,creator_name,category,proof_url,statement) VALUES(?,?,?,?,?,?)").bind(id,user.id,creatorName,category,proofUrl,statement).run();
    return json({ok:true,message:"Verification request submitted for review.",request:{id,creator_name:creatorName,category,proof_url:proofUrl,statement,status:"pending"}},201,corsHeaders);
   }
   if(path==="/api/ads/placements"&&request.method==="GET"){
    const placement=String(url.searchParams.get("placement")||"");
    const allowed=["tikbook_home","tikbook_reels","tikbook_sidebar","tikbook_discover"];
    if(!allowed.includes(placement))return json({ok:false,error:"Invalid advert placement"},400,corsHeaders);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS ad_campaigns (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,title TEXT NOT NULL,asset_type TEXT NOT NULL,asset_url TEXT NOT NULL,objective TEXT NOT NULL,platforms_json TEXT NOT NULL,budget_minor INTEGER NOT NULL,currency TEXT NOT NULL,country TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending_review',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
    const rows=await env.DB.prepare("SELECT a.id,a.title,a.asset_type,a.asset_url,a.objective,a.country,a.created_at,u.username,u.display_name FROM ad_campaigns a JOIN users u ON u.id=a.user_id WHERE a.status='approved' AND EXISTS(SELECT 1 FROM json_each(a.platforms_json) j WHERE j.value=?) ORDER BY a.created_at DESC LIMIT 8").bind(placement).all();
    return json({ok:true,placement,ads:rows.results||[]},200,corsHeaders);
   }
   if(path==="/api/admin/ads"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS ad_campaigns (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,title TEXT NOT NULL,asset_type TEXT NOT NULL,asset_url TEXT NOT NULL,objective TEXT NOT NULL,platforms_json TEXT NOT NULL,budget_minor INTEGER NOT NULL,currency TEXT NOT NULL,country TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending_review',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
    const rows=await env.DB.prepare("SELECT a.*,u.username,u.display_name FROM ad_campaigns a JOIN users u ON u.id=a.user_id ORDER BY CASE a.status WHEN 'pending_review' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,a.created_at DESC LIMIT 200").all();
    return json({ok:true,ads:(rows.results||[]).map(x=>({...x,placements:JSON.parse(x.platforms_json||"[]")}))},200,corsHeaders);
   }
   const adReview=path.match(/^\/api\/admin\/ads\/([a-f0-9-]+)$/i);
   if(adReview&&request.method==="PATCH"){
    const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    let body={};try{body=await request.json()}catch{return json({ok:false,error:"Invalid review"},400,corsHeaders)}
    const status=body.status==="approved"?"approved":body.status==="rejected"?"rejected":null;
    if(!status)return json({ok:false,error:"Choose approved or rejected."},400,corsHeaders);
    const item=await env.DB.prepare("SELECT user_id,status FROM ad_campaigns WHERE id=?").bind(adReview[1]).first();
    if(!item)return json({ok:false,error:"Advert request not found"},404,corsHeaders);
    if(item.status!=="pending_review")return json({ok:false,error:"This advert has already been reviewed."},409,corsHeaders);
    await env.DB.prepare("UPDATE ad_campaigns SET status=? WHERE id=?").bind(status,adReview[1]).run();
    return json({ok:true,status,message:status==="approved"?"Advert approved for TIKBOOK placement.":"Advert request rejected."},200,corsHeaders);
   }
   if(path==="/api/admin/verification"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    const rows=await env.DB.prepare("SELECT r.id,r.creator_name,r.category,r.proof_url,r.statement,r.status,r.created_at,u.id AS user_id,u.username,u.display_name FROM creator_verification_requests r JOIN users u ON u.id=r.user_id ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 100").all();
    return json({ok:true,requests:rows.results||[]},200,corsHeaders);
   }
   const verificationReview=path.match(/^\/api\/admin\/verification\/([a-f0-9-]+)$/i);
   if(verificationReview&&request.method==="PATCH"){
    const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid review"},400,corsHeaders)}
    const status=body.status==="approved"?"approved":body.status==="rejected"?"rejected":null,reviewNote=String(body.reviewNote||"").trim().slice(0,500);
    if(!status)return json({ok:false,error:"Choose approved or rejected."},400,corsHeaders);
    const item=await env.DB.prepare("SELECT user_id,status FROM creator_verification_requests WHERE id=?").bind(verificationReview[1]).first();
    if(!item)return json({ok:false,error:"Verification request not found"},404,corsHeaders);
    if(item.status!=="pending")return json({ok:false,error:"This request has already been reviewed."},409,corsHeaders);
    await env.DB.prepare("UPDATE creator_verification_requests SET status=?,review_note=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=?").bind(status,reviewNote,verificationReview[1]).run();
    await env.DB.prepare("UPDATE users SET is_verified=? WHERE id=?").bind(status==="approved"?1:0,item.user_id).run();
    await env.DB.prepare("INSERT INTO notifications(id,recipient_id,actor_id,type,post_id,message) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),item.user_id,user.id,"verification",null,status==="approved"?"approved your creator verification request":"reviewed your creator verification request").run();
    return json({ok:true,status},200,corsHeaders);
   }

   if(path==="/api/support/tickets"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view support requests"},401,corsHeaders);
    const rows=await env.DB.prepare("SELECT id,subject,category,message,status,staff_reply,created_at,updated_at FROM support_tickets WHERE user_id=? ORDER BY updated_at DESC LIMIT 50").bind(user.id).all();
    return json({ok:true,tickets:rows.results||[]},200,corsHeaders);
   }
   if(path==="/api/support/tickets"&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to contact support"},401,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid support request"},400,corsHeaders)}
    const subject=String(body.subject||"").trim().slice(0,120),category=String(body.category||"").trim(),message=String(body.message||"").trim().slice(0,3000);
    if(subject.length<4||message.length<10||!["account","technical","safety","creator","other"].includes(category))return json({ok:false,error:"Add a subject, choose a category and write at least 10 characters."},400,corsHeaders);
    const open=await env.DB.prepare("SELECT COUNT(*) AS count FROM support_tickets WHERE user_id=? AND status!='resolved'").bind(user.id).first();
    if((open?.count||0)>=5)return json({ok:false,error:"You have 5 active support requests. Wait for a reply or resolution before opening another."},429,corsHeaders);
    const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO support_tickets(id,user_id,subject,category,message) VALUES(?,?,?,?,?)").bind(id,user.id,subject,category,message).run();
    return json({ok:true,ticket:{id,subject,category,message,status:"open",staff_reply:"",created_at:new Date().toISOString()}},201,corsHeaders);
   }
   if(path==="/api/admin/support/tickets"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    const rows=await env.DB.prepare("SELECT t.id,t.subject,t.category,t.message,t.status,t.staff_reply,t.created_at,t.updated_at,u.username,u.display_name FROM support_tickets t JOIN users u ON u.id=t.user_id ORDER BY CASE t.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END,t.updated_at DESC LIMIT 100").all();
    return json({ok:true,tickets:rows.results||[]},200,corsHeaders);
   }
   const supportReviewId=path.startsWith("/api/admin/support/tickets/")?path.slice("/api/admin/support/tickets/".length):"";
   if(supportReviewId&&request.method==="PATCH"){
    const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid support update"},400,corsHeaders)}
    const status=["open","in_progress","resolved"].includes(body.status)?body.status:null,reply=String(body.reply||"").trim().slice(0,3000);
    if(!status)return json({ok:false,error:"Choose a valid ticket status."},400,corsHeaders);
    const ticket=await env.DB.prepare("SELECT id,user_id FROM support_tickets WHERE id=?").bind(supportReviewId).first();if(!ticket)return json({ok:false,error:"Support request not found"},404,corsHeaders);
    await env.DB.prepare("UPDATE support_tickets SET status=?,staff_reply=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(status,reply,supportReviewId).run();
    await env.DB.prepare("INSERT INTO notifications(id,recipient_id,actor_id,type,post_id,message) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),ticket.user_id,user.id,"support",null,status==="resolved"?"TIKBOOK support marked your request resolved":reply?"TIKBOOK support replied to your request":"TIKBOOK support updated your request").run();
    return json({ok:true,status},200,corsHeaders);
   }
   if(path==="/api/reports/me"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view your reports"},401,corsHeaders);
    const rows=await env.DB.prepare("SELECT id,target_type,target_id,reason,details,status,review_note,created_at,reviewed_at FROM content_reports WHERE reporter_id=? ORDER BY created_at DESC LIMIT 50").bind(user.id).all();
    return json({ok:true,reports:rows.results||[]},200,corsHeaders);
   }
   if(path==="/api/reports"&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to report content"},401,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid report"},400,corsHeaders)}
    const targetType=body.targetType==="user"?"user":"post",targetId=String(body.targetId||"").trim(),reason=String(body.reason||"").trim(),details=String(body.details||"").trim().slice(0,1000);
    const allowed=["spam","harassment","hate","nudity","violence","scam","impersonation","copyright","other"];
    if(!targetId||!allowed.includes(reason))return json({ok:false,error:"Choose a report reason."},400,corsHeaders);
    if(targetType==="post"){const target=await env.DB.prepare("SELECT id,user_id FROM posts WHERE id=?").bind(targetId).first();if(!target)return json({ok:false,error:"Post not found"},404,corsHeaders);if(target.user_id===user.id)return json({ok:false,error:"You cannot report your own post"},400,corsHeaders)}
    else{const target=await env.DB.prepare("SELECT id FROM users WHERE id=?").bind(targetId).first();if(!target)return json({ok:false,error:"Account not found"},404,corsHeaders);if(target.id===user.id)return json({ok:false,error:"You cannot report your own account"},400,corsHeaders)}
    const prior=await env.DB.prepare("SELECT id FROM content_reports WHERE reporter_id=? AND target_type=? AND target_id=? AND status='open'").bind(user.id,targetType,targetId).first();
    if(prior)return json({ok:false,error:"You have already reported this content. The team will review it."},409,corsHeaders);
    const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO content_reports(id,reporter_id,target_type,target_id,reason,details) VALUES(?,?,?,?,?,?)").bind(id,user.id,targetType,targetId,reason,details).run();
    return json({ok:true,message:"Report sent to the TIKBOOK safety team."},201,corsHeaders);
   }
   if(path==="/api/admin/reports"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    const rows=await env.DB.prepare("SELECT r.id,r.target_type,r.target_id,r.reason,r.details,r.status,r.created_at,reporter.username AS reporter_username,target_user.username AS target_username,p.body AS post_body FROM content_reports r JOIN users reporter ON reporter.id=r.reporter_id LEFT JOIN posts p ON r.target_type='post' AND p.id=r.target_id LEFT JOIN users target_user ON target_user.id=CASE WHEN r.target_type='user' THEN r.target_id ELSE p.user_id END ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 150").all();
    return json({ok:true,reports:rows.results||[]},200,corsHeaders);
   }
   const reportReview=path.match(/^\/api\/admin\/reports\/([a-f0-9-]+)$/i);
   if(reportReview&&request.method==="PATCH"){
    const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid review"},400,corsHeaders)}
    const status=["reviewed","action_taken","dismissed"].includes(body.status)?body.status:null;if(!status)return json({ok:false,error:"Choose a valid moderation outcome."},400,corsHeaders);
    const result=await env.DB.prepare("UPDATE content_reports SET status=?,review_note=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND status='open'").bind(status,String(body.reviewNote||"").trim().slice(0,500),reportReview[1]).run();
    if(!result.meta?.changes)return json({ok:false,error:"Open report not found or already reviewed."},404,corsHeaders);
    return json({ok:true,status},200,corsHeaders);
   }
   if(path==="/api/profile"&&request.method==="PATCH"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to edit your profile"},401,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid JSON body"},400,corsHeaders)}
    const displayName=String(body.displayName??user.display_name).trim(),bio=String(body.bio??user.bio??"").trim(),accountVisibility=String(body.accountVisibility??user.account_visibility??"public");
    if(!["public","private","only_me"].includes(accountVisibility))return json({ok:false,error:"Choose Public, Private or Only me"},400,corsHeaders);
    if(displayName.length<2||displayName.length>50)return json({ok:false,error:"Display name must be 2–50 characters"},400,corsHeaders);
    if(bio.length>160)return json({ok:false,error:"Bio must be 160 characters or less"},400,corsHeaders);
    const urlField=(key,current,max=500)=>{const v=String(body[key]===undefined?(current||""):body[key]||"").trim();if(v.length>max)throw new Error(key+" is too long");if(v&&!/^https:\/\//i.test(v))throw new Error(key+" must be an HTTPS link");return v};
    let avatarKey,coverUrl,websiteUrl,instagramUrl,tiktokUrl,youtubeUrl;
    try{avatarKey=urlField("avatarUrl",user.avatar_key,1500);coverUrl=urlField("coverUrl",user.cover_url,1500);websiteUrl=urlField("websiteUrl",user.website_url);instagramUrl=urlField("instagramUrl",user.instagram_url);tiktokUrl=urlField("tiktokUrl",user.tiktok_url);youtubeUrl=urlField("youtubeUrl",user.youtube_url)}catch(e){return json({ok:false,error:e.message},400,corsHeaders)}
    const creatorCategory=String(body.creatorCategory===undefined?(user.creator_category||""):body.creatorCategory||"").trim().slice(0,40);
    const accountType=String(body.accountType===undefined?(user.account_type||"personal"):body.accountType);
    if(!["personal","creator","business"].includes(accountType))return json({ok:false,error:"Choose Personal, Creator or Business"},400,corsHeaders);
    const contactEmail=String(body.contactEmail===undefined?(user.contact_email||""):body.contactEmail||"").trim().slice(0,254);
    if(contactEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail))return json({ok:false,error:"Enter a valid contact email"},400,corsHeaders);
    await env.DB.prepare("UPDATE users SET display_name=?,bio=?,avatar_key=?,cover_url=?,creator_category=?,website_url=?,instagram_url=?,tiktok_url=?,youtube_url=?,account_visibility=?,account_type=?,contact_email=? WHERE id=?").bind(displayName,bio,avatarKey||null,coverUrl||null,creatorCategory,websiteUrl,instagramUrl,tiktokUrl,youtubeUrl,accountVisibility,accountType,contactEmail,user.id).run();
    const updated=await env.DB.prepare("SELECT id,email,username,display_name,bio,avatar_key,cover_url,creator_category,website_url,instagram_url,tiktok_url,youtube_url,is_verified,created_at,account_visibility,seller_enabled,account_type,contact_email FROM users WHERE id=?").bind(user.id).first();
    return json({ok:true,user:publicUser(updated)},200,corsHeaders);
   }
   const pinRoute=path.match(/^\/api\/posts\/([a-f0-9-]+)\/pin$/i);
   if(pinRoute&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to pin posts"},401,corsHeaders);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS pinned_posts (user_id TEXT NOT NULL,post_id TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,post_id))").run();
    const post=await env.DB.prepare("SELECT id,user_id FROM posts WHERE id=? AND visibility='public'").bind(pinRoute[1]).first();
    if(!post||post.user_id!==user.id)return json({ok:false,error:"You can only pin your own public posts"},403,corsHeaders);
    const prior=await env.DB.prepare("SELECT 1 AS yes FROM pinned_posts WHERE user_id=? AND post_id=?").bind(user.id,post.id).first();
    if(prior){await env.DB.prepare("DELETE FROM pinned_posts WHERE user_id=? AND post_id=?").bind(user.id,post.id).run();return json({ok:true,pinned:false},200,corsHeaders)}
    const count=await env.DB.prepare("SELECT COUNT(*) AS count FROM pinned_posts WHERE user_id=?").bind(user.id).first();
    if((count?.count||0)>=3)return json({ok:false,error:"You can pin up to 3 posts. Unpin one before adding another."},409,corsHeaders);
    await env.DB.prepare("INSERT INTO pinned_posts(user_id,post_id) VALUES(?,?)").bind(user.id,post.id).run();
    return json({ok:true,pinned:true},200,corsHeaders);
   }
   const viewRoute=path.match(/^\/api\/posts\/([a-f0-9-]+)\/view$/i);
   if(viewRoute&&request.method==="POST"){
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid JSON body"},400,corsHeaders)}
    const viewer=await authenticatedUser(request,env);
    const suppliedKey=String(body.viewerKey||"").trim(),watchSeconds=Math.max(0,Math.min(600,Math.floor(Number(body.watchSeconds)||0)));
    if(!/^[a-zA-Z0-9_-]{20,80}$/.test(suppliedKey)||watchSeconds<2)return json({ok:false,error:"A valid viewing session and at least two seconds are required"},400,corsHeaders);
    const post=await env.DB.prepare("SELECT id,user_id FROM posts WHERE id=? AND visibility='public'").bind(viewRoute[1]).first();
    if(!post)return json({ok:false,error:"Public post not found"},404,corsHeaders);
    const viewerKey=viewer?"account_"+viewer.id:"guest_"+suppliedKey;
    const blocked=viewer?await env.DB.prepare("SELECT 1 AS blocked FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1").bind(viewer.id,post.user_id,post.user_id,viewer.id).first():null;
    const eligible=Boolean(viewer&&viewer.id!==post.user_id&&!blocked&&watchSeconds>=5);
    const reason=!viewer?"guest_unverified":viewer.id===post.user_id?"creator_self_view":blocked?"blocked_account":watchSeconds<5?"watch_too_short":"qualified_account_view";
    await env.DB.prepare("INSERT INTO post_views(id,post_id,viewer_key,watch_seconds,viewer_user_id,eligible,review_reason) VALUES(?,?,?,?,?,?,?) ON CONFLICT(post_id,viewer_key) DO UPDATE SET watch_seconds=MAX(post_views.watch_seconds,excluded.watch_seconds),eligible=MAX(post_views.eligible,excluded.eligible),viewer_user_id=COALESCE(post_views.viewer_user_id,excluded.viewer_user_id),review_reason=CASE WHEN excluded.eligible=1 THEN 'qualified_account_view' ELSE post_views.review_reason END").bind(crypto.randomUUID(),post.id,viewerKey,watchSeconds,viewer?.id||null,eligible?1:0,reason).run();
    const count=await env.DB.prepare("SELECT COUNT(*) AS count FROM post_views WHERE post_id=?").bind(post.id).first();
    const qualified=await env.DB.prepare("SELECT COUNT(*) AS count FROM post_views WHERE post_id=? AND eligible=1").bind(post.id).first();
    return json({ok:true,viewCount:count?.count||0,qualifiedViewCount:qualified?.count||0,eligible:Boolean(eligible)},200,corsHeaders);
   }
   if(path==="/api/feed"&&request.method==="GET"){
    
    const viewer=await authenticatedUser(request,env),mode=new URL(request.url).searchParams.get("mode")||"for-you";
    if(mode==="following"&&!viewer)return json({ok:false,error:"Sign in to view your following feed"},401,corsHeaders);
    const base="SELECT p.id,p.user_id,p.body,p.location,p.media_key,p.media_type,p.sound_url,p.created_at,u.username,u.display_name,u.avatar_key,u.is_verified,(u.id=(SELECT id FROM users ORDER BY created_at ASC LIMIT 1)) AS is_founder,(SELECT COUNT(*) FROM post_views pv WHERE pv.post_id=p.id) AS view_count,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS like_count,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comment_count,(SELECT COUNT(*) FROM reposts rr WHERE rr.post_id=p.id) AS share_count,(SELECT COUNT(*) FROM bookmarks bb WHERE bb.post_id=p.id) AS save_count,(SELECT title||' · '||artist FROM sounds ss WHERE ss.audio_url=p.sound_url LIMIT 1) AS sound_name,EXISTS(SELECT 1 FROM likes lx WHERE lx.post_id=p.id AND lx.user_id=?) AS liked,EXISTS(SELECT 1 FROM follows fx WHERE fx.follower_id=? AND fx.followed_id=p.user_id) AS followed FROM posts p JOIN users u ON u.id=p.user_id ";
    const rows=mode==="following"?await env.DB.prepare(base+"JOIN follows f ON f.followed_id=p.user_id AND f.follower_id=? WHERE p.visibility IN ('public','followers') AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) AND (u.account_visibility IN ('public','private') OR u.id=?) ORDER BY p.created_at DESC LIMIT 50") .bind(viewer.id,viewer.id,viewer.id,viewer.id,viewer.id,viewer.id).all():await env.DB.prepare(base+"WHERE p.visibility='public' AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) AND (u.account_visibility='public' OR u.username='tikbookstudio' OR (u.account_visibility='private' AND EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=u.id)) OR u.id=?) ORDER BY ((CASE WHEN (SELECT COUNT(*) FROM posts cp WHERE cp.user_id=p.user_id AND cp.visibility='public')<=3 THEN 9.0 ELSE 0.0 END)+(CASE WHEN p.user_id=(SELECT id FROM users ORDER BY created_at ASC LIMIT 1) THEN 5.0 ELSE 0.0 END)+(((SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id)*3.0)+(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id)*4.0+(SELECT COUNT(*) FROM reposts r WHERE r.post_id=p.id)*5.0+(SELECT COUNT(*) FROM post_views v WHERE v.post_id=p.id)*0.15+1.0)/(1.0+MAX(0.0,(julianday('now')-julianday(p.created_at))*24.0)/12.0))+(3.0/(1.0+(SELECT COUNT(*) FROM post_views v WHERE v.post_id=p.id)/10.0)) DESC,p.created_at DESC LIMIT 50").bind(viewer?.id||"",viewer?.id||"",viewer?.id||"",viewer?.id||"",viewer?.id||"",viewer?.id||"").all();
    return json({ok:true,posts:rows.results||[]},200,corsHeaders);
   }
   if(path==="/api/reels"&&request.method==="GET"){
    const viewer=await authenticatedUser(request,env),viewerId=viewer?.id||"";
    const rows=await env.DB.prepare("SELECT p.id,p.user_id,p.body,p.location,p.media_key,p.media_type,p.sound_url,p.created_at,u.username,u.display_name,u.avatar_key,u.is_verified,(u.id=(SELECT id FROM users ORDER BY created_at ASC LIMIT 1)) AS is_founder,(SELECT COUNT(*) FROM post_views pv WHERE pv.post_id=p.id) AS view_count,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS like_count,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comment_count,(SELECT COUNT(*) FROM reposts rr WHERE rr.post_id=p.id) AS share_count,(SELECT COUNT(*) FROM bookmarks bb WHERE bb.post_id=p.id) AS save_count,(SELECT title||' · '||artist FROM sounds ss WHERE ss.audio_url=p.sound_url LIMIT 1) AS sound_name,EXISTS(SELECT 1 FROM likes lx WHERE lx.post_id=p.id AND lx.user_id=?) AS liked FROM posts p JOIN users u ON u.id=p.user_id WHERE p.visibility='public' AND p.media_type='video' AND p.media_key IS NOT NULL AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) AND (u.account_visibility='public' OR u.username='tikbookstudio' OR (u.account_visibility='private' AND EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=u.id)) OR u.id=?) ORDER BY ((CASE WHEN (SELECT COUNT(*) FROM posts cp WHERE cp.user_id=p.user_id AND cp.visibility='public' AND cp.media_type='video')<=3 THEN 9.0 ELSE 0.0 END)+(CASE WHEN p.user_id=(SELECT id FROM users ORDER BY created_at ASC LIMIT 1) THEN 3.0 ELSE 0.0 END)+(CASE WHEN ?<>'' AND EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=p.user_id) THEN 8.0 ELSE 0.0 END)+(CASE WHEN ?<>'' AND EXISTS(SELECT 1 FROM likes l JOIN posts lp ON lp.id=l.post_id WHERE l.user_id=? AND lp.user_id=p.user_id) THEN 4.0 ELSE 0.0 END)+(CASE WHEN ?<>'' AND EXISTS(SELECT 1 FROM post_views v JOIN posts vp ON vp.id=v.post_id WHERE v.viewer_user_id=? AND vp.user_id=p.user_id AND v.watch_seconds>=5) THEN 2.0 ELSE 0.0 END)+(((SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id)*2.0)+(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id)*3.0+(SELECT COUNT(*) FROM post_views v WHERE v.post_id=p.id)*0.12+1.0)/(1.0+MAX(0.0,(julianday('now')-julianday(p.created_at))*24.0)/18.0)+(4.0/(1.0+(SELECT COUNT(*) FROM post_views v WHERE v.post_id=p.id)/10.0))) DESC,p.created_at DESC LIMIT 150").bind(viewerId,viewerId,viewerId,viewerId,viewerId,viewerId,viewerId,viewerId,viewerId,viewerId,viewerId).all();
    const byCreator=new Map();
    for(const reel of rows.results||[]){if(!byCreator.has(reel.user_id))byCreator.set(reel.user_id,[]);byCreator.get(reel.user_id).push(reel);}
    const reels=[];let remaining=true,round=0;
    while(remaining&&reels.length<100){remaining=false;for(const creatorReels of byCreator.values()){if(creatorReels[round]){reels.push(creatorReels[round]);remaining=true;if(reels.length>=100)break;}}round++;}
    return json({ok:true,reels,personalized:Boolean(viewer)},200,corsHeaders);
   }
   if(path==="/api/suggestions"&&request.method==="GET"){
    const viewer=await authenticatedUser(request,env);
    if(!viewer)return json({ok:true,creators:[]},200,corsHeaders);
    const rows=await env.DB.prepare("SELECT u.id,u.username,u.display_name,u.avatar_key,u.is_verified,(SELECT COUNT(*) FROM follows f WHERE f.followed_id=u.id) AS follower_count,(SELECT COUNT(*) FROM follows mf JOIN follows vf ON vf.followed_id=mf.follower_id WHERE mf.followed_id=u.id AND vf.follower_id=?) AS mutual_followers FROM users u WHERE u.id<>? AND u.account_visibility='public' AND NOT EXISTS(SELECT 1 FROM follows mine WHERE mine.follower_id=? AND mine.followed_id=u.id) ORDER BY mutual_followers DESC,follower_count DESC,u.created_at DESC LIMIT 6").bind(viewer.id,viewer.id,viewer.id).all();
    return json({ok:true,creators:rows.results||[]},200,corsHeaders);
   }
   if(path==="/api/discover"&&request.method==="GET"){
    const q=(new URL(request.url).searchParams.get("q")||"").trim().slice(0,80),pattern="%"+q+"%",viewer=await authenticatedUser(request,env);
    const users=await env.DB.prepare("SELECT u.id,u.username,u.display_name,u.bio,u.avatar_key,u.is_verified,(SELECT COUNT(*) FROM follows f WHERE f.followed_id=u.id) AS follower_count,EXISTS(SELECT 1 FROM follows f WHERE f.followed_id=u.id AND f.follower_id=?) AS followed FROM users u WHERE NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) AND (?='' OR u.username LIKE ? OR u.display_name LIKE ? OR u.bio LIKE ?) ORDER BY follower_count DESC LIMIT 30").bind(viewer?.id||"",viewer?.id||"",viewer?.id||"",q,pattern,pattern,pattern).all();
    const postSql="SELECT p.id,p.user_id,p.body,p.location,p.media_key,p.media_type,p.sound_url,p.created_at,u.username,u.display_name,u.avatar_key,u.is_verified,(u.id=(SELECT id FROM users ORDER BY created_at ASC LIMIT 1)) AS is_founder,(SELECT COUNT(*) FROM post_views pv WHERE pv.post_id=p.id) AS view_count,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS like_count,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comment_count,EXISTS(SELECT 1 FROM likes lx WHERE lx.post_id=p.id AND lx.user_id=?) AS liked FROM posts p JOIN users u ON u.id=p.user_id WHERE p.visibility='public' AND (u.account_visibility='public' OR u.username='tikbookstudio' OR (u.account_visibility='private' AND EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=u.id)) OR u.id=?) ";
    const posts=q?await env.DB.prepare(postSql+"AND (p.body LIKE ? OR EXISTS(SELECT 1 FROM post_hashtags ph JOIN hashtags h ON h.id=ph.hashtag_id WHERE ph.post_id=p.id AND h.tag LIKE ?)) ORDER BY p.created_at DESC LIMIT 30").bind(viewer?.id||"",viewer?.id||"",viewer?.id||"",pattern,pattern).all():await env.DB.prepare(postSql+"ORDER BY (SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) DESC,p.created_at DESC LIMIT 30").bind(viewer?.id||"",viewer?.id||"",viewer?.id||"").all();
    return json({ok:true,creators:users.results||[],posts:posts.results||[]},200,corsHeaders);
   }
   const pathParts=path.split("/").filter(Boolean);
   if(pathParts[0]==="api"&&pathParts[1]==="users"&&pathParts.length===5&&pathParts[3]==="connections"&&request.method==="GET"){
    const target=await env.DB.prepare("SELECT id,account_visibility FROM users WHERE username=? COLLATE NOCASE").bind(pathParts[2]).first();
    if(!target)return json({ok:false,error:"Creator not found"},404,corsHeaders);
    const viewer=await authenticatedUser(request,env),isOwner=!!viewer&&viewer.id===target.id;
    const blocked=viewer&&!isOwner?await env.DB.prepare("SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").bind(viewer.id,target.id,target.id,viewer.id).first():null;
    if(blocked)return json({ok:false,error:"This connection list is unavailable"},404,corsHeaders);
    const followsTarget=viewer?await env.DB.prepare("SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?").bind(viewer.id,target.id).first():null;
    if(target.account_visibility==="only_me"&&!isOwner||target.account_visibility==="private"&&!isOwner&&!followsTarget)return json({ok:false,error:"Follow this private account to view its connections"},403,corsHeaders);
    const kind=new URL(request.url).searchParams.get("type")==="following"?"following":"followers";
    const q=(new URL(request.url).searchParams.get("q")||"").trim().slice(0,60),pattern="%"+q+"%";
    const sql=kind==="followers"?"SELECT u.id,u.username,u.display_name,u.avatar_key,u.is_verified,EXISTS(SELECT 1 FROM follows mine WHERE mine.follower_id=? AND mine.followed_id=u.id) AS followed FROM follows f JOIN users u ON u.id=f.follower_id WHERE f.followed_id=? AND (u.username LIKE ? OR u.display_name LIKE ?) AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) ORDER BY f.created_at DESC LIMIT 50":"SELECT u.id,u.username,u.display_name,u.avatar_key,u.is_verified,EXISTS(SELECT 1 FROM follows mine WHERE mine.follower_id=? AND mine.followed_id=u.id) AS followed FROM follows f JOIN users u ON u.id=f.followed_id WHERE f.follower_id=? AND (u.username LIKE ? OR u.display_name LIKE ?) AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=? AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=?)) ORDER BY f.created_at DESC LIMIT 50";
    const rows=await env.DB.prepare(sql).bind(viewer?.id||"",target.id,pattern,pattern,viewer?.id||"",viewer?.id||"").all();
    return json({ok:true,type:kind,connections:rows.results||[]},200,corsHeaders);
   }
   if(pathParts[0]==="api"&&pathParts[1]==="users"&&pathParts.length===3&&request.method==="GET"){
    const profile=await env.DB.prepare("SELECT id,username,display_name,bio,avatar_key,cover_url,creator_category,website_url,instagram_url,tiktok_url,youtube_url,account_type,contact_email,is_verified,(id=(SELECT id FROM users ORDER BY created_at ASC LIMIT 1)) AS is_founder,created_at,account_visibility,(SELECT COUNT(*) FROM follows WHERE followed_id=users.id) AS followers,(SELECT COUNT(*) FROM follows WHERE follower_id=users.id) AS following,(SELECT COUNT(*) FROM posts WHERE user_id=users.id) AS post_count FROM users WHERE username=?").bind(pathParts[2].toLowerCase()).first();
    if(!profile)return json({ok:false,error:"Creator not found"},404,corsHeaders);
    const viewer=await authenticatedUser(request,env);
    const isOwner=!!viewer&&viewer.id===profile.id;
    const blocked=viewer&&!isOwner?await env.DB.prepare("SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").bind(viewer.id,profile.id,profile.id,viewer.id).first():null;
    if(blocked)return json({ok:false,error:"This profile is unavailable"},404,corsHeaders);
    const followsProfile=viewer?await env.DB.prepare("SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?").bind(viewer.id,profile.id).first():null;
    const followRequest=viewer&&!isOwner?await env.DB.prepare("SELECT 1 FROM follow_requests WHERE requester_id=? AND target_id=?").bind(viewer.id,profile.id).first():null;
    if(profile.account_visibility==="only_me"&&!isOwner)return json({ok:false,error:"This account is private"},404,corsHeaders);
    if(profile.account_visibility==="private"&&!isOwner&&!followsProfile)return json({ok:true,profile:{id:profile.id,username:profile.username,display_name:profile.display_name,avatar_key:profile.avatar_key,is_verified:profile.is_verified,account_visibility:"private",followers:profile.followers,following:profile.following,post_count:0,followed:false,requested:!!followRequest,total_likes:0},posts:[],likedPosts:[],savedPosts:[],repostedPosts:[]},200,corsHeaders);
    const postSelect="SELECT p.id,p.user_id,p.body,p.location,p.media_key,p.media_type,p.sound_url,p.created_at,u.username,u.display_name,u.avatar_key,u.is_verified,(u.id=(SELECT id FROM users ORDER BY created_at ASC LIMIT 1)) AS is_founder,(SELECT COUNT(*) FROM post_views pv WHERE pv.post_id=p.id) AS view_count,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS like_count,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comment_count,(SELECT COUNT(*) FROM reposts r WHERE r.post_id=p.id) AS repost_count,EXISTS(SELECT 1 FROM likes lx WHERE lx.post_id=p.id AND lx.user_id=?) AS liked,EXISTS(SELECT 1 FROM bookmarks bx WHERE bx.post_id=p.id AND bx.user_id=?) AS bookmarked FROM posts p JOIN users u ON u.id=p.user_id ";
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS pinned_posts (user_id TEXT NOT NULL,post_id TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,post_id))").run();
    const posts=await env.DB.prepare(postSelect+"WHERE p.user_id=? ORDER BY EXISTS(SELECT 1 FROM pinned_posts pp WHERE pp.post_id=p.id AND pp.user_id=p.user_id) DESC,(SELECT pp.created_at FROM pinned_posts pp WHERE pp.post_id=p.id AND pp.user_id=p.user_id) DESC,p.created_at DESC LIMIT 60").bind(viewer?.id||"",viewer?.id||"",profile.id).all();
    for(const post of (posts.results||[])){post.is_pinned=!!(await env.DB.prepare("SELECT 1 FROM pinned_posts WHERE user_id=? AND post_id=?").bind(profile.id,post.id).first());}
    let likedPosts=[],savedPosts=[],repostedPosts=[];
    if(viewer&&viewer.id===profile.id){
      likedPosts=(await env.DB.prepare(postSelect+"JOIN likes mine ON mine.post_id=p.id WHERE mine.user_id=? AND p.visibility='public' ORDER BY mine.created_at DESC LIMIT 60").bind(viewer.id,viewer.id,viewer.id).all()).results||[];
      savedPosts=(await env.DB.prepare(postSelect+"JOIN bookmarks mine ON mine.post_id=p.id WHERE mine.user_id=? ORDER BY mine.created_at DESC LIMIT 60").bind(viewer.id,viewer.id,viewer.id).all()).results||[];
      repostedPosts=(await env.DB.prepare(postSelect+"JOIN reposts mine ON mine.post_id=p.id WHERE mine.user_id=? AND p.visibility='public' ORDER BY mine.created_at DESC LIMIT 60").bind(viewer.id,viewer.id,viewer.id).all()).results||[];
    }
    const likes=await env.DB.prepare("SELECT COALESCE(SUM((SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id)),0) AS total FROM posts p WHERE p.user_id=?").bind(profile.id).first();
    const followed=viewer?await env.DB.prepare("SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?").bind(viewer.id,profile.id).first():null;
    return json({ok:true,profile:{...profile,followed:!!followed,requested:!!followRequest,total_likes:likes?.total||0},posts:posts.results||[],likedPosts,savedPosts,repostedPosts},200,corsHeaders);
   }
   if(pathParts[0]==="api"&&pathParts[1]==="users"&&pathParts[3]==="follow"&&request.method==="POST"){
    const viewer=await authenticatedUser(request,env);if(!viewer)return json({ok:false,error:"Sign in to follow creators"},401,corsHeaders);
    const target=pathParts[2];if(target===viewer.id)return json({ok:false,error:"You cannot follow yourself"},400,corsHeaders);
    const targetUser=await env.DB.prepare("SELECT id,account_visibility FROM users WHERE id=?").bind(target).first();if(!targetUser)return json({ok:false,error:"Creator not found"},404,corsHeaders);
    const blocked=await env.DB.prepare("SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").bind(viewer.id,target,target,viewer.id).first();if(blocked)return json({ok:false,error:"Following is unavailable for these accounts"},403,corsHeaders);
    const prior=await env.DB.prepare("SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?").bind(viewer.id,target).first();
    if(prior)await env.DB.prepare("DELETE FROM follows WHERE follower_id=? AND followed_id=?").bind(viewer.id,target).run();
    else if(targetUser.account_visibility==="only_me")return json({ok:false,error:"This account is set to Only me"},403,corsHeaders);
    else if(targetUser.account_visibility==="private"){
      const pending=await env.DB.prepare("SELECT id FROM follow_requests WHERE requester_id=? AND target_id=?").bind(viewer.id,target).first();
      if(pending){await env.DB.prepare("DELETE FROM follow_requests WHERE id=?").bind(pending.id).run();const count=await env.DB.prepare("SELECT COUNT(*) AS count FROM follows WHERE followed_id=?").bind(target).first();return json({ok:true,following:false,requested:false,followerCount:count.count},200,corsHeaders);}
      await env.DB.prepare("INSERT OR IGNORE INTO follow_requests(id,requester_id,target_id) VALUES(?,?,?)").bind(crypto.randomUUID(),viewer.id,target).run();
      await env.DB.prepare("INSERT INTO notifications(id,recipient_id,actor_id,type,post_id,message) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),target,viewer.id,"follow_request",null,"requested to follow you").run();
      const count=await env.DB.prepare("SELECT COUNT(*) AS count FROM follows WHERE followed_id=?").bind(target).first();return json({ok:true,following:false,requested:true,followerCount:count.count},200,corsHeaders);
    } else {await env.DB.prepare("INSERT INTO follows(follower_id,followed_id) VALUES(?,?)").bind(viewer.id,target).run();await env.DB.prepare("INSERT INTO notifications(id,recipient_id,actor_id,type,post_id,message) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),target,viewer.id,"follow",null,"started following you").run();}
    const count=await env.DB.prepare("SELECT COUNT(*) AS count FROM follows WHERE followed_id=?").bind(target).first();
    return json({ok:true,following:!prior,requested:false,followerCount:count.count},200,corsHeaders);
   }
   if(path==="/api/follow-requests"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in first"},401,corsHeaders);
    const rows=await env.DB.prepare("SELECT r.id,r.created_at,u.id AS user_id,u.username,u.display_name,u.avatar_key FROM follow_requests r JOIN users u ON u.id=r.requester_id WHERE r.target_id=? ORDER BY r.created_at DESC LIMIT 100").bind(user.id).all();
    return json({ok:true,requests:rows.results||[]},200,corsHeaders);
   }
   const followRequestRoute=path.match(/^\/api\/follow-requests\/([a-f0-9-]+)$/i);
   if(followRequestRoute&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in first"},401,corsHeaders);
    let body={};try{body=await request.json()}catch{}
    const req=await env.DB.prepare("SELECT id,requester_id FROM follow_requests WHERE id=? AND target_id=?").bind(followRequestRoute[1],user.id).first();
    if(!req)return json({ok:false,error:"Follow request not found"},404,corsHeaders);
    if(body.action==="approve"){
     const blocked=await env.DB.prepare("SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").bind(user.id,req.requester_id,req.requester_id,user.id).first();
     if(blocked){await env.DB.prepare("DELETE FROM follow_requests WHERE id=?").bind(req.id).run();return json({ok:false,error:"This request can no longer be approved because one account has blocked the other."},403,corsHeaders);}
     await env.DB.prepare("INSERT OR IGNORE INTO follows(follower_id,followed_id) VALUES(?,?)").bind(req.requester_id,user.id).run();
     await env.DB.prepare("INSERT INTO notifications(id,recipient_id,actor_id,type,post_id,message) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),req.requester_id,user.id,"follow_approved",null,"approved your follow request").run();
    }
    else if(body.action!=="reject")return json({ok:false,error:"Choose approve or reject"},400,corsHeaders);
    await env.DB.prepare("DELETE FROM follow_requests WHERE id=? AND target_id=?").bind(req.id,user.id).run();
    return json({ok:true,approved:body.action==="approve"},200,corsHeaders);
   }
   if(path==="/api/referrals/event"&&request.method==="POST"){
    await ensureReferralTables(env);
    let body={};try{body=await request.json()}catch{return json({ok:false,error:"Invalid JSON body"},400,corsHeaders)}
    const code=String(body.code||"").trim().toLowerCase(),type=String(body.type||""),visitorKey=String(body.visitorKey||"");
    if(!["click","install"].includes(type)||! /^[a-z0-9_]{3,24}$/.test(code)||! /^[a-zA-Z0-9_-]{20,80}$/.test(visitorKey))return json({ok:false,error:"Invalid referral event"},400,corsHeaders);
    let ref=await env.DB.prepare("SELECT user_id FROM referral_codes WHERE code=?").bind(code).first();
    if(!ref){const owner=await env.DB.prepare("SELECT id FROM users WHERE username=?").bind(code).first();if(owner){await env.DB.prepare("INSERT OR IGNORE INTO referral_codes(user_id,code) VALUES(?,?)").bind(owner.id,code).run();ref={user_id:owner.id}}}
    if(!ref)return json({ok:false,error:"Referral link not found"},404,corsHeaders);
    await env.DB.prepare("INSERT OR IGNORE INTO referral_events(id,referrer_user_id,event_type,visitor_key) VALUES(?,?,?,?)").bind(crypto.randomUUID(),ref.user_id,type,visitorKey).run();
    return json({ok:true,recorded:true},200,corsHeaders);
   }
   if(path==="/api/referrals/me"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view your referral link"},401,corsHeaders);
    await ensureReferralTables(env);
    const code=String(user.username||"").toLowerCase();
    await env.DB.prepare("INSERT OR IGNORE INTO referral_codes(user_id,code) VALUES(?,?)").bind(user.id,code).run();
    const stats=await env.DB.prepare("SELECT event_type,COUNT(*) AS count FROM referral_events WHERE referrer_user_id=? GROUP BY event_type").bind(user.id).all();
    const counts={click:0,install:0,signup:0};for(const row of stats.results||[])counts[row.event_type]=row.count;
    return json({ok:true,code,link:"https://tikbook-web.charlesilo995.workers.dev/?ref="+encodeURIComponent(code),counts},200,corsHeaders);
   }
   if (path === "/api/auth/register" && request.method === "POST") {
    let body; try { body = await request.json(); } catch { return json({ok:false,error:"Invalid JSON body"},400,corsHeaders); }
    const email=String(body.email||"").trim().toLowerCase(), username=String(body.username||"").trim().toLowerCase(), displayName=String(body.displayName||"").trim(), password=String(body.password||""), sellerEnabled=body.sellerEnabled===true?1:0;
    const referralCode=String(body.referralCode||"").trim().toLowerCase();
    const dateOfBirth=String(body.dateOfBirth||"").trim();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth))return json({ok:false,error:"Enter your date of birth"},400,corsHeaders);
    const birthDate=new Date(dateOfBirth+"T00:00:00.000Z");
    if(!Number.isFinite(birthDate.getTime())||birthDate.toISOString().slice(0,10)!==dateOfBirth||birthDate.getTime()>Date.now())return json({ok:false,error:"Enter a valid date of birth that is not in the future"},400,corsHeaders);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254) return json({ok:false,error:"Enter a valid email address"},400,corsHeaders);
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return json({ok:false,error:"Username must be 3–24 characters using letters, numbers or underscores"},400,corsHeaders);
    if (displayName.length<2 || displayName.length>50) return json({ok:false,error:"Display name must be 2–50 characters"},400,corsHeaders);
    if (password.length<10 || password.length>128) return json({ok:false,error:"Password must be at least 10 characters and no more than 128"},400,corsHeaders);
    stage = "register:duplicate-check";
    const duplicate=await env.DB.prepare("SELECT email, username FROM users WHERE email = ? OR username = ? LIMIT 1").bind(email,username).first();
    if (duplicate) return json({ok:false,error:"That "+(duplicate.email===email?"email":"username")+" is already registered"},409,corsHeaders);
    stage = "register:password-hash";
    const pw=await hashPassword(password), userId=crypto.randomUUID();
    stage = "register:insert-user";
    await env.DB.prepare("INSERT INTO users (id,email,username,password_hash,display_name,seller_enabled,date_of_birth) VALUES (?,?,?,?,?,?,?)").bind(userId,email,username,pw.salt+":"+pw.hash,displayName,sellerEnabled,dateOfBirth).run();
    await ensureReferralTables(env);await env.DB.prepare("INSERT OR IGNORE INTO referral_codes(user_id,code) VALUES(?,?)").bind(userId,username).run();
    if(referralCode&&/^[a-z0-9_]{3,24}$/.test(referralCode)){await ensureReferralTables(env);const ref=await env.DB.prepare("SELECT user_id FROM referral_codes WHERE code=?").bind(referralCode).first();if(ref&&ref.user_id!==userId)await env.DB.prepare("INSERT OR IGNORE INTO referral_events(id,referrer_user_id,event_type,visitor_key,referred_user_id) VALUES(?,?,?,?,?)").bind(crypto.randomUUID(),ref.user_id,"signup","signup_"+userId,userId).run();}
    stage = "register:fetch-user";
    const user=await env.DB.prepare("SELECT id,email,username,display_name,bio,avatar_key,is_verified,created_at,account_visibility,seller_enabled FROM users WHERE id = ?").bind(userId).first();
    stage = "register:create-session";
    const session=await createSession(env,userId);
    await recordLoginActivity(env,request,userId,"Account created");
    return json({ok:true,message:"Account created",user:publicUser(user),...session},201,corsHeaders);
   }
   if (path === "/api/auth/login" && request.method === "POST") {
    let body; try { body=await request.json(); } catch { return json({ok:false,error:"Invalid JSON body"},400,corsHeaders); }
    const identity=String(body.emailOrUsername||"").trim().toLowerCase(), password=String(body.password||"");
    if (!identity || !password) return json({ok:false,error:"Enter your email or username and password"},400,corsHeaders);
    const user=await env.DB.prepare("SELECT id,email,username,password_hash,display_name,bio,avatar_key,is_verified,created_at,account_visibility,seller_enabled FROM users WHERE email = ? OR username = ? LIMIT 1").bind(identity,identity).first();
    if (!user || !(await verifyPassword(password,user.password_hash))) return json({ok:false,error:"Incorrect email/username or password"},401,corsHeaders);
    const session=await createSession(env,user.id);
    await recordLoginActivity(env,request,user.id,"Sign-in successful");
    const {password_hash,...safeUser}=user;
    return json({ok:true,message:"Login successful",user:publicUser(safeUser),...session},200,corsHeaders);
   }
   if(path==="/api/auth/login-activity"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view login activity"},401,corsHeaders);
    await ensureLoginActivityTable(env);const rows=await env.DB.prepare("SELECT id,activity,device_label,created_at FROM login_activity WHERE user_id=? ORDER BY created_at DESC LIMIT 30").bind(user.id).all();return json({ok:true,events:rows.results||[]},200,corsHeaders);
   }
   if(path==="/api/auth/sessions"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view sessions"},401,corsHeaders);
    const match=(request.headers.get("authorization")||"").match(/^Bearer\s+([a-f0-9]{64})$/i);const currentHash=match?await digest(match[1]):"";
    const rows=await env.DB.prepare("SELECT id,created_at,expires_at,CASE WHEN token_hash=? THEN 1 ELSE 0 END AS is_current FROM sessions WHERE user_id=? AND expires_at>? ORDER BY created_at DESC").bind(currentHash,user.id,new Date().toISOString()).all();
    return json({ok:true,sessions:rows.results||[]},200,corsHeaders);
   }
   if(path==="/api/auth/sessions/revoke-others"&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to manage sessions"},401,corsHeaders);
    const match=(request.headers.get("authorization")||"").match(/^Bearer\s+([a-f0-9]{64})$/i);if(!match)return json({ok:false,error:"Current session not found"},401,corsHeaders);
    const currentHash=await digest(match[1]);await env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND token_hash<>?").bind(user.id,currentHash).run();
    return json({ok:true,message:"Other sessions signed out"},200,corsHeaders);
   }
   if(path==="/api/auth/change-password"&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to change your password"},401,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid JSON body"},400,corsHeaders)}
    const currentPassword=String(body.currentPassword||""),newPassword=String(body.newPassword||"");
    if(!currentPassword||!newPassword)return json({ok:false,error:"Enter your current and new passwords"},400,corsHeaders);
    if(newPassword.length<10||newPassword.length>128)return json({ok:false,error:"New password must be 10–128 characters"},400,corsHeaders);
    const account=await env.DB.prepare("SELECT password_hash FROM users WHERE id=?").bind(user.id).first();
    if(!account||!(await verifyPassword(currentPassword,account.password_hash)))return json({ok:false,error:"Your current password is incorrect"},401,corsHeaders);
    if(await verifyPassword(newPassword,account.password_hash))return json({ok:false,error:"Choose a password you have not used before"},400,corsHeaders);
    const hashed=await hashPassword(newPassword);
    await env.DB.prepare("UPDATE users SET password_hash=? WHERE id=?").bind(hashed.salt+":"+hashed.hash,user.id).run();
    const match=(request.headers.get("authorization")||"").match(/^Bearer\s+([a-f0-9]{64})$/i);
    if(match){const currentHash=await digest(match[1]);await env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND token_hash<>?").bind(user.id,currentHash).run();}
    return json({ok:true,message:"Password changed. Other devices have been signed out."},200,corsHeaders);
   }
   if (path === "/api/auth/me" && request.method === "GET") {
    const user=await authenticatedUser(request,env);
    if (!user) return json({ok:false,error:"Session is missing or expired"},401,corsHeaders);
    return json({ok:true,user:publicUser(user)},200,corsHeaders);
   }
   if (path === "/api/auth/logout" && request.method === "POST") {
    const match=(request.headers.get("authorization")||"").match(/^Bearer\s+([a-f0-9]{64})$/i);
    if (match) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await digest(match[1])).run();
    return json({ok:true,message:"Logged out"},200,corsHeaders);
   }
   if(path==="/api/announcements"&&request.method==="GET"){
    const rows=await env.DB.prepare("SELECT id,title,body,created_at FROM founder_content WHERE kind='announcement' AND status='queued' ORDER BY updated_at DESC LIMIT 5").all();
    return json({ok:true,announcements:rows.results||[]},200,corsHeaders);
   }
   if(path==="/api/admin/founder-content"&&(request.method==="GET"||request.method==="POST"||request.method==="DELETE")){
    const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    if(request.method==="GET"){
     const posts=await env.DB.prepare("SELECT id,body,media_type,created_at FROM posts WHERE user_id=? AND visibility='public' ORDER BY created_at DESC LIMIT 50").bind(user.id).all();
     const items=await env.DB.prepare("SELECT id,kind,post_id,title,body,status,created_at,updated_at FROM founder_content ORDER BY updated_at DESC LIMIT 100").all();
     return json({ok:true,posts:posts.results||[],items:items.results||[]},200,corsHeaders);
    }
    if(request.method==="DELETE"){
     let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid request"},400,corsHeaders)}
     if(!body.id)return json({ok:false,error:"Content item ID is required"},400,corsHeaders);
     await env.DB.prepare("DELETE FROM founder_content WHERE id=?").bind(String(body.id)).run();
     return json({ok:true,message:"Draft removed"},200,corsHeaders);
    }
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid content"},400,corsHeaders)}
    if(body.action==="publish"||body.action==="unpublish"){
     const id=String(body.id||"");if(!id)return json({ok:false,error:"Content item ID is required"},400,corsHeaders);
     const item=await env.DB.prepare("SELECT id,kind FROM founder_content WHERE id=?").bind(id).first();
     if(!item||item.kind!=="announcement")return json({ok:false,error:"Announcement draft not found"},404,corsHeaders);
     const status=body.action==="publish"?"queued":"draft";
     await env.DB.prepare("UPDATE founder_content SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(status,id).run();
     return json({ok:true,message:status==="queued"?"Announcement is now public":"Announcement moved back to private drafts",status},200,corsHeaders);
    }
    const kind=String(body.kind||"");
    if(kind==="featured_post"){
     const postId=String(body.postId||"");if(!postId)return json({ok:false,error:"Choose a post to feature"},400,corsHeaders);
     const post=await env.DB.prepare("SELECT id FROM posts WHERE id=? AND user_id=? AND visibility='public'").bind(postId,user.id).first();
     if(!post)return json({ok:false,error:"Only your own public posts can be added"},404,corsHeaders);
     const id=crypto.randomUUID();
     await env.DB.prepare("INSERT INTO founder_content(id,kind,post_id,title,body,status) VALUES(?,'featured_post',?,'','', 'draft') ON CONFLICT(kind,post_id) DO UPDATE SET updated_at=CURRENT_TIMESTAMP,status='draft'").bind(id,postId).run();
     return json({ok:true,message:"Featured placement saved as a private draft"},200,corsHeaders);
    }
    if(kind==="announcement"){
     const title=String(body.title||"").trim().slice(0,100),message=String(body.body||"").trim().slice(0,2000);
     if(title.length<3||message.length<5)return json({ok:false,error:"Enter an announcement title and message"},400,corsHeaders);
     await env.DB.prepare("INSERT INTO founder_content(id,kind,title,body,status) VALUES(?,'announcement',?,?, 'draft')").bind(crypto.randomUUID(),title,message).run();
     return json({ok:true,message:"Announcement saved privately as a draft"},200,corsHeaders);
    }
    return json({ok:false,error:"Unsupported content type"},400,corsHeaders);
   }
   if(path==="/api/creator/eligibility"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view creator eligibility"},401,corsHeaders);
    const row=await env.DB.prepare("SELECT config_json FROM creator_program_config WHERE id=1").first();
    let config;try{config=JSON.parse(row?.config_json||"{}")}catch{config={}}
    const totals=await env.DB.prepare("SELECT COUNT(*) AS posts,COALESCE(SUM((SELECT COUNT(*) FROM post_views v WHERE v.post_id=p.id)),0) AS views FROM posts p WHERE p.user_id=? AND p.visibility='public'").bind(user.id).first();
    const followers=await env.DB.prepare("SELECT COUNT(*) AS count FROM follows WHERE followed_id=?").bind(user.id).first();
    const recent=await env.DB.prepare("SELECT COUNT(*) AS count FROM post_views v JOIN posts p ON p.id=v.post_id WHERE p.user_id=? AND p.visibility='public' AND v.eligible=1 AND v.created_at>=datetime('now','-30 days')").bind(user.id).first();
    const ageDays=Math.max(0,Math.floor((Date.now()-new Date(user.created_at).getTime())/86400000));
    return json({ok:true,program:config,metrics:{followers:followers?.count||0,views30Days:recent?.count||0,publicPosts:totals?.posts||0,accountAgeDays:ageDays,verified:Boolean(user.is_verified)},draft:true},200,corsHeaders);
   }
   if(path==="/api/admin/ai-script"&&request.method==="POST"){
 const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Founder access only"},403,corsHeaders);
 let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid request"},400,corsHeaders)}
 const topic=String(body.topic||"").trim().slice(0,180),format=String(body.format||"Naija comedy skit").trim().slice(0,60),language=String(body.language||"Nigerian Pidgin and English").trim().slice(0,60),tone=String(body.tone||"funny, warm and family-friendly").trim().slice(0,80);
 if(!topic)return json({ok:false,error:"Enter a video topic first"},400,corsHeaders);
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS founder_ai_usage(day TEXT PRIMARY KEY,requests INTEGER NOT NULL DEFAULT 0,neurons INTEGER NOT NULL DEFAULT 0)").run();
 const day=new Date().toISOString().slice(0,10),usage=await env.DB.prepare("SELECT requests,neurons FROM founder_ai_usage WHERE day=?").bind(day).first();
 if((usage?.requests||0)>=3||(usage?.neurons||0)>=7000)return json({ok:false,error:"Your founder AI free daily limit has been reached. Try again after the daily reset."},429,corsHeaders);
 try{
  const result=await env.AI.run("@cf/zai-org/glm-4.7-flash",{messages:[{role:"system",content:"You are TIKBOOK Studio, a creative producer for original short-form Nigerian entertainment. Create only original, safe, family-friendly concepts. Never copy existing films, creators, characters or copyrighted songs. Return a useful production pack in plain text with these headings: TITLE, 2-SECOND HOOK, 20-30 SECOND SCRIPT (with scene timing and dialogue), SOUND AND VOICE DIRECTION (original sounds/music only), ON-SCREEN CAPTIONS, VIDEO GENERATION PROMPT (vertical 9:16), POST CAPTION, HASHTAGS. Use natural Nigerian English or Pidgin as requested. Keep it concise and shootable."},{role:"user",content:"Create an original TIKBOOK video. Topic: "+topic+"; format: "+format+"; language: "+language+"; tone: "+tone+". Make it entertaining and end with a natural reason to comment or share."}],max_tokens:650,temperature:0.8});
  const textOut=typeof result==="string"?result:(result?.response||result?.output_text||JSON.stringify(result));
  const neurons=Number(result?.usage?.neurons||0);
  await env.DB.prepare("INSERT INTO founder_ai_usage(day,requests,neurons) VALUES(?,1,?) ON CONFLICT(day) DO UPDATE SET requests=requests+1,neurons=neurons+excluded.neurons").bind(day,neurons).run();
  return json({ok:true,content:String(textOut).slice(0,12000),remainingToday:Math.max(0,2-(usage?.requests||0)),neuronsUsed:neurons,notice:"Founder-only AI script generation. Video rendering and sound production are not included in this free text-generation step."},200,corsHeaders);
 }catch(error){console.error("FOUNDER_AI_SCRIPT_FAILED",error?.message||error);return json({ok:false,error:"TIKBOOK AI is temporarily unavailable or the free daily allowance has been reached. No paid video generation was started."},503,corsHeaders)}
}
if(path==="/api/admin/auto-content"&&request.method==="GET"){
 const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
 const rows=await env.DB.prepare("SELECT id,caption,video_url,media_type,scheduled_at,status,post_id,created_at,published_at FROM auto_content_queue WHERE owner_id=? ORDER BY scheduled_at ASC LIMIT 40").bind(user.id).all();
 return json({ok:true,items:rows.results||[]},200,corsHeaders);
}
if(path==="/api/admin/auto-content"&&request.method==="POST"){
 const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
 let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid request"},400,corsHeaders)}
 const mediaUrl=String(body.mediaUrl||body.videoUrl||"").trim(),caption=String(body.caption||"").trim().slice(0,2000),scheduledAt=String(body.scheduledAt||"").trim(),time=Date.parse(scheduledAt);
 let mediaPath="";try{const parsed=new URL(mediaUrl);if(parsed.protocol==="https:")mediaPath=parsed.pathname.toLowerCase()}catch{}
 const mediaType=/\\.(mp4|webm|mov)$/i.test(mediaPath)?"video":/\\.(jpg|jpeg|png|webp|gif)$/i.test(mediaPath)?"image":"";
 if(!mediaType)return json({ok:false,error:"Use a direct HTTPS image (JPG, PNG, WEBP) or video (MP4, WEBM, MOV) URL."},400,corsHeaders);
 if(!Number.isFinite(time)||time<Date.now()-60000||time>Date.now()+30*86400000)return json({ok:false,error:"Choose a valid time within the next 30 days"},400,corsHeaders);
 const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO auto_content_queue(id,owner_id,caption,video_url,media_type,scheduled_at,status) VALUES(?,?,?,?,?,?,?)").bind(id,user.id,caption,mediaUrl,mediaType,new Date(time).toISOString(),"scheduled").run();
 return json({ok:true,item:{id,caption,video_url:mediaUrl,media_type:mediaType,scheduled_at:new Date(time).toISOString(),status:"scheduled"}},201,corsHeaders);
}
   if(path==="/api/admin/platform-overview"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);
    if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    const row=await env.DB.prepare("SELECT (SELECT COUNT(*) FROM users) AS registrations,(SELECT COUNT(*) FROM users WHERE created_at>=datetime('now','-7 days')) AS registrations_7d,(SELECT COUNT(*) FROM users WHERE created_at>=datetime('now','-30 days')) AS registrations_30d,(SELECT COUNT(*) FROM posts) AS posts,(SELECT COUNT(*) FROM posts WHERE media_type='video') AS videos,(SELECT COUNT(*) FROM posts WHERE created_at>=datetime('now','-7 days')) AS posts_7d,(SELECT COUNT(*) FROM post_views) AS video_and_post_views,(SELECT COUNT(*) FROM post_views WHERE created_at>=datetime('now','-7 days')) AS views_7d,(SELECT COUNT(DISTINCT viewer_user_id) FROM post_views WHERE viewer_user_id IS NOT NULL AND created_at>=datetime('now','-7 days')) AS active_viewers_7d,(SELECT COUNT(*) FROM likes) AS likes,(SELECT COUNT(*) FROM comments) AS comments,(SELECT COUNT(*) FROM reposts) AS reposts,(SELECT COUNT(*) FROM ad_campaigns WHERE status='pending_review') AS ads_pending,(SELECT COUNT(*) FROM ad_campaigns WHERE status='approved') AS ads_approved,(SELECT COUNT(*) FROM referral_events WHERE event_type='click') AS referral_clicks,(SELECT COUNT(*) FROM referral_events WHERE event_type='install') AS referral_installs,(SELECT COUNT(*) FROM referral_events WHERE event_type='signup') AS referral_signups,(SELECT COUNT(*) FROM orders) AS orders").first();
    return json({ok:true,stats:row||{},generated_at:new Date().toISOString(),note:"Counts reflect records currently stored in TIKBOOK. Active viewers counts signed-in viewers only."},200,corsHeaders);
   }
   if(path==="/api/admin/referral-overview"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);
    if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    await ensureReferralTables(env);
    const leaders=await env.DB.prepare("SELECT u.username,u.display_name,COUNT(CASE WHEN e.event_type='click' THEN 1 END) AS clicks,COUNT(CASE WHEN e.event_type='install' THEN 1 END) AS installs,COUNT(CASE WHEN e.event_type='signup' THEN 1 END) AS signups,MAX(e.created_at) AS last_activity FROM referral_codes c JOIN users u ON u.id=c.user_id LEFT JOIN referral_events e ON e.referrer_user_id=c.user_id GROUP BY c.user_id,u.username,u.display_name ORDER BY signups DESC,clicks DESC LIMIT 12").all();
    const recent=await env.DB.prepare("SELECT e.event_type,e.created_at,u.username AS referrer FROM referral_events e JOIN users u ON u.id=e.referrer_user_id WHERE e.event_type='signup' ORDER BY e.created_at DESC LIMIT 12").all();
    return json({ok:true,leaders:leaders.results||[],recent_signups:recent.results||[]},200,corsHeaders);
   }
   if(path==="/api/admin/creator-review"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    const totals=await env.DB.prepare("SELECT COUNT(*) AS qualified_views,COUNT(DISTINCT p.user_id) AS creators,COUNT(DISTINCT p.id) AS posts FROM post_views v JOIN posts p ON p.id=v.post_id WHERE v.eligible=1 AND v.created_at>=datetime('now','-30 days') AND p.visibility='public'").first();
    const creators=await env.DB.prepare("SELECT u.username,COUNT(*) AS qualified_views,COUNT(DISTINCT p.id) AS public_posts,MAX(v.created_at) AS last_qualified_view FROM post_views v JOIN posts p ON p.id=v.post_id JOIN users u ON u.id=p.user_id WHERE v.eligible=1 AND v.created_at>=datetime('now','-30 days') AND p.visibility='public' GROUP BY p.user_id,u.username ORDER BY qualified_views DESC LIMIT 20").all();
    const configRow=await env.DB.prepare("SELECT config_json,updated_at FROM creator_program_config WHERE id=1").first();let program={};try{program=JSON.parse(configRow?.config_json||"{}")}catch{}
    return json({ok:true,period_days:30,totals:totals||{},top_creators:creators.results||[],program_status:program.status||"draft",updated_at:configRow?.updated_at||null},200,corsHeaders);
   }
   if(path==="/api/admin/creator-program"&&(request.method==="GET"||request.method==="PATCH")){
    const user=await authenticatedUser(request,env);if(!user||user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Admin access required"},403,corsHeaders);
    const row=await env.DB.prepare("SELECT config_json,updated_at FROM creator_program_config WHERE id=1").first();
    let config;try{config=JSON.parse(row?.config_json||"{}")}catch{config={}}
    if(request.method==="GET")return json({ok:true,program:config,updated_at:row?.updated_at||null},200,corsHeaders);
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid programme settings"},400,corsHeaders)}
    const fields=[["minFollowers",1,100000000],["minViews30Days",1,1000000000],["minPublicPosts",1,1000000],["minAccountAgeDays",1,36500]];
    const next={...config,status:"draft",requireVerified:Boolean(body.requireVerified)};
    for(const [key,min,max] of fields){const value=Number(body[key]);if(!Number.isInteger(value)||value<min||value>max)return json({ok:false,error:"Enter valid positive whole numbers for all eligibility requirements."},400,corsHeaders);next[key]=value}
    await env.DB.prepare("UPDATE creator_program_config SET config_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=1").bind(JSON.stringify(next)).run();
    return json({ok:true,message:"Draft eligibility rules saved. They are not published and monetization remains disabled.",program:next},200,corsHeaders);
   }
   if(path==="/api/live/discover"&&request.method==="GET"){
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS live_rooms (id TEXT PRIMARY KEY,host_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,audience TEXT NOT NULL DEFAULT 'public',category TEXT NOT NULL DEFAULT 'General',status TEXT NOT NULL DEFAULT 'ready',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
    const rooms=await env.DB.prepare("SELECT r.id,r.title,r.category,r.status,r.created_at,r.planned_start,u.username AS host_username FROM live_rooms r JOIN users u ON u.id=r.host_id WHERE r.audience='public' AND r.status='ready' ORDER BY r.created_at DESC LIMIT 30").all();
    return json({ok:true,rooms:rooms.results||[],broadcastingEnabled:false},200,corsHeaders);
   }
   if(path==="/api/live/rooms"&&(request.method==="GET"||request.method==="POST")){
 const user=await authenticatedUser(request,env);
 if(!user)return json({ok:false,error:"Sign in to open Live Center"},401,corsHeaders);
 if(user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Founder Live Center access only"},403,corsHeaders);
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS live_rooms (id TEXT PRIMARY KEY,host_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,audience TEXT NOT NULL DEFAULT 'public',category TEXT NOT NULL DEFAULT 'General',status TEXT NOT NULL DEFAULT 'ready',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
 for(const col of ["settings_json TEXT NOT NULL DEFAULT '{}'","planned_start TEXT"]){try{await env.DB.prepare("ALTER TABLE live_rooms ADD COLUMN "+col).run()}catch(e){}}
 if(request.method==="GET"){
 const rooms=await env.DB.prepare("SELECT id,title,audience,category,status,created_at,settings_json,planned_start FROM live_rooms WHERE host_id=? ORDER BY created_at DESC LIMIT 20").bind(user.id).all();
 return json({ok:true,rooms:rooms.results||[],broadcastingEnabled:false},200,corsHeaders);
 }
 let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid room details"},400,corsHeaders)}
 const title=String(body.title||"").trim().slice(0,80);
 const audience=["public","followers","private"].includes(body.audience)?body.audience:"public";
 const category=String(body.category||"General").trim().slice(0,40)||"General";
 if(!title)return json({ok:false,error:"Enter a title for your Live Room."},400,corsHeaders);
 const id=crypto.randomUUID();
 await env.DB.prepare("INSERT INTO live_rooms(id,host_id,title,audience,category,status) VALUES(?,?,?,?,?,'ready')").bind(id,user.id,title,audience,category).run();
 return json({ok:true,room:{id,title,audience,category,status:"ready"},broadcastingEnabled:false,message:"Live Room created and ready. Broadcasting remains off."},201,corsHeaders);
}
if(path.startsWith("/api/live/rooms/")&&request.method==="PATCH"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to update Live Room"},401,corsHeaders);
    if(user.id!=="d739dc27-0117-454f-9472-ff7eb1cf9458")return json({ok:false,error:"Founder Live Center access only"},403,corsHeaders);
    const roomId=decodeURIComponent(path.slice("/api/live/rooms/".length));
    let body;try{body=await request.json()}catch{return json({ok:false,error:"Invalid room settings"},400,corsHeaders)}
    const title=String(body.title||"").trim().slice(0,80),audience=["public","followers","private"].includes(body.audience)?body.audience:"public",category=String(body.category||"General").trim().slice(0,40)||"General";
    let settings={};try{settings=JSON.parse(JSON.stringify(body.settings||{}))}catch{return json({ok:false,error:"Invalid settings"},400,corsHeaders)}
    if(JSON.stringify(settings).length>8000)return json({ok:false,error:"Live settings are too large"},413,corsHeaders);
    const planned=String(body.plannedStart||"").slice(0,40)||null;
    const result=await env.DB.prepare("UPDATE live_rooms SET title=?,audience=?,category=?,settings_json=?,planned_start=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND host_id=?").bind(title||"TIKBOOK Founder Live Room",audience,category,JSON.stringify(settings),planned,roomId,user.id).run();
    if(!result.meta?.changes)return json({ok:false,error:"Live Room not found"},404,corsHeaders);
    return json({ok:true,message:"Live Room settings saved to your TIKBOOK account. Broadcasting remains off."},200,corsHeaders);
   }
   if(path==="/api/live/eligibility"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to check Live eligibility"},401,corsHeaders);
    const configRow=await env.DB.prepare("SELECT config_json FROM creator_program_config WHERE id=1").first();let cfg={};try{cfg=JSON.parse(configRow?.config_json||"{}")}catch{}
    const requirements={minFollowers:Number(cfg.minFollowers||1000),minViews30Days:Number(cfg.minViews30Days||10000),minPublicPosts:Number(cfg.minPublicPosts||10),minAccountAgeDays:Number(cfg.minAccountAgeDays||30),requireVerified:Boolean(cfg.requireVerified)};
    const u=await env.DB.prepare("SELECT created_at,is_verified FROM users WHERE id=?").bind(user.id).first();
    const followers=await env.DB.prepare("SELECT COUNT(*) AS n FROM follows WHERE followed_id=?").bind(user.id).first();
    const posts=await env.DB.prepare("SELECT COUNT(*) AS n FROM posts WHERE user_id=? AND visibility='public'").bind(user.id).first();
    const views=await env.DB.prepare("SELECT COUNT(*) AS n FROM post_views v JOIN posts p ON p.id=v.post_id WHERE p.user_id=? AND p.visibility='public' AND v.created_at>=datetime('now','-30 days')").bind(user.id).first();
    const created=String(u?.created_at||new Date().toISOString()).replace(" ","T");const ageDays=Math.max(0,Math.floor((Date.now()-new Date(created.endsWith("Z")?created:created+"Z").getTime())/86400000));
    const progress={followers:Number(followers?.n||0),views30Days:Number(views?.n||0),publicPosts:Number(posts?.n||0),accountAgeDays:ageDays,verified:Boolean(u?.is_verified)};
    const checks={followers:progress.followers>=requirements.minFollowers,views30Days:progress.views30Days>=requirements.minViews30Days,publicPosts:progress.publicPosts>=requirements.minPublicPosts,accountAgeDays:progress.accountAgeDays>=requirements.minAccountAgeDays,verified:!requirements.requireVerified||progress.verified};
    const founderAccess=user.id==="d739dc27-0117-454f-9472-ff7eb1cf9458";const eligible=founderAccess||Object.values(checks).every(Boolean);return json({ok:true,eligible,founderAccess,requirements,progress,checks,message:founderAccess?"Founder Live Center access is enabled.":eligible?"Your account meets the current Live access requirements.":"Keep growing your account to unlock Live."},200,corsHeaders);
   }
   if(path==="/api/creator/analytics"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view creator analytics"},401,corsHeaders);
    const totals=await env.DB.prepare("SELECT COUNT(*) AS post_count,COALESCE(SUM((SELECT COUNT(*) FROM post_views v WHERE v.post_id=p.id)),0) AS views,COALESCE(SUM((SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id)),0) AS likes,COALESCE(SUM((SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id)),0) AS comments,COALESCE(SUM((SELECT COUNT(*) FROM reposts r WHERE r.post_id=p.id)),0) AS shares FROM posts p WHERE p.user_id=? AND p.visibility='public'").bind(user.id).first();
    const followers=await env.DB.prepare("SELECT COUNT(*) AS count FROM follows WHERE followed_id=?").bind(user.id).first();
    const recent=await env.DB.prepare("SELECT COUNT(*) AS count FROM post_views v JOIN posts p ON p.id=v.post_id WHERE p.user_id=? AND v.created_at>=datetime('now','-7 days')").bind(user.id).first();
    const top=await env.DB.prepare("SELECT p.id,p.body,p.location,p.media_key,p.media_type,p.sound_url,p.created_at,(SELECT COUNT(*) FROM post_views v WHERE v.post_id=p.id) AS views,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS likes,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comments,(SELECT COUNT(*) FROM reposts r WHERE r.post_id=p.id) AS shares FROM posts p WHERE p.user_id=? AND p.visibility='public' ORDER BY views DESC,p.created_at DESC LIMIT 5").bind(user.id).all();
    return json({ok:true,totals:totals||{},followers:followers?.count||0,views_last_7_days:recent?.count||0,top_posts:top.results||[]},200,corsHeaders);
   }
   if(path==="/api/creator/growth"&&request.method==="GET"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in to view creator growth insights"},401,corsHeaders);
    const daily=await env.DB.prepare("SELECT date(v.created_at) AS day,COUNT(*) AS views FROM post_views v JOIN posts p ON p.id=v.post_id WHERE p.user_id=? AND p.visibility='public' AND v.created_at>=datetime('now','-6 days') GROUP BY date(v.created_at) ORDER BY day ASC").bind(user.id).all();
    const formats=await env.DB.prepare("SELECT COALESCE(p.media_type,'text') AS media_type,COUNT(DISTINCT p.id) AS posts,COALESCE(SUM((SELECT COUNT(*) FROM post_views v WHERE v.post_id=p.id)),0) AS views,COALESCE(SUM((SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id)),0) AS likes,COALESCE(SUM((SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id)),0) AS comments FROM posts p WHERE p.user_id=? AND p.visibility='public' GROUP BY COALESCE(p.media_type,'text') ORDER BY views DESC").bind(user.id).all();
    const engagement=await env.DB.prepare("SELECT p.id,p.body,p.media_type,p.created_at,(SELECT COUNT(*) FROM post_views v WHERE v.post_id=p.id) AS views,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) AS likes,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) AS comments,(SELECT COUNT(*) FROM reposts r WHERE r.post_id=p.id) AS shares FROM posts p WHERE p.user_id=? AND p.visibility='public' ORDER BY (likes+comments+shares) DESC,views DESC LIMIT 5").bind(user.id).all();
    const recent=await env.DB.prepare("SELECT COUNT(*) AS views FROM post_views v JOIN posts p ON p.id=v.post_id WHERE p.user_id=? AND p.visibility='public' AND v.created_at>=datetime('now','-7 days')").bind(user.id).first();
    return json({ok:true,daily_views:daily.results||[],formats:formats.results||[],engaging_posts:engagement.results||[],views_last_7_days:recent?.views||0},200,corsHeaders);
   }
   if(path==="/api/uploads/media"&&request.method==="POST"){
    const user=await authenticatedUser(request,env);if(!user)return json({ok:false,error:"Sign in before uploading media"},401,corsHeaders);
    const cloudinary=String(env.CLOUDINARY_URL||"").trim().replace(/^CLOUDINARY_URL=/i,"").match(/^cloudinary:\/\/([^:]+):([^@]+)@([^/]+)\/?$/);
    if(!cloudinary)return json({ok:false,error:"Cloudinary is not configured. Check the CLOUDINARY_URL setting on tikbook-api."},503,corsHeaders);
    const apiKey=decodeURIComponent(cloudinary[1]),apiSecret=decodeURIComponent(cloudinary[2]),cloudName=cloudinary[3];
    let incoming;try{incoming=await request.formData()}catch{return json({ok:false,error:"Upload form was incomplete. Please choose the file again."},400,corsHeaders)}
    const file=incoming.get("file");
    if(!file||typeof file.arrayBuffer!=="function")return json({ok:false,error:"No photo or video was received. Choose a file and try again."},400,corsHeaders);
    if(file.size<=0)return json({ok:false,error:"The selected file is empty. Choose another file."},400,corsHeaders);
    if(file.size>25*1024*1024)return json({ok:false,error:"This file is larger than TIKBOOK's current 25 MB upload limit. Compress the video or choose a smaller file."},413,corsHeaders);
    const originalName=String(file.name||"tikbook-media").split(/[\\/]/).pop().replace(/[^a-zA-Z0-9._-]/g,"_").slice(-100)||"tikbook-media";
    const mime=String(file.type||"").toLowerCase(),isVideo=mime.startsWith("video/")||/\.(mp4|mov|webm|m4v|3gp|mkv)$/i.test(originalName),isImage=mime.startsWith("image/")||/\.(jpg|jpeg|png|gif|webp|heic|heif|avif)$/i.test(originalName);
    if(!isVideo&&!isImage)return json({ok:false,error:"Unsupported media format. Choose a photo or an MP4, MOV, WebM or M4V video."},415,corsHeaders);
    if(isImage&&file.size>10*1024*1024)return json({ok:false,error:"Cloudinary free storage accepts images up to 10 MB. Choose a smaller photo."},413,corsHeaders);
    const requestedFolder=String(incoming.get("folder")||"tikbook").trim();
    const folder=requestedFolder==="tikbook/profiles"?"tikbook/profiles":"tikbook";
    const uploadForm=new FormData();uploadForm.append("file",file,originalName);uploadForm.append("folder",folder);
    const cloudinaryAuth="Basic "+btoa(apiKey+":"+apiSecret);
    let response,textBody,result={};try{
     response=await fetch("https://api.cloudinary.com/v1_1/"+cloudName+"/auto/upload",{method:"POST",headers:{authorization:cloudinaryAuth},body:uploadForm});
     textBody=await response.text();try{result=JSON.parse(textBody)}catch{}
    }catch(error){console.error("CLOUDINARY_UPLOAD_NETWORK_ERROR",error?.message||"unknown");return json({ok:false,error:"TIKBOOK could not reach Cloudinary. Check your connection and retry."},502,corsHeaders)}
    if(!response.ok||!result.secure_url){
     const detail=String(result.error?.message||result.message||textBody||"No details returned").slice(0,300);
     console.error("CLOUDINARY_UPLOAD_FAILED",response.status,detail);
     return json({ok:false,error:"Cloudinary upload failed (HTTP "+response.status+"): "+detail},502,corsHeaders);
    }
    return json({ok:true,mediaUrl:result.secure_url,mediaType:result.resource_type==="video"||isVideo?"video":"image",fileId:result.public_id||null,fileName:result.original_filename||originalName,storage:"cloudinary"},201,corsHeaders);
   }

   if(path==="/api/shops"&&request.method==="GET"){
    const q=String(url.searchParams.get("q")||"").trim().slice(0,80);
    const r=await env.DB.prepare("SELECT s.id,s.shop_name,s.slug,s.description,s.country,s.currency,u.username,(SELECT COUNT(*) FROM products p WHERE p.shop_id=s.id AND p.is_active=1) product_count FROM shops s JOIN users u ON u.id=s.user_id WHERE (?='' OR s.shop_name LIKE '%'||?||'%') ORDER BY s.created_at DESC LIMIT 60").bind(q,q).all();return json({ok:true,shops:r.results||[]},200,corsHeaders);
   }
   if(path==="/api/shops/me"&&request.method==="GET"){
    const u=await authenticatedUser(request,env);if(!u)return json({ok:false,error:"Sign in first"},401,corsHeaders);const shop=await env.DB.prepare("SELECT * FROM shops WHERE user_id=?").bind(u.id).first();const p=shop?await env.DB.prepare("SELECT * FROM products WHERE shop_id=? ORDER BY created_at DESC").bind(shop.id).all():{results:[]};return json({ok:true,shop,products:p.results||[]},200,corsHeaders);
   }
   if(path==="/api/shops"&&request.method==="POST"){
    const u=await authenticatedUser(request,env);if(!u)return json({ok:false,error:"Sign in to open a shop"},401,corsHeaders);let b={};try{b=await request.json()}catch{return json({ok:false,error:"Invalid JSON"},400,corsHeaders)}
    const name=String(b.shopName||"").trim(),country=String(b.country||"").toUpperCase(),currency=country==="NG"?"NGN":country==="US"?"USD":"",slug=name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,48);
    if(name.length<2||name.length>60||!currency)return json({ok:false,error:"Enter a shop name and choose Nigeria or United States"},400,corsHeaders);
    if(await env.DB.prepare("SELECT id FROM shops WHERE user_id=?").bind(u.id).first())return json({ok:false,error:"You already have a shop"},409,corsHeaders);
    const id=crypto.randomUUID();await env.DB.prepare("UPDATE users SET seller_enabled=1 WHERE id=?").bind(u.id).run();try{await env.DB.prepare("INSERT INTO shops(id,user_id,shop_name,slug,description,country,currency,contact_email,contact_phone) VALUES(?,?,?,?,?,?,?,?,?)").bind(id,u.id,name,slug,String(b.description||"").slice(0,1000),country,currency,String(b.contactEmail||"").slice(0,254)||null,String(b.contactPhone||"").slice(0,40)||null).run()}catch(e){if(String(e.message).includes("UNIQUE"))return json({ok:false,error:"Shop URL already exists. Try another name."},409,corsHeaders);throw e}return json({ok:true,shop:await env.DB.prepare("SELECT * FROM shops WHERE id=?").bind(id).first()},201,corsHeaders);
   }
   if(path==="/api/products"&&request.method==="GET"){
    const q=String(url.searchParams.get("q")||"").trim().slice(0,80),country=String(url.searchParams.get("country")||"").toUpperCase();
    const r=await env.DB.prepare("SELECT p.*,s.shop_name,s.slug,s.country,u.username FROM products p JOIN shops s ON s.id=p.shop_id JOIN users u ON u.id=s.user_id WHERE p.is_active=1 AND p.stock>0 AND (?='' OR p.title LIKE '%'||?||'%' OR p.category LIKE '%'||?||'%') AND (?='' OR s.country=?) ORDER BY p.created_at DESC LIMIT 100").bind(q,q,q,country,country).all();return json({ok:true,products:r.results||[]},200,corsHeaders);
   }
   if(path==="/api/products"&&request.method==="POST"){
    const u=await authenticatedUser(request,env);if(!u)return json({ok:false,error:"Sign in to list a product"},401,corsHeaders);let b={};try{b=await request.json()}catch{return json({ok:false,error:"Invalid JSON"},400,corsHeaders)}
    const s=await env.DB.prepare("SELECT * FROM shops WHERE user_id=?").bind(u.id).first();if(!s)return json({ok:false,error:"Open a seller shop first"},403,corsHeaders);
    const title=String(b.title||"").trim(),price=Number(b.price),stock=Number(b.stock),media=String(b.mediaUrl||"").trim(),type=b.mediaType==="video"?"video":b.mediaType==="image"?"image":null;
    if(title.length<2||title.length>100||!Number.isFinite(price)||price<=0||price>100000000||!Number.isInteger(stock)||stock<0||stock>1000000)return json({ok:false,error:"Enter a valid title, price and stock quantity"},400,corsHeaders);
    if(media&&(!media.startsWith("https://")||!type))return json({ok:false,error:"Product media must be an HTTPS image or video URL"},400,corsHeaders);
    const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO products(id,shop_id,title,description,category,price_minor,currency,stock,media_url,media_type) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(id,s.id,title,String(b.description||"").slice(0,2000),String(b.category||"General").slice(0,50),Math.round(price*100),s.currency,stock,media||null,type).run();return json({ok:true,product:await env.DB.prepare("SELECT * FROM products WHERE id=?").bind(id).first()},201,corsHeaders);
   }
   const shopSlug=path.match(/^\/api\/shops\/([a-z0-9-]+)$/i);if(shopSlug&&request.method==="GET"){const s=await env.DB.prepare("SELECT s.*,u.username FROM shops s JOIN users u ON u.id=s.user_id WHERE s.slug=?").bind(shopSlug[1]).first();if(!s)return json({ok:false,error:"Shop not found"},404,corsHeaders);const p=await env.DB.prepare("SELECT * FROM products WHERE shop_id=? AND is_active=1 ORDER BY created_at DESC").bind(s.id).all();return json({ok:true,shop:s,products:p.results||[]},200,corsHeaders)}
   if(path==="/api/orders"&&request.method==="GET"){const u=await authenticatedUser(request,env);if(!u)return json({ok:false,error:"Sign in first"},401,corsHeaders);const seller=url.searchParams.get("role")==="seller",col=seller?"seller_id":"buyer_id";const r=await env.DB.prepare("SELECT o.*,s.shop_name,b.username buyer_username,v.username seller_username FROM orders o JOIN shops s ON s.id=o.shop_id JOIN users b ON b.id=o.buyer_id JOIN users v ON v.id=o.seller_id WHERE o."+col+"=? ORDER BY o.created_at DESC LIMIT 100").bind(u.id).all();return json({ok:true,orders:r.results||[]},200,corsHeaders)}
   if(path==="/api/orders"&&request.method==="POST"){const u=await authenticatedUser(request,env);if(!u)return json({ok:false,error:"Sign in first"},401,corsHeaders);let b={};try{b=await request.json()}catch{return json({ok:false,error:"Invalid JSON"},400,corsHeaders)}const p=await env.DB.prepare("SELECT p.*,s.user_id seller_id,s.id shop_id FROM products p JOIN shops s ON s.id=p.shop_id WHERE p.id=? AND p.is_active=1").bind(String(b.productId||"")).first(),qty=Number(b.quantity),address=String(b.shippingAddress||"").trim().slice(0,800);if(!p||!Number.isInteger(qty)||qty<1||qty>50||qty>p.stock||address.length<8)return json({ok:false,error:"Check item, stock, quantity and delivery address"},400,corsHeaders);if(p.seller_id===u.id)return json({ok:false,error:"You cannot order your own product"},400,corsHeaders);const id=crypto.randomUUID(),total=p.price_minor*qty;await env.DB.prepare("INSERT INTO orders(id,buyer_id,seller_id,shop_id,total_minor,currency,quantity,status,payment_status,shipping_address) VALUES(?,?,?,?,?,?,?,'pending_payment','unpaid',?)").bind(id,u.id,p.seller_id,p.shop_id,total,p.currency,qty,address).run();await env.DB.prepare("INSERT INTO order_items(id,order_id,product_id,product_title,unit_price_minor,quantity) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),id,p.id,p.title,p.price_minor,qty).run();await env.DB.prepare("INSERT INTO notifications(id,recipient_id,actor_id,type,post_id,message) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),p.seller_id,u.id,"order",null,"placed an order in your shop").run();return json({ok:true,order:await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(id).first(),message:"Order created. Secure checkout is not active yet; no payment has been taken."},201,corsHeaders)}
   const statusPath=path.match(/^\/api\/orders\/([a-f0-9-]+)\/status$/i);if(statusPath&&request.method==="PATCH"){const u=await authenticatedUser(request,env);if(!u)return json({ok:false,error:"Sign in first"},401,corsHeaders);let b={};try{b=await request.json()}catch{return json({ok:false,error:"Invalid JSON"},400,corsHeaders)}if(!["processing","shipped","delivered","cancelled"].includes(b.status))return json({ok:false,error:"Invalid order status"},400,corsHeaders);const o=await env.DB.prepare("SELECT * FROM orders WHERE id=? AND seller_id=?").bind(statusPath[1],u.id).first();if(!o)return json({ok:false,error:"Order not found"},404,corsHeaders);if(o.payment_status!=="paid"&&b.status!=="cancelled")return json({ok:false,error:"Only paid orders can be fulfilled"},409,corsHeaders);await env.DB.prepare("UPDATE orders SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(b.status,o.id).run();await env.DB.prepare("INSERT INTO notifications(id,recipient_id,actor_id,type,post_id,message) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(),o.buyer_id,u.id,"order_update",null,"updated your order to "+b.status.replace(/_/g," ")).run();return json({ok:true},200,corsHeaders)}


   const externalDraftMatch=path.match(/^\/api\/ads\/external-drafts\/([a-f0-9-]+)$/i);
   if(externalDraftMatch&&(request.method==="PATCH"||request.method==="DELETE")){
    const u=await authenticatedUser(request,env);if(!u)return json({ok:false,error:"Sign in first"},401,corsHeaders);
    const id=externalDraftMatch[1];
    const existing=await env.DB.prepare("SELECT id FROM external_ad_drafts WHERE id=? AND user_id=? AND status='draft'").bind(id,u.id).first();
    if(!existing)return json({ok:false,error:"Draft not found or no longer editable"},404,corsHeaders);
    if(request.method==="DELETE"){await env.DB.prepare("DELETE FROM external_ad_drafts WHERE id=? AND user_id=? AND status='draft'").bind(id,u.id).run();return json({ok:true,message:"Campaign draft deleted."},200,corsHeaders)}
    let b={};try{b=await request.json()}catch{return json({ok:false,error:"Invalid JSON"},400,corsHeaders)}
    const headline=String(b.headline||"").trim().slice(0,90),description=String(b.description||"").trim().slice(0,500),destination=String(b.destination||"").trim().slice(0,1500),placements=Array.isArray(b.placements)?[...new Set(b.placements.map(String))].filter(x=>["Gmail","YouTube and Shorts","Discover","Google Display Network"].includes(x)):[];
    let valid=false;try{const parsed=new URL(destination);valid=parsed.protocol==="https:"&&!!parsed.hostname}catch{}
    if(headline.length<3||!valid||!placements.length)return json({ok:false,error:"Add an advert headline, a valid HTTPS destination and at least one placement."},400,corsHeaders);
    await env.DB.prepare("UPDATE external_ad_drafts SET headline=?,description=?,destination_url=?,placements_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=? AND status='draft'").bind(headline,description,destination,JSON.stringify(placements),id,u.id).run();
    return json({ok:true,message:"Campaign draft updated."},200,corsHeaders);
   }
   if(path==="/api/ads/external-drafts"&&(request.method==="GET"||request.method==="POST")){
    const u=await authenticatedUser(request,env);if(!u)return json({ok:false,error:"Sign in first"},401,corsHeaders);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS external_ad_drafts (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,headline TEXT NOT NULL,description TEXT NOT NULL,destination_url TEXT NOT NULL,placements_json TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
    if(request.method==="GET"){const r=await env.DB.prepare("SELECT * FROM external_ad_drafts WHERE user_id=? ORDER BY updated_at DESC LIMIT 50").bind(u.id).all();return json({ok:true,drafts:(r.results||[]).map(x=>({...x,placements:JSON.parse(x.placements_json||"[]")}))},200,corsHeaders)}
    let b={};try{b=await request.json()}catch{return json({ok:false,error:"Invalid JSON"},400,corsHeaders)}
    const headline=String(b.headline||"").trim().slice(0,90),description=String(b.description||"").trim().slice(0,500),destination=String(b.destination||"").trim().slice(0,1500),placements=Array.isArray(b.placements)?[...new Set(b.placements.map(String))].filter(x=>["Gmail","YouTube and Shorts","Discover","Google Display Network"].includes(x)):[];
    let valid=false;try{const parsed=new URL(destination);valid=parsed.protocol==="https:"&&!!parsed.hostname}catch{}
    if(headline.length<3||!valid||!placements.length)return json({ok:false,error:"Add an advert headline, a valid HTTPS destination and at least one placement."},400,corsHeaders);
    const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO external_ad_drafts(id,user_id,headline,description,destination_url,placements_json,status) VALUES(?,?,?,?,?,?,'draft')").bind(id,u.id,headline,description,destination,JSON.stringify(placements)).run();
    return json({ok:true,draft:{id,headline,description,destination,placements,status:"draft"},message:"External campaign draft saved to your TIKBOOK account. It has not been sent to Google or published."},201,corsHeaders);
   }
   if(path==="/api/ads/campaigns"&&request.method==="GET"){
    const u=await authenticatedUser(request,env);if(!u)return json({ok:false,error:"Sign in first"},401,corsHeaders);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS ad_campaigns (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,title TEXT NOT NULL,asset_type TEXT NOT NULL,asset_url TEXT NOT NULL,objective TEXT NOT NULL,platforms_json TEXT NOT NULL,budget_minor INTEGER NOT NULL,currency TEXT NOT NULL,country TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
    const r=await env.DB.prepare("SELECT * FROM ad_campaigns WHERE user_id=? ORDER BY created_at DESC LIMIT 50").bind(u.id).all();return json({ok:true,campaigns:(r.results||[]).map(x=>({...x,platforms:JSON.parse(x.platforms_json||"[]")}))},200,corsHeaders);
   }
   if(path==="/api/ads/campaigns"&&request.method==="POST"){
    const u=await authenticatedUser(request,env);if(!u)return json({ok:false,error:"Sign in first"},401,corsHeaders);
    let b={};try{b=await request.json()}catch{return json({ok:false,error:"Invalid JSON"},400,corsHeaders)}
    const title=String(b.title||"").trim().slice(0,100),assetType=String(b.assetType||""),assetUrl=String(b.assetUrl||"").trim().slice(0,1500),objective=String(b.objective||""),country=String(b.country||"NG").toUpperCase(),currency=country==="NG"?"NGN":"USD",budget=Number(b.budget),platforms=Array.isArray(b.platforms)?[...new Set(b.platforms.map(String))].filter(x=>["tiktok","youtube","facebook","tikbook_home","tikbook_reels","tikbook_sidebar","tikbook_discover"].includes(x)):[],validUrl=/^https:\/\//i.test(assetUrl);
    if(title.length<3||!["post","video","product"].includes(assetType)||!validUrl||!["views","visits","sales","messages"].includes(objective)||!["NG","US","GB","CA"].includes(country)||!Number.isFinite(budget)||budget<5||budget>100000||!platforms.length)return json({ok:false,error:"Add a title, valid HTTPS media/product link, goal, supported country, budget (5–100,000) and at least one platform."},400,corsHeaders);
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS ad_campaigns (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,title TEXT NOT NULL,asset_type TEXT NOT NULL,asset_url TEXT NOT NULL,objective TEXT NOT NULL,platforms_json TEXT NOT NULL,budget_minor INTEGER NOT NULL,currency TEXT NOT NULL,country TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
    const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO ad_campaigns(id,user_id,title,asset_type,asset_url,objective,platforms_json,budget_minor,currency,country,status) VALUES(?,?,?,?,?,?,?,?,?,?, 'pending_review')").bind(id,u.id,title,assetType,assetUrl,objective,JSON.stringify(platforms),Math.round(budget*100),currency,country).run();
    return json({ok:true,campaign:{id,title,asset_type:assetType,asset_url:assetUrl,objective,platforms,budget,currency,country,status:"draft"},message:"Advert request submitted for TIKBOOK review. It is not live and no money has been charged."},201,corsHeaders);
   }
   if (path.startsWith("/api/auth/")) return json({ok:false,error:"Method not allowed"},405,corsHeaders);
   return json({ok:false,error:"Not found"},404,corsHeaders);
  } catch (error) { console.error("TIKBOOK_API_ERROR", stage, error?.name || "Error", error?.message || "unknown"); return json({ok:false,error:"Something went wrong. Please try again."},500,corsHeaders); }
 }
};