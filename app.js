const API_BASE="https://tikbook-api.charlesilo995.workers.dev",TOKEN_KEY="tikbook_session_token";
const dialog=document.getElementById("post-dialog"),form=document.getElementById("post-form"),postText=document.getElementById("post-text"),feed=document.getElementById("feed"),authDialog=document.getElementById("auth-dialog"),loginForm=document.getElementById("login-form"),registerForm=document.getElementById("register-form");
let currentUser=null,currentView="home";
function getToken(){try{return localStorage.getItem(TOKEN_KEY)}catch{return null}}function setToken(t){try{localStorage.setItem(TOKEN_KEY,t)}catch{}}function clearToken(){try{localStorage.removeItem(TOKEN_KEY)}catch{}}
async function api(path,options={}){const headers={"content-type":"application/json",...(options.headers||{})},token=getToken();if(token)headers.authorization="Bearer "+token;const r=await fetch(API_BASE+path,{...options,headers}),d=await r.json().catch(()=>({ok:false,error:"Invalid server response"}));if(!r.ok||!d.ok)throw new Error(d.error||"Request failed");return d}
function showAuth(mode="login"){authDialog.showModal();setAuthMode(mode)}function setAuthMode(mode){const reg=mode==="register";loginForm.hidden=reg;registerForm.hidden=!reg;document.querySelectorAll(".auth-tab").forEach(x=>x.classList.toggle("active",x.dataset.authMode===mode));document.getElementById("auth-title").textContent=reg?"Create your TIKBOOK account":"Welcome back";document.getElementById("login-message").textContent="";document.getElementById("register-message").textContent=""}
function setAvatar(el,user){if(!el)return;el.textContent=(user?.displayName||"?").trim().charAt(0).toUpperCase();if(user?.avatarKey){el.style.backgroundImage="url('"+user.avatarKey.replace(/'/g,"%27")+"')";el.style.backgroundSize="cover";el.style.backgroundPosition="center";el.style.color="transparent"}}
function updateUserUI(){const name=currentUser?.displayName||"Guest creator";document.getElementById("side-name").textContent=name;document.getElementById("side-handle").textContent=currentUser?"@"+currentUser.username:"@guest";setAvatar(document.getElementById("side-avatar"),currentUser);setAvatar(document.getElementById("top-avatar"),currentUser);setAvatar(document.querySelector(".composer .avatar"),currentUser);document.querySelector(".composer-prompt").textContent=currentUser?"What would you like to share, "+name.split(" ")[0]+"?":"Sign in to share with the community.";document.getElementById("top-auth").textContent=currentUser?"Log out":"Sign in";document.getElementById("side-auth").textContent=currentUser?"Log out":"Sign in"}
function setSubmitting(el,on,label){const b=el.querySelector('button[type="submit"]');b.disabled=on;b.textContent=on?"Please wait…":label}
async function refresh(){if(getToken()){try{currentUser=(await api("/api/auth/me")).user}catch{clearToken();currentUser=null}}updateUserUI();await renderView(currentView)}
loginForm.addEventListener("submit",async e=>{e.preventDefault();const vals=Object.fromEntries(new FormData(loginForm));document.getElementById("login-message").textContent="";setSubmitting(loginForm,true,"Sign in");try{const d=await api("/api/auth/login",{method:"POST",body:JSON.stringify(vals)});setToken(d.token);currentUser=d.user;updateUserUI();authDialog.close();loginForm.reset();await renderView(currentView)}catch(x){document.getElementById("login-message").textContent=x.message}finally{setSubmitting(loginForm,false,"Sign in")}});
registerForm.addEventListener("submit",async e=>{e.preventDefault();const vals=Object.fromEntries(new FormData(registerForm));document.getElementById("register-message").textContent="";setSubmitting(registerForm,true,"Create my account");try{const d=await api("/api/auth/register",{method:"POST",body:JSON.stringify(vals)});setToken(d.token);currentUser=d.user;updateUserUI();authDialog.close();registerForm.reset();await renderView(currentView)}catch(x){document.getElementById("register-message").textContent=x.message}finally{setSubmitting(registerForm,false,"Create my account")}});
document.querySelectorAll("[data-auth-mode]").forEach(b=>b.addEventListener("click",()=>setAuthMode(b.dataset.authMode)));document.getElementById("auth-close").addEventListener("click",()=>authDialog.close());
async function authButton(){if(!currentUser){showAuth();return}try{await api("/api/auth/logout",{method:"POST",body:"{}"})}catch{}clearToken();currentUser=null;updateUserUI();await renderView(currentView)}document.getElementById("top-auth").addEventListener("click",authButton);document.getElementById("side-auth").addEventListener("click",authButton);
function openComposer(){if(!currentUser){showAuth();return}dialog.showModal();postText.focus()}["hero-create","side-create","main-create-nav","composer-open","composer-send","mobile-create"].forEach(id=>document.getElementById(id)?.addEventListener("click",openComposer));
form.addEventListener("submit",async e=>{e.preventDefault();if(!currentUser){dialog.close();showAuth();return}const body=postText.value.trim(),mediaUrl=document.getElementById("post-media-url")?.value.trim()||"",mediaType=document.getElementById("post-media-type")?.value||"";if(!body&&!mediaUrl)return;const b=form.querySelector('button[type="submit"]');b.disabled=true;b.textContent="Publishing…";try{await api("/api/posts",{method:"POST",body:JSON.stringify({body,mediaUrl,mediaType})});postText.value="";document.getElementById("post-media-url").value="";dialog.close();await renderView(currentView)}catch(x){alert(x.message)}finally{b.disabled=false;b.textContent="Publish post"}});
function el(tag,cls,txt){const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=txt;return x}
function setPage(title,subtitle){document.getElementById("page-title").textContent=title;document.getElementById("page-subtitle").textContent=subtitle}
function postCopy(value){const p=el("p","post-copy");const bits=String(value||"").split(/(#[a-z0-9_]{2,40})/gi);bits.forEach(bit=>{if(/^#[a-z0-9_]{2,40}$/i.test(bit)){const b=el("button","hashtag-link",bit);b.addEventListener("click",()=>renderHashtag(bit.slice(1)));p.append(b)}else p.append(document.createTextNode(bit))});return p}
async function renderHashtag(tag){currentView="hashtag";setNavActive(null);setPage("#"+tag,"Posts using this hashtag.");feed.replaceChildren(el("p","muted","Loading hashtag…"));try{const d=await api("/api/hashtags/"+encodeURIComponent(tag));feed.replaceChildren();if(!d.posts.length)feed.append(el("div","card empty-feed","No public posts use this hashtag yet."));d.posts.forEach(p=>feed.append(postCard(p)))}catch(x){feed.replaceChildren(el("p","muted",x.message))}}
async function renderStories(){const box=document.getElementById("stories");if(!box)return;try{const d=await api("/api/stories");box.replaceChildren();const add=el("button","story add-story");add.innerHTML='<span class="story-ring"><b>＋</b></span><small>Your story</small>';add.addEventListener("click",addStory);box.append(add);(d.stories||[]).forEach(s=>{const b=el("button","story");const ring=el("span","story-ring ring-pink",s.display_name.trim().slice(0,2).toUpperCase());const label=el("small","",s.display_name);b.append(ring,label);b.addEventListener("click",()=>openStory(s));box.append(b)})}catch{}}
async function addStory(){if(!currentUser){showAuth();return}const body=prompt("Story text (optional):","");if(body===null)return;const mediaUrl=prompt("Optional public HTTPS image/video URL (leave blank for text story):","");if(mediaUrl===null)return;let mediaType="";if(mediaUrl){mediaType=/\.(mp4|webm|mov)(\?|$)/i.test(mediaUrl)?"video":"image"}if(!body.trim()&&!mediaUrl){alert("Add story text or media.");return}try{await api("/api/stories",{method:"POST",body:JSON.stringify({body,mediaUrl,mediaType})});await renderStories();alert("Your story is live for 24 hours.")}catch(x){alert(x.message)}}
function openStory(s){const box=document.getElementById("story-viewer-content");box.replaceChildren();box.append(el("strong","",s.display_name+" · @"+s.username));if(s.media_key){const media=el(s.media_type==="video"?"video":"img","story-media");media.src=s.media_key;if(s.media_type==="video"){media.controls=true;media.autoplay=true;media.playsInline=true}else media.alt="Story";box.append(media)}if(s.body)box.append(el("p","",s.body));document.getElementById("story-viewer").showModal()}
async function renderBookmarks(){setPage("Saved posts","Posts you've bookmarked.");feed.replaceChildren(el("p","muted","Loading saved posts…"));try{const d=await api("/api/bookmarks");feed.replaceChildren();if(!d.posts.length)feed.append(el("div","card empty-feed","You haven't saved any posts yet. Use Save on a post to keep it here."));d.posts.forEach(p=>feed.append(postCard(p)))}catch(x){feed.replaceChildren(el("div","card empty-feed",x.message))}}
async function renderSounds(){setPage("Sound library","Discover and share audio links you have permission to use.");feed.replaceChildren();const wrap=el("div","sound-library"),add=el("button","primary-button","＋ Add a sound");add.addEventListener("click",async()=>{if(!currentUser){showAuth();return}const title=prompt("Sound title:");if(!title?.trim())return;const artist=prompt("Artist / creator name:",currentUser.displayName)||currentUser.displayName;const audioUrl=prompt("Direct HTTPS audio URL (use audio you own or have permission to share):");if(!audioUrl)return;try{await api("/api/sounds",{method:"POST",body:JSON.stringify({title,artist,audioUrl})});await renderSounds()}catch(x){alert(x.message)}});wrap.append(add);const list=el("div","sound-list");wrap.append(list);feed.append(wrap);try{const d=await api("/api/sounds");if(!d.sounds.length)list.append(el("div","card empty-feed","No sounds yet. Add an original sound or audio you have permission to share."));d.sounds.forEach(s=>{const card=el("div","card sound-card"),meta=el("div","sound-meta");meta.append(el("strong","",s.title),el("small","",s.artist+" · @"+s.username));const audio=el("audio","sound-player");audio.controls=true;audio.preload="none";audio.src=s.audio_url;card.append(meta,audio);list.append(card)})}catch(x){list.append(el("div","card empty-feed",x.message))}}
function postCard(p){
 const a=el("article","post card post-card-modern");a.dataset.postId=p.id;
 const h=el("div","post-head"),av=el("div","avatar avatar-me");setAvatar(av,{displayName:p.display_name,avatarKey:p.avatar_key});
 const author=el("div","post-author"),who=el("button","creator-link",p.display_name+(p.is_verified?" ✓":""));who.addEventListener("click",()=>openCreator(p.username));
 author.append(who,el("small","","@"+p.username+" · "+new Date((p.created_at||"").replace(" ","T")+"Z").toLocaleString()));h.append(av,author);a.append(h);
 if(p.body)a.append(postCopy(p.body));
 if(p.media_key){const m=el(p.media_type==="video"?"video":"img","post-media");m.src=p.media_key;if(p.media_type==="video"){m.controls=true;m.playsInline=true;m.preload="metadata"}else m.alt="Post media";a.append(m)}
 const stats=el("div","post-stats post-stats-modern"),count=el("strong","like-total",String(p.like_count||0)+" likes"),commentCount=el("button","comment-count",String(p.comment_count||0)+" comments");commentCount.addEventListener("click",()=>openComments());
 stats.append(count,commentCount);a.append(stats);
 const actions=el("div","post-actions post-actions-modern"),like=el("button","like-button big-like",p.liked?"♥":"♡"),likeLabel=el("span","action-label",p.liked?"Liked":"Like"),comment=el("button","comment-button big-action","▢"),share=el("button","share-button big-action","↗"),bookmark=el("button","bookmark-button big-action",p.bookmarked?"▣":"▢"),repost=el("button","repost-button big-action","↻");
 like.append(likeLabel);const commentLabel=el("span","action-label","Comment"),shareLabel=el("span","action-label","Share"),saveLabel=el("span","action-label",p.bookmarked?"Saved":"Save"),repostLabel=el("span","action-label","Repost");comment.append(commentLabel);share.append(shareLabel);bookmark.append(saveLabel);repost.append(repostLabel);
 if(p.liked)like.classList.add("liked");actions.append(like,comment,share,bookmark,repost);a.append(actions);
 const panel=el("section","comments-panel");panel.hidden=true;const panelHead=el("div","comments-panel-head");panelHead.append(el("strong","","Comments"),el("button","comments-close","×"));const commentList=el("div","comments-list"),commentForm=el("form","comment-compose"),commentInput=el("input","", ""),send=el("button","primary-button","Send");commentInput.placeholder="Add a comment…";commentInput.maxLength=1000;commentForm.append(commentInput,send);panel.append(panelHead,commentList,commentForm);a.append(panel);
 panel.querySelector(".comments-close").addEventListener("click",()=>panel.hidden=true);
 async function openComments(){panel.hidden=false;commentList.replaceChildren(el("small","muted","Loading comments…"));try{const d=await api("/api/posts/"+p.id+"/comments");commentList.replaceChildren();if(!d.comments.length)commentList.append(el("p","muted","Be the first to comment."));d.comments.forEach(c=>{const row=el("div","comment-row"),meta=el("div","comment-meta");meta.append(el("strong","",c.display_name||c.username),el("small","","@"+c.username));row.append(meta,el("p","",c.body));commentList.append(row)})}catch(x){commentList.replaceChildren(el("small","muted",x.message))}}
 comment.addEventListener("click",()=>{if(!currentUser){showAuth();return}openComments();commentInput.focus()});commentCount.addEventListener("click",openComments);
 commentForm.addEventListener("submit",async e=>{e.preventDefault();if(!currentUser){showAuth();return}const value=commentInput.value.trim();if(!value)return;send.disabled=true;try{await api("/api/posts/"+p.id+"/comments",{method:"POST",body:JSON.stringify({body:value})});commentInput.value="";p.comment_count=(p.comment_count||0)+1;commentCount.textContent=p.comment_count+" comments";await openComments()}catch(x){alert(x.message)}finally{send.disabled=false}});
 like.addEventListener("click",async()=>{if(!currentUser){showAuth();return}like.disabled=true;try{const d=await api("/api/posts/"+p.id+"/like",{method:"POST",body:"{}"});p.liked=d.liked;p.like_count=d.likeCount;likeLabel.textContent=p.liked?"Liked":"Like";like.firstChild.textContent=p.liked?"♥":"♡";like.classList.toggle("liked",p.liked);count.textContent=p.like_count+" likes"}catch(x){alert(x.message)}finally{like.disabled=false}});
 share.addEventListener("click",async()=>{const url=location.origin+"/?post="+encodeURIComponent(p.id);try{if(navigator.share){await navigator.share({title:"Post by "+p.display_name,text:p.body||"See this post",url})}else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);shareLabel.textContent="Copied";setTimeout(()=>shareLabel.textContent="Share",1800)}else{prompt("Copy this post link:",url)}}catch(x){if(x.name!=="AbortError")alert("Unable to share this post right now.")}});
 bookmark.addEventListener("click",async()=>{if(!currentUser){showAuth();return}bookmark.disabled=true;try{const d=await api("/api/posts/"+p.id+"/bookmark",{method:"POST",body:"{}"});p.bookmarked=d.bookmarked;bookmark.firstChild.textContent=p.bookmarked?"▣":"▢";saveLabel.textContent=p.bookmarked?"Saved":"Save"}catch(x){alert(x.message)}finally{bookmark.disabled=false}});
 repost.addEventListener("click",async()=>{if(!currentUser){showAuth();return}repost.disabled=true;try{const d=await api("/api/posts/"+p.id+"/repost",{method:"POST",body:"{}"});p.reposted=d.reposted;repost.firstChild.textContent=p.reposted?"✓":"↻";repostLabel.textContent=p.reposted?"Reposted":"Repost"}catch(x){alert(x.message)}finally{repost.disabled=false}});
 return a
}
async function renderPosts(endpoint){feed.replaceChildren(el("p","muted","Loading posts…"));try{const d=await api(endpoint);feed.replaceChildren();const items=d.posts||[];if(!items.length){feed.append(el("div","card empty-feed","No posts here yet. Be the first to share something."));return}items.forEach(p=>feed.append(postCard(p)))}catch(x){feed.replaceChildren(el("div","card empty-feed",x.message))}}
async function openCreator(username){currentView="creator";setNavActive(null);setPage("Creator profile","Discover and follow creators on TIKBOOK.");feed.replaceChildren(el("p","muted","Loading profile…"));try{const d=await api("/api/users/"+encodeURIComponent(username));feed.replaceChildren();const p=d.profile,card=el("section","card creator-profile"),av=el("div","avatar avatar-me creator-large");setAvatar(av,{displayName:p.display_name,avatarKey:p.avatar_key});card.append(av,el("h2","",p.display_name+(p.is_verified?" ✓":"")),el("p","muted","@"+p.username),el("p","",p.bio||"This creator hasn't added a bio yet."),el("div","profile-counts",p.post_count+" posts · "+p.followers+" followers · "+p.following+" following"));const follow=el("button","primary-button",p.followed?"Following":"Follow");follow.addEventListener("click",async()=>{if(!currentUser){showAuth();return}follow.disabled=true;try{const x=await api("/api/users/"+p.id+"/follow",{method:"POST",body:"{}"});follow.textContent=x.following?"Following":"Follow";card.querySelector(".profile-counts").textContent=p.post_count+" posts · "+x.followerCount+" followers · "+p.following+" following"}catch(x){alert(x.message)}finally{follow.disabled=false}});card.append(follow);if(currentUser&&currentUser.username!==p.username){const message=el("button","profile-message-button","✉  Message");message.addEventListener("click",()=>renderConversation(p.username));card.append(message)}feed.append(card,el("h2","profile-post-heading","Posts"));(d.posts||[]).forEach(x=>feed.append(postCard({...x,display_name:p.display_name,username:p.username,avatar_key:p.avatar_key,is_verified:p.is_verified})));}catch(x){feed.replaceChildren(el("p","muted",x.message))}}
async function renderDiscover(){
 setPage("Discover","Explore creators, trending topics and popular posts.");
 feed.replaceChildren();const wrap=el("div","discover-wrap"),hero=el("section","discover-hero"),eyebrow=el("p","discover-eyebrow","EXPLORE WHAT'S HAPPENING"),title=el("h2","","Find something worth watching."),sub=el("p","","Discover creators, videos and conversations from across the community.");hero.append(eyebrow,title,sub);
 const search=el("input","discover-input");search.type="search";search.placeholder="Search people, captions or hashtags…";search.value=document.getElementById("search").value;
 const tags=el("div","discover-tags");const results=el("div","discover-results");wrap.append(hero,search,tags,results);feed.append(wrap);
 try{const t=await api("/api/hashtags/trending");(t.hashtags||[]).forEach(x=>{const b=el("button","discover-tag","#"+x.tag+" · "+x.post_count);b.addEventListener("click",()=>renderHashtag(x.tag));tags.append(b)})}catch{}
 async function run(){results.replaceChildren(el("p","muted","Loading discovery…"));try{const d=await api("/api/discover?q="+encodeURIComponent(search.value.trim()));results.replaceChildren();const heading=el("div","discover-section-heading");heading.append(el("h2","","Creators to explore"),el("span","",String(d.creators.length)+" found"));results.append(heading);
 const grid=el("div","discover-creator-grid");d.creators.forEach(p=>{const card=el("article","discover-creator-card"),avatar=el("div","avatar avatar-me discover-avatar");setAvatar(avatar,{displayName:p.display_name,avatarKey:p.avatar_key});const meta=el("div","discover-creator-meta");meta.append(el("strong","",p.display_name+(p.is_verified?" ✓":"")),el("small","","@"+p.username),el("small","",p.follower_count+" followers"));const open=el("button","discover-open","View profile");open.addEventListener("click",()=>openCreator(p.username));card.append(avatar,meta,open);grid.append(card)});if(d.creators.length)results.append(grid);else if(search.value.trim())results.append(el("div","card discover-empty","No creators found. Try another search."));
 const ph=el("div","discover-section-heading");ph.append(el("h2","",search.value.trim()?"Posts matching your search":"Popular posts"),el("span","","Explore the community"));results.append(ph);const posts=el("div","discover-post-grid");(d.posts||[]).forEach(p=>{const tile=el("button","discover-post-tile");if(p.media_key){const m=el(p.media_type==="video"?"video":"img","discover-tile-media");m.src=p.media_key;if(p.media_type==="video"){m.muted=true;m.playsInline=true}else m.alt="";tile.append(m)}else tile.append(el("span","discover-tile-copy",(p.body||"").slice(0,110)));tile.append(el("span","discover-tile-count","♥ "+(p.like_count||0)));tile.addEventListener("click",()=>{const card=postCard(p);const dlg=document.getElementById("story-viewer"),box=document.getElementById("story-viewer-content");box.replaceChildren(card);dlg.querySelector("h2").textContent="Post";dlg.showModal()});posts.append(tile)});if((d.posts||[]).length)results.append(posts);else results.append(el("div","card discover-empty","No matching posts yet. Try a hashtag or another search."))}catch(x){results.replaceChildren(el("p","muted",x.message))}}
 let timer;search.addEventListener("input",()=>{clearTimeout(timer);timer=setTimeout(run,250)});run();
}
async function renderReels(){setPage("TIKBOOK Reels","Watch short videos from creators. Scroll to explore.");feed.replaceChildren(el("p","muted","Loading reels…"));try{const d=await api("/api/reels");feed.replaceChildren();if(!d.reels.length){feed.append(el("div","card empty-feed","No reels yet. Creators can publish a video using an HTTPS video link in Create post."));return}const list=el("div","reels-list");d.reels.forEach(p=>{const card=el("article","reel-card"),video=el("video","reel-video");video.src=p.media_key;video.controls=true;video.playsInline=true;video.loop=true;video.preload="metadata";video.muted=true;const caption=el("div","reel-caption");caption.append(el("strong","",p.display_name+" · @"+p.username),el("p","",p.body||""));card.append(video,caption);list.append(card)});feed.append(list)}catch(x){feed.replaceChildren(el("p","muted",x.message))}}
async function renderProfile(){
 if(!currentUser){setPage("Your profile","Sign in to build your creator identity.");feed.replaceChildren();const box=el("section","profile-guest card");box.append(el("div","profile-guest-icon","◎"),el("h2","","Your creator space"),el("p","muted","Create an account to share videos, follow creators and build your audience."));const b=el("button","primary-button","Sign in or join");b.addEventListener("click",()=>showAuth());box.append(b);feed.append(box);return}
 setPage("Profile","Your creator page and community activity.");
 feed.replaceChildren(el("p","muted","Loading your profile…"));
 try{
  const d=await api("/api/users/"+encodeURIComponent(currentUser.username));feed.replaceChildren();
  const p=d.profile,wrap=el("section","tiktok-profile");
  const avatar=el("div","avatar avatar-me tiktok-profile-avatar");setAvatar(avatar,{displayName:p.display_name,avatarKey:p.avatar_key});
  const name=el("h2","tiktok-profile-name",p.display_name+(p.is_verified?" ✓":""));
  const handle=el("p","tiktok-profile-handle","@"+p.username);
  const stats=el("div","tiktok-profile-stats");
  [[p.following,"Following"],[p.followers,"Followers"],[p.total_likes||0,"Likes"]].forEach(([n,label])=>{const item=el("div","tiktok-profile-stat");item.append(el("strong","",String(n)),el("small","",label));stats.append(item)});
  const actions=el("div","tiktok-profile-actions");
  const edit=el("button","tiktok-profile-edit","Edit profile");edit.addEventListener("click",editProfile);actions.append(edit);
  const bio=el("p","tiktok-profile-bio",p.bio||"Add a bio to tell people what you create.");
  const link=el("p","tiktok-profile-link","✦  Creator on this platform");
  const top=el("div","tiktok-profile-top");top.append(avatar,name,handle,stats,actions,bio,link);wrap.append(top);
  const tabs=el("div","tiktok-profile-tabs");
  const grid=el("div","tiktok-profile-grid");
  const tabData=[["posts","▦","Posts",d.posts||[]],["reposts","↻","Reposts",d.repostedPosts||[]],["liked","♡","Liked",d.likedPosts||[]],["favorites","▣","Favorites",d.savedPosts||[]]];
  let active="posts";
  const showTab=key=>{
   active=key;tabs.querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.profileTab===key));
   grid.replaceChildren();
   const selected=tabData.find(x=>x[0]===key)?.[3]||[];
   if(!selected.length){const empty=el("div","tiktok-profile-empty");empty.append(el("div","tiktok-empty-icon",key==="liked"?"♡":key==="favorites"?"▣":"▦"),el("strong","",key==="posts"?"No posts yet":key==="reposts"?"No reposts yet":key==="liked"?"No liked posts yet":"No favorites yet"),el("small","",key==="posts"?"Share your first photo or video to fill your profile.":"Your "+(key==="liked"?"liked":key==="favorites"?"saved":"reposted")+" posts will appear here."));grid.append(empty);return}
   selected.forEach(post=>{
    const tile=el("button","tiktok-post-tile");tile.type="button";
    if(post.media_key&&post.media_type==="image"){const img=el("img","tiktok-tile-media");img.src=post.media_key;img.alt="Post media";tile.append(img)}
    else if(post.media_key&&post.media_type==="video"){const video=el("video","tiktok-tile-media");video.src=post.media_key;video.muted=true;video.playsInline=true;video.preload="metadata";tile.append(video)}
    else{const text=el("span","tiktok-tile-text",post.body||"A creator post");tile.append(text)}
    const overlay=el("span","tiktok-tile-overlay");overlay.append(el("span","","▶ "+(post.media_type==="video"?"Video":"Post")),el("strong","","♥ "+String(post.like_count||0)));tile.append(overlay);
    tile.addEventListener("click",()=>{const dlg=el("dialog","post-dialog tiktok-post-dialog");const close=el("button","close-dialog","×");close.addEventListener("click",()=>dlg.close());dlg.append(close,postCard({...post,display_name:p.display_name,username:p.username,avatar_key:p.avatar_key,is_verified:p.is_verified}));document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});dlg.showModal()});
    grid.append(tile)
   })
  };
  tabData.forEach(([key,icon,label])=>{const b=el("button","tiktok-profile-tab");b.dataset.profileTab=key;b.append(el("span","",icon),el("small","",label));b.addEventListener("click",()=>showTab(key));tabs.append(b)});
  wrap.append(tabs,grid);
  const menu=el("section","profile-menu card");menu.append(el("h2","profile-menu-title","CREATOR TOOLS & ACCOUNT"));
  const items=[["Saved posts","Manage your favorite posts","bookmarks"],["Sound library","Your available creator audio","sounds"],["Following","Creators you follow","following"],["Notifications","Your account activity","notifications"],["Settings & privacy","Manage your platform experience","settings"]];
  items.forEach(([label,desc,target])=>{const b=el("button","profile-menu-item"),info=el("span","profile-menu-info");info.append(el("strong","",label),el("small","",desc));b.append(info,el("span","profile-menu-arrow","›"));b.addEventListener("click",()=>renderView(target));menu.append(b)});
  const logout=el("button","profile-menu-item profile-logout");logout.append(el("strong","","Log out"),el("span","profile-menu-arrow","›"));logout.addEventListener("click",authButton);menu.append(logout);
  feed.append(wrap,menu);showTab("posts");
 }catch(x){feed.replaceChildren(el("p","muted",x.message))}
}
async function renderInbox(){
 if(!currentUser){setPage("Inbox","Sign in to start conversations.");const b=el("button","primary-button","Sign in");b.addEventListener("click",()=>showAuth());feed.replaceChildren(b);return}
 setPage("Inbox","Private conversations with your creator community.");
 const shell=el("section","inbox-shell card"),head=el("div","inbox-heading"),title=el("div","","Messages"),refresh=el("button","inbox-refresh","↻ Refresh");
 refresh.addEventListener("click",renderInbox);head.append(title,refresh);
 const search=el("input","inbox-search");search.placeholder="Find a creator to message…";search.type="search";
 const results=el("div","inbox-search-results"),list=el("div","conversation-list");
 shell.append(head,search,results,el("div","inbox-list-label","RECENT CONVERSATIONS"),list);feed.replaceChildren(shell);
 async function load(){list.replaceChildren(el("p","muted","Loading conversations…"));try{const d=await api("/api/conversations");list.replaceChildren();if(!d.conversations.length){list.append(el("div","inbox-empty","No conversations yet. Search for a creator above to send your first message."));return}d.conversations.forEach(c=>{const row=el("button","conversation-row"),av=el("div","avatar avatar-me conversation-avatar");setAvatar(av,{displayName:c.display_name,avatarKey:c.avatar_key});const info=el("span","conversation-info");info.append(el("strong","",c.display_name),el("small","","@"+c.username),el("span","conversation-last",c.last_message||"Start chatting"));row.append(av,info);if(c.unread_count)row.append(el("span","conversation-unread",String(c.unread_count)));row.addEventListener("click",()=>renderConversation(c.username));list.append(row)})}catch(x){list.replaceChildren(el("p","muted",x.message))}}
 let timer;search.addEventListener("input",()=>{clearTimeout(timer);timer=setTimeout(async()=>{if(!search.value.trim()){results.replaceChildren();return}try{const d=await api("/api/discover?q="+encodeURIComponent(search.value.trim()));results.replaceChildren();(d.creators||[]).filter(x=>x.username!==currentUser.username).slice(0,6).forEach(p=>{const b=el("button","inbox-search-result"),av=el("div","avatar avatar-me");setAvatar(av,{displayName:p.display_name,avatarKey:p.avatar_key});b.append(av,el("span","",p.display_name+" · @"+p.username));b.addEventListener("click",()=>renderConversation(p.username));results.append(b)});if(!results.children.length)results.append(el("small","muted","No creators found."))}catch(x){results.replaceChildren(el("small","muted",x.message))}},250)});
 await load();
}
async function renderConversation(username){
 if(!currentUser){showAuth();return}
 currentView="inbox";setNavActive("inbox");setPage("Messages","Private conversation on TIKBOOK.");feed.replaceChildren(el("p","muted","Opening conversation…"));
 try{
  const d=await api("/api/messages/"+encodeURIComponent(username));
  const shell=el("section","chat-shell card"),head=el("div","chat-head"),back=el("button","chat-back","‹ Inbox");back.addEventListener("click",renderInbox);
  const av=el("div","avatar avatar-me chat-avatar");setAvatar(av,{displayName:d.creator.display_name,avatarKey:d.creator.avatar_key});
  const name=el("div","chat-person");name.append(el("strong","",d.creator.display_name),el("small","","@"+d.creator.username));head.append(back,av,name);
  const messages=el("div","chat-messages");
  (d.messages||[]).forEach(m=>{const mine=m.sender_id===currentUser.id,bubble=el("div",mine?"chat-bubble mine":"chat-bubble");bubble.append(el("p","",m.body),el("small","",new Date((m.created_at||"").replace(" ","T")+"Z").toLocaleString()));messages.append(bubble)});
  if(!d.messages.length)messages.append(el("div","chat-first-note","Say hello and start the conversation."));
  const form=el("form","chat-compose"),input=el("input","chat-input");input.placeholder="Write a message…";input.maxLength=2000;const send=el("button","chat-send","➤");send.type="submit";form.append(input,send);
  form.addEventListener("submit",async e=>{e.preventDefault();const body=input.value.trim();if(!body)return;send.disabled=true;try{await api("/api/messages/"+encodeURIComponent(username),{method:"POST",body:JSON.stringify({body})});input.value="";await renderConversation(username)}catch(x){alert(x.message)}finally{send.disabled=false}});
  shell.append(head,messages,form);feed.replaceChildren(shell);messages.scrollTop=messages.scrollHeight;input.focus();
 }catch(x){feed.replaceChildren(el("div","card empty-feed",x.message));const b=el("button","primary-button","Back to inbox");b.addEventListener("click",renderInbox);feed.append(b)}
}
function renderSettings(){
 if(!currentUser){showAuth();return}
 setPage("Settings and privacy","Manage your TIKBOOK account and app preferences.");
 const wrap=el("div","settings-wrap"),back=el("button","settings-back","‹ Back to profile");
 back.addEventListener("click",()=>renderView("profile"));wrap.append(back);
 const section=(title,description,action,label="Open")=>{const row=el("div","card settings-row"),info=el("div","settings-info");info.append(el("strong","",title),el("small","",description));const b=el("button","settings-action",label);b.addEventListener("click",action);row.append(info,b);wrap.append(row)};
 section("Edit profile","Change your display name, bio and profile photo",editProfile,"Edit");
 section("Saved posts","View posts you bookmarked",()=>renderView("bookmarks"));
 section("Sound library","Browse audio shared by creators",()=>renderView("sounds"));
 section("Following","View posts from accounts you follow",()=>renderView("following"));
 section("Notifications","View your current activity updates",()=>renderView("notifications"));
 section("Privacy","Your posts are currently public; private-account controls are not active yet",()=>showSettingsInfo("Privacy","Your posts are currently public. Private-account controls are not yet active. Do not post information you want to keep private."),"Review");
 section("Security","Password and sign-in safety guidance",()=>showSettingsInfo("Security","Use a unique password of at least 10 characters. Never share your password. Password reset and device-session management are still being developed."),"Review");
 section("About TIKBOOK","Community and media-sharing guidance",()=>showSettingsInfo("About TIKBOOK","TIKBOOK is a creator community. Be respectful and only upload media you own or have permission to share."),"View");
 const logout=el("button","settings-logout","Log out");logout.addEventListener("click",authButton);wrap.append(logout);feed.replaceChildren(wrap);
}
function showSettingsInfo(title,message){
 const d=el("dialog","post-dialog"),head=el("div","dialog-head");head.append(el("h2","",title));
 const close=el("button","close-dialog","×");close.addEventListener("click",()=>d.close());head.append(close);
 d.append(head,el("p","settings-dialog-copy",message));document.body.append(d);
 d.addEventListener("close",()=>d.remove(),{once:true});d.showModal();
}
async function editProfile(){
 if(!currentUser){showAuth();return}
 const old=document.getElementById("profile-edit-dialog");if(old)old.remove();
 const d=el("dialog","profile-edit-dialog");d.id="profile-edit-dialog";
 const head=el("div","profile-edit-head");head.append(el("div","profile-edit-logo","t"),el("div","", "EDIT YOUR PROFILE"));
 const close=el("button","profile-edit-close","×");close.type="button";close.addEventListener("click",()=>d.close());head.append(close);
 const form=el("form","profile-edit-form");form.method="dialog";
 const preview=el("div","profile-edit-preview"),av=el("div","avatar avatar-me profile-edit-avatar");setAvatar(av,currentUser);preview.append(av,el("div","profile-edit-preview-copy",currentUser.displayName||currentUser.username));form.append(preview);
 const field=(label,id,value,placeholder,multiline=false)=>{const wrap=el("label","profile-field"),cap=el("span","",label),input=el(multiline?"textarea":"input","profile-edit-input");input.id=id;input.value=value||"";input.placeholder=placeholder;if(multiline){input.maxLength=160;input.rows=3}else input.type="text";wrap.append(cap,input);form.append(wrap);return input};
 const name=field("DISPLAY NAME","edit-display-name",currentUser.displayName,"Your creator name"),bio=field("BIO","edit-bio",currentUser.bio,"What do you create?",true),avatarUrl=field("PROFILE PHOTO URL","edit-avatar-url",currentUser.avatarKey,"Paste an HTTPS image link");
 const hint=el("p","profile-edit-hint","Use a clear photo and a short bio so people can recognise your creator profile.");form.append(hint);
 const error=el("p","profile-edit-error","");form.append(error);
 const actions=el("div","profile-edit-actions"),cancel=el("button","profile-edit-cancel","Cancel");cancel.type="button";cancel.addEventListener("click",()=>d.close());const save=el("button","profile-edit-save","Save changes");save.type="submit";actions.append(cancel,save);form.append(actions);
 form.addEventListener("submit",async e=>{e.preventDefault();if(!name.value.trim()){error.textContent="Please enter a display name.";return}save.disabled=true;save.textContent="Saving…";error.textContent="";try{const x=await api("/api/profile",{method:"PATCH",body:JSON.stringify({displayName:name.value.trim(),bio:bio.value.trim(),avatarUrl:avatarUrl.value.trim()||currentUser.avatarKey||""})});currentUser=x.user;updateUserUI();d.close();await renderProfile()}catch(x){error.textContent=x.message;save.disabled=false;save.textContent="Save changes"}});
 d.append(head,form);document.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal();
}
function setNavActive(view){document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===view))}
async function renderView(view){currentView=view;setNavActive(view);document.querySelector(".stories-section").style.display=["home","following"].includes(view)?"":"none";document.querySelector(".composer").style.display=["home","following"].includes(view)?"":"none";document.querySelector(".feed-heading").style.display=["home","following"].includes(view)?"":"none";if(view==="home"){setPage("Your TIKBOOK feed","Posts shared by the community.");await renderPosts("/api/feed?mode=for-you")}else if(view==="following"){setPage("Following","The latest posts from creators you follow.");await renderPosts("/api/feed?mode=following")}else if(view==="discover")await renderDiscover();else if(view==="reels")await renderReels();else if(view==="profile")await renderProfile();else if(view==="bookmarks")await renderBookmarks();else if(view==="sounds")await renderSounds();else if(view==="notifications"){setPage("Notifications","Your activity updates will appear here.");feed.replaceChildren(el("div","card empty-feed","You don't have any notifications yet."))}else if(view==="inbox"){renderInbox()}else if(view==="settings"){renderSettings()}}
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>renderView(b.dataset.view)));document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));renderPosts("/api/feed?mode=for-you")}));
document.getElementById("search").addEventListener("keydown",e=>{if(e.key==="Enter")renderView("discover")});document.querySelector(".icon-button")?.addEventListener("click",()=>renderView("inbox"));


const mediaFileInput=document.getElementById("post-media-file");
mediaFileInput?.addEventListener("change",async e=>{
 const file=e.target.files?.[0];if(!file)return;
 if(!currentUser){mediaFileInput.value="";showAuth();return}
 if(file.size>20*1024*1024){alert("For now, choose a file smaller than 20 MB.");mediaFileInput.value="";return}
 const hint=document.getElementById("upload-status");if(hint)hint.textContent="Preparing secure upload…";
 mediaFileInput.disabled=true;
 try{
  const auth=await api("/api/uploads/imagekit-auth");
  const data=new FormData();data.append("file",file);data.append("fileName",file.name);data.append("publicKey",auth.publicKey);data.append("token",auth.token);data.append("expire",String(auth.expire));data.append("signature",auth.signature);data.append("folder","/tikbook");
  if(hint)hint.textContent="Uploading media…";
  const response=await fetch("https://upload.imagekit.io/api/v1/files/upload",{method:"POST",body:data});
  const uploaded=await response.json().catch(()=>({}));
  if(!response.ok||!uploaded.url)throw new Error(uploaded.message||uploaded.error||"ImageKit upload failed.");
  document.getElementById("post-media-url").value=uploaded.url;
  document.getElementById("post-media-type").value=file.type.startsWith("video/")?"video":"image";
  if(hint)hint.textContent="Upload complete. Your media is ready to publish.";
 }catch(err){if(hint)hint.textContent=err.message;alert(err.message)}
 finally{mediaFileInput.disabled=false;mediaFileInput.value=""}
});

document.getElementById("story-viewer-close")?.addEventListener("click",()=>document.getElementById("story-viewer").close());
refresh().then(renderStories);
