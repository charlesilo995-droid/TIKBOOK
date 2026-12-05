const API_BASE="https://tikbook-api.charlesilo995.workers.dev",TOKEN_KEY="tikbook_session_token";
const REFERRAL_KEY="tikbook_referral_code",VISITOR_KEY="tikbook_referral_visitor";
function storedReferral(){try{return localStorage.getItem(REFERRAL_KEY)||""}catch{return ""}}
function referralVisitorKey(){try{let k=localStorage.getItem(VISITOR_KEY);if(!k){k=crypto.randomUUID?crypto.randomUUID():("v"+Date.now().toString(36)+Math.random().toString(36).slice(2));localStorage.setItem(VISITOR_KEY,k)}return k}catch{return "v"+Date.now().toString(36)+Math.random().toString(36).slice(2)}}
function trackReferralEvent(type){const code=storedReferral();if(!code)return;fetch(API_BASE+"/api/referrals/event",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({code,type,visitorKey:referralVisitorKey()})}).catch(()=>{})}
try{const incoming=new URLSearchParams(location.search).get("ref");if(incoming&&/^[a-z0-9_]{3,24}$/i.test(incoming)){localStorage.setItem(REFERRAL_KEY,incoming.toLowerCase());trackReferralEvent("click")}}catch{}
let deferredInstallPrompt=null;
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();deferredInstallPrompt=event});
window.addEventListener("appinstalled",()=>{trackReferralEvent("install");deferredInstallPrompt=null});
const dialog=document.getElementById("post-dialog"),form=document.getElementById("post-form"),postText=document.getElementById("post-text"),feed=document.getElementById("feed"),authDialog=document.getElementById("auth-dialog"),loginForm=document.getElementById("login-form"),registerForm=document.getElementById("register-form");
let currentUser=null,currentView="home";
const TIKBOOK_THEME_KEY="tikbook_appearance";
function applyTikbookTheme(theme){
 const selected=theme==="light"?"light":"dark";
 document.documentElement.dataset.theme=selected;
 try{localStorage.setItem(TIKBOOK_THEME_KEY,selected)}catch{}
 return selected;
}
function toggleTikbookTheme(){
 const next=document.documentElement.dataset.theme==="light"?"dark":"light";
 return applyTikbookTheme(next);
}
try{applyTikbookTheme(localStorage.getItem(TIKBOOK_THEME_KEY)||"dark")}catch{applyTikbookTheme("dark")}

let tikbookSwRegistration=null;if("serviceWorker" in navigator){navigator.serviceWorker.register("/sw.js").then(reg=>{tikbookSwRegistration=reg}).catch(()=>{})}
function getToken(){try{return localStorage.getItem(TOKEN_KEY)}catch{return null}}function setToken(t){try{localStorage.setItem(TOKEN_KEY,t)}catch{}}function clearToken(){try{localStorage.removeItem(TOKEN_KEY)}catch{}}
const apiGetCache=new Map(),apiGetPending=new Map();
function cloneApiData(value){return value==null?value:JSON.parse(JSON.stringify(value))}
async function api(path,options={}){
 const method=String(options.method||"GET").toUpperCase(),token=getToken(),headers={...(options.body instanceof FormData?{}:{"content-type":"application/json"}),...(options.headers||{})};
 if(token)headers.authorization="Bearer "+token;
 const prefixes=["/api/feed","/api/reels","/api/discover","/api/hashtags/trending","/api/bookmarks","/api/users/","/api/stories","/api/suggestions","/api/products","/api/shops","/api/sounds"];
 const cacheable=method==="GET"&&prefixes.some(prefix=>path===prefix||path.startsWith(prefix+"?")||prefix.endsWith("/")&&path.startsWith(prefix));
 const key=method+" "+path+" "+(token||"guest");
 if(cacheable){const hit=apiGetCache.get(key);if(hit&&Date.now()-hit.time<10000)return cloneApiData(hit.data);if(hit)apiGetCache.delete(key);const pending=apiGetPending.get(key);if(pending)return cloneApiData(await pending)}
 const request=(async()=>{const response=await fetch(API_BASE+path,{...options,headers}),data=await response.json().catch(()=>({ok:false,error:"Invalid server response"}));if(!response.ok||!data.ok)throw new Error(data.error||"Request failed");if(method!=="GET")apiGetCache.clear();else if(cacheable)apiGetCache.set(key,{time:Date.now(),data});return data})();
 if(cacheable)apiGetPending.set(key,request);
 try{return cloneApiData(await request)}finally{if(cacheable)apiGetPending.delete(key)}
}
function showAuth(mode="login"){authDialog.showModal();setAuthMode(mode)}function setAuthMode(mode){const reg=mode==="register";loginForm.hidden=reg;registerForm.hidden=!reg;document.querySelectorAll(".auth-tab").forEach(x=>x.classList.toggle("active",x.dataset.authMode===mode));document.getElementById("auth-title").textContent=reg?"Create your TIKBOOK account":"Welcome back";document.getElementById("login-message").textContent="";document.getElementById("register-message").textContent=""}
function setAvatar(el,user){if(!el)return;el.textContent=(user?.displayName||"?").trim().charAt(0).toUpperCase();if(user?.avatarKey){el.style.backgroundImage="url('"+user.avatarKey.replace(/'/g,"%27")+"')";el.style.backgroundSize="cover";el.style.backgroundPosition="center";el.style.color="transparent"}}
function updateUserUI(){const welcome=document.getElementById("visitor-welcome");if(welcome)welcome.hidden=!!currentUser||sessionStorage.getItem("tikbook-welcome-dismissed")==="1";const name=currentUser?.displayName||"Guest creator";document.getElementById("side-name").textContent=name;document.getElementById("side-handle").textContent=currentUser?"@"+currentUser.username:"@guest";setAvatar(document.getElementById("side-avatar"),currentUser);setAvatar(document.getElementById("top-avatar"),currentUser);setAvatar(document.getElementById("composer-avatar"),currentUser);setAvatar(document.querySelector(".composer .avatar"),currentUser);const composerName=document.getElementById("composer-display-name");if(composerName)composerName.textContent=currentUser?.displayName||"Your profile";document.querySelector(".composer-prompt").textContent=currentUser?"What would you like to share, "+name.split(" ")[0]+"?":"Sign in to share with the community.";const topHandle=document.getElementById("topbar-handle");if(topHandle)topHandle.textContent=currentUser?"@"+currentUser.username:"Explore TIKBOOK";document.getElementById("side-auth").textContent=currentUser?"Account":"Sign in";document.getElementById("side-auth").hidden=Boolean(currentUser);const sn=document.getElementById("studio-nav");if(sn)sn.hidden=String(currentUser?.username||"").toLowerCase()!=="biberkiller"}
document.getElementById("visitor-join")?.addEventListener("click",()=>showAuth("register"));
document.getElementById("visitor-explore")?.addEventListener("click",()=>{const welcome=document.getElementById("visitor-welcome");if(welcome)welcome.hidden=true;try{sessionStorage.setItem("tikbook-welcome-dismissed","1")}catch{}document.querySelector(".stories-section")?.scrollIntoView({behavior:"smooth",block:"start"})});
function setSubmitting(el,on,label){const b=el.querySelector('button[type="submit"]');b.disabled=on;b.textContent=on?"Please wait…":label}
async function openSharedPost(id){try{const d=await api("/api/posts/"+encodeURIComponent(id));const box=document.getElementById("story-viewer-content");box.replaceChildren(postCard(d.post));document.querySelector("#story-viewer .dialog-head h2").textContent="Shared post";document.getElementById("story-viewer").showModal()}catch(x){console.warn("Shared post unavailable",x.message)}}
async function refresh(){const sharedId=new URLSearchParams(location.search).get("post");if(getToken()){try{currentUser=(await api("/api/auth/me")).user}catch{clearToken();currentUser=null}}updateUserUI();renderStories();startNotificationWatcher();await renderView(currentView);loadSidebarSuggestions();if(sharedId)await openSharedPost(sharedId)}
loginForm.addEventListener("submit",async e=>{e.preventDefault();const vals=Object.fromEntries(new FormData(loginForm));document.getElementById("login-message").textContent="";setSubmitting(loginForm,true,"Sign in");try{const d=await api("/api/auth/login",{method:"POST",body:JSON.stringify(vals)});setToken(d.token);currentUser=d.user;updateUserUI();startNotificationWatcher();authDialog.close();loginForm.reset();await renderView(currentView)}catch(x){document.getElementById("login-message").textContent=x.message}finally{setSubmitting(loginForm,false,"Sign in")}});
registerForm.addEventListener("submit",async e=>{e.preventDefault();const vals=Object.fromEntries(new FormData(registerForm));vals.sellerEnabled=registerForm.querySelector('[name="sellerEnabled"]')?.checked||false;vals.referralCode=storedReferral();document.getElementById("register-message").textContent="";setSubmitting(registerForm,true,"Create my account");try{const d=await api("/api/auth/register",{method:"POST",body:JSON.stringify(vals)});setToken(d.token);currentUser=d.user;updateUserUI();startNotificationWatcher();authDialog.close();registerForm.reset();await renderView(currentView);if(vals.sellerEnabled)openShopDialog()}catch(x){document.getElementById("register-message").textContent=x.message}finally{setSubmitting(registerForm,false,"Create my account")}});
document.querySelectorAll("[data-auth-mode]").forEach(b=>b.addEventListener("click",()=>setAuthMode(b.dataset.authMode)));document.getElementById("auth-close").addEventListener("click",()=>authDialog.close());
async function authButton(){if(!currentUser){showAuth();return}try{await api("/api/auth/logout",{method:"POST",body:"{}"})}catch{}clearToken();currentUser=null;startNotificationWatcher();updateUserUI();await renderView(currentView)}document.getElementById("top-auth")?.addEventListener("click",authButton);document.getElementById("side-auth").addEventListener("click",()=>currentUser?openProfileMenu():authButton());
async function loadSoundChoices(select){if(!select)return;try{const d=await api("/api/sounds");select.replaceChildren(el("option","","No added sound"));select.options[0].value="";(d.sounds||[]).forEach(s=>{const o=el("option","",s.title+" — "+s.artist);o.value=s.audio_url;select.append(o)})}catch{}}
async function openComposer(){if(!currentUser){showAuth();return}dialog.showModal();await loadSoundChoices(document.getElementById("post-sound"));postText.focus()}["hero-create","side-create","main-create-nav","composer-open","composer-send","mobile-create"].forEach(id=>document.getElementById(id)?.addEventListener("click",openComposer));
let selectedMediaFile=null,selectedMediaPreviewUrl=null,selectedMediaUpload=null;
function updateComposerPostType(){const type=document.getElementById("post-media-type")?.value||"",label=document.getElementById("post-type-label");if(label)label.textContent=type==="video"?"Video post":type==="image"?"Photo post":"Text-only post";const zone=document.getElementById("creator-upload-zone"),preview=document.getElementById("post-media-preview"),url=document.getElementById("post-media-url")?.value.trim();if(zone)zone.hidden=!!(selectedMediaFile||url);if(preview){preview.classList.toggle("has-media",!!(selectedMediaFile||url));if(!selectedMediaFile&&url&&type&&!preview.dataset.remoteUrl){preview.replaceChildren();const media=document.createElement(type==="video"?"video":"img");media.src=url;media.className="composer-preview-media";if(type==="video"){media.controls=true;media.playsInline=true;media.muted=true}else media.alt="Linked post preview";preview.append(media);preview.dataset.remoteUrl=url}else if(!url&&!selectedMediaFile){preview.replaceChildren();delete preview.dataset.remoteUrl}}}
function clearSelectedMedia(){selectedMediaFile=null;selectedMediaUpload=null;if(selectedMediaPreviewUrl)URL.revokeObjectURL(selectedMediaPreviewUrl);selectedMediaPreviewUrl=null;const preview=document.getElementById("post-media-preview");if(preview)preview.replaceChildren();const remove=document.getElementById("remove-post-media");if(remove)remove.hidden=true;updateComposerPostType();const progress=document.getElementById("composer-upload-progress");if(progress){progress.hidden=true;const bar=document.getElementById("composer-upload-bar");if(bar)bar.style.width="0%";const pct=document.getElementById("composer-upload-percent");if(pct)pct.textContent="0%";}const url=document.getElementById("post-media-url");if(url)url.value="";const type=document.getElementById("post-media-type");if(type)type.value="";updateComposerPostType();const status=document.getElementById("upload-status");if(status)status.textContent="Choose a photo or video. It will upload when you publish.";const gallery=document.getElementById("post-media-file"),camera=document.getElementById("post-camera-file");if(gallery)gallery.value="";if(camera)camera.value="";}
function videoFilterValue(name){return ({"none":"none","warm":"sepia(.25) saturate(1.35) contrast(1.05)","mono":"grayscale(1) contrast(1.12)","vivid":"saturate(1.65) contrast(1.08)","soft":"brightness(1.08) saturate(.82)","cool":"saturate(1.12) hue-rotate(12deg) contrast(1.04)","cinematic":"contrast(1.22) saturate(1.18) brightness(.94)","fade":"contrast(.88) saturate(.75) brightness(1.08)","sepia":"sepia(.72) contrast(1.08) saturate(.9)"})[name]||"none"}
function buildVideoEditor(video,initialFile=null){
 const screen=el("section","tikbook-editor-screen"),top=el("div","tikbook-editor-topbar"),back=el("button","tikbook-editor-back","← Back"),title=el("strong","tikbook-editor-title","Edit video"),done=el("button","tikbook-editor-done","Close editor");back.type="button";done.type="button";top.append(back,title,done);const stage=el("div","tikbook-editor-stage");const panel=el("section","video-editor-panel"),heading=el("div","video-editor-heading");
 heading.append(el("strong","","Quick video editor"),el("small","","Trim · filters · text · stickers · music · fast compression"));
 const grid=el("div","video-editor-grid"),tools=el("div","tikbook-editor-tools"),timeline=el("div","tikbook-editor-timeline"),timelineRange=el("input","tikbook-editor-scrubber"),timeLabel=el("span","tikbook-editor-time","00:00 / 00:00"),play=el("button","tikbook-editor-play","▶");timelineRange.type="range";timelineRange.min="0";timelineRange.max="100";timelineRange.step=".1";timelineRange.value="0";play.type="button";timeline.append(play,timelineRange,timeLabel);
 const trimTrack=el("div","tikbook-trim-track"),trimStart=el("input","tikbook-trim-handle tikbook-trim-start"),trimEnd=el("input","tikbook-trim-handle tikbook-trim-end"),trimMeta=el("div","tikbook-trim-meta");
 trimStart.type=trimEnd.type="range";[trimStart,trimEnd].forEach((r,i)=>{r.min="0";r.max="100";r.step=".1";r.value=i?"100":"0";r.setAttribute("aria-label",i?"Trim end point":"Trim start point")});
 trimMeta.append(el("span","","IN"),el("span","","OUT"));trimTrack.append(trimMeta,trimStart,trimEnd);trimTrack.hidden=true;
 const clipPanel=el("section","tikbook-clip-panel"),clipHead=el("div","tikbook-clip-head"),clipTitle=el("strong","","Project clips"),clipCount=el("span","tikbook-clip-count","1 clip"),clipAdd=el("label","tikbook-clip-add","＋ Add clips"),clipInput=el("input","tikbook-clip-input");
 clipInput.type="file";clipInput.accept="video/*";clipInput.multiple=true;clipAdd.append(clipInput);clipHead.append(clipTitle,clipCount,clipAdd);
 const clipList=el("div","tikbook-clip-list"),clipHint=el("p","tikbook-clip-hint","Select a clip to edit it. Use the arrows to change the project order. The current export applies to the selected clip.");
 const projectClips=[{file:initialFile,url:video.currentSrc||video.src,name:initialFile?.name||"Original clip"}];let activeClip=0;
 const paintClips=()=>{clipCount.textContent=projectClips.length+" clip"+(projectClips.length===1?"":"s");clipList.replaceChildren();projectClips.forEach((clip,index)=>{const row=el("div","tikbook-clip-row"+(index===activeClip?" active":"")),pick=el("button","tikbook-clip-pick"),name=el("span","tikbook-clip-name",clip.name),actions=el("div","tikbook-clip-actions"),transition=el("select","tikbook-clip-transition"),up=el("button","tikbook-clip-move","↑"),down=el("button","tikbook-clip-move","↓"),remove=el("button","tikbook-clip-remove","×");[["none","No transition"],["fade","Fade through black"],["zoom","Zoom in"],["slide","Slide in"],["wipe","Wipe reveal"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;transition.append(o)});transition.value=clip.transition||"none";transition.setAttribute("aria-label","Transition before clip "+(index+1));transition.addEventListener("change",()=>{clip.transition=transition.value});pick.type=up.type=down.type=remove.type="button";row.draggable=true;row.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/plain",String(index));e.dataTransfer.effectAllowed="move"});row.addEventListener("dragover",e=>{e.preventDefault();e.dataTransfer.dropEffect="move"});row.addEventListener("drop",e=>{e.preventDefault();const from=Number(e.dataTransfer.getData("text/plain"));if(!Number.isInteger(from)||from===index||from<0||from>=projectClips.length)return;const selected=projectClips[activeClip],moved=projectClips.splice(from,1)[0];projectClips.splice(index,0,moved);activeClip=projectClips.indexOf(selected);paintClips()});pick.append(el("b","",""+(index+1)),name);pick.addEventListener("click",()=>{activeClip=index;video.pause();video.src=clip.url;video.load();paintClips();status.textContent="Editing "+clip.name+". Adjust its trim and effects below."});up.disabled=index===0;down.disabled=index===projectClips.length-1;up.setAttribute("aria-label","Move clip up");down.setAttribute("aria-label","Move clip down");remove.setAttribute("aria-label","Remove clip");up.addEventListener("click",()=>{if(index<1)return;[projectClips[index-1],projectClips[index]]=[projectClips[index],projectClips[index-1]];activeClip=index-1;paintClips()});down.addEventListener("click",()=>{if(index>=projectClips.length-1)return;[projectClips[index+1],projectClips[index]]=[projectClips[index],projectClips[index+1]];activeClip=index+1;paintClips()});remove.addEventListener("click",()=>{if(projectClips.length===1){status.textContent="A project must contain at least one clip.";return}const removed=projectClips.splice(index,1)[0];if(removed.url!==selectedMediaPreviewUrl)URL.revokeObjectURL(removed.url);activeClip=Math.max(0,Math.min(activeClip,projectClips.length-1));video.pause();video.src=projectClips[activeClip].url;video.load();paintClips()});actions.append(transition,up,down,remove);row.append(pick,actions);clipList.append(row)})};
 clipInput.addEventListener("change",()=>{const files=Array.from(clipInput.files||[]).filter(f=>f.type.startsWith("video/"));const total=projectClips.reduce((n,c)=>n+(c.file?.size||0),0)+files.reduce((n,f)=>n+f.size,0);if(total>150*1024*1024){status.textContent="Project clips exceed 150 MB. Add fewer or smaller clips.";clipInput.value="";return}files.forEach(file=>projectClips.push({file,url:URL.createObjectURL(file),name:file.name||"Video clip"}));clipInput.value="";paintClips();status.textContent=files.length+" clip"+(files.length===1?"":"s")+" added. Select one to edit."});
 const trackPanel=el("section","tikbook-track-panel"),trackHead=el("div","tikbook-track-head");trackHead.append(el("strong","","Timeline tracks"),el("small","","Separate video, text and audio lanes"));const textTrack=el("div","tikbook-track-row"),textTrackLabel=el("span","tikbook-track-label","T  TEXT"),textIn=el("input","tikbook-track-time"),textOut=el("input","tikbook-track-time");textIn.type=textOut.type="number";textIn.min=textOut.min="0";textIn.step=textOut.step="0.5";textIn.value="0";textOut.value="8";textIn.setAttribute("aria-label","Text overlay start time in seconds");textOut.setAttribute("aria-label","Text overlay end time in seconds");const textX=el("input","tikbook-track-time"),textY=el("input","tikbook-track-time");textX.type=textY.type="range";textX.min=textY.min="0";textX.max=textY.max="100";textX.value="50";textY.value="85";textX.setAttribute("aria-label","Text horizontal position");textY.setAttribute("aria-label","Text vertical position");const textTrackFields=el("div","tikbook-track-fields");textTrackFields.append(el("small","","In"),textIn,el("small","","Out"),textOut,el("small","","X"),textX,el("small","","Y"),textY);textTrack.append(textTrackLabel,textTrackFields);const audioTrack=el("div","tikbook-track-row"),audioTrackLabel=el("span","tikbook-track-label","♫ AUDIO"),audioIn=el("input","tikbook-track-time"),audioOut=el("input","tikbook-track-time");audioIn.type=audioOut.type="number";audioIn.min=audioOut.min="0";audioIn.step=audioOut.step="0.5";audioIn.value="0";audioOut.value="30";audioIn.setAttribute("aria-label","Soundtrack start time in seconds");audioOut.setAttribute("aria-label","Soundtrack end time in seconds");const audioFields=el("div","tikbook-track-fields");audioFields.append(el("small","","In"),audioIn,el("small","","Out"),audioOut);audioTrack.append(audioTrackLabel,audioFields);const videoTrack=el("div","tikbook-track-row"),videoTrackLabel=el("span","tikbook-track-label","▰ VIDEO"),videoTrackInfo=el("small","tikbook-track-description","Project clips · reorder and trim above");videoTrack.append(videoTrackLabel,videoTrackInfo);trackPanel.append(trackHead,videoTrack,textTrack,audioTrack);const clipActions=el("div","tikbook-clip-project-actions"),splitClip=el("button","tikbook-clip-project-button","✂ Split at playhead"),exportProject=el("button","tikbook-clip-project-button primary","Export joined video");splitClip.type=exportProject.type="button";clipActions.append(splitClip,exportProject);
 paintClips();clipPanel.append(clipHead,clipList,clipActions,clipHint);
 splitClip.addEventListener("click",()=>{const c=projectClips[activeClip],duration=Number(video.duration)||0,point=Number(video.currentTime)||0,from=Number(c.from)||0,to=Number(c.to)||duration;if(!duration||point<=from+.25||point>=to-.25){status.textContent="Move the playhead inside the clip, away from its edges, then split.";return}projectClips.splice(activeClip,1,{...c,from,to:point,name:c.name+" · Part 1"},{...c,from:point,to,name:c.name+" · Part 2"});activeClip++;paintClips();status.textContent="Clip split at "+point.toFixed(1)+" seconds."});
 exportProject.addEventListener("click",async()=>{if(!projectClips.length)return;const C=document.createElement("canvas"),ctx=C.getContext("2d");let cs,ss,ac,music,rec,raf=0;const chunks=[];const wait=ev=>new Promise((resolve,reject)=>{const ok=()=>{clean();resolve()},bad=()=>{clean();reject(Error("A clip could not be loaded"))},clean=()=>{video.removeEventListener(ev,ok);video.removeEventListener("error",bad)};video.addEventListener(ev,ok,{once:true});video.addEventListener("error",bad,{once:true})});try{video.pause();video.src=projectClips[0].url;video.load();if(video.readyState<1)await wait("loadedmetadata");const scale=Math.min(1,(quality.value==="saver"?854:1280)/Math.max(video.videoWidth||720,video.videoHeight||1280));C.width=Math.max(2,Math.round((video.videoWidth||720)*scale));C.height=Math.max(2,Math.round((video.videoHeight||1280)*scale));cs=C.captureStream(quality.value==="saver"?24:30);const capture=video.captureStream||video.mozCaptureStream;if(capture)ss=capture.call(video);if(sound.value){ac=new(window.AudioContext||window.webkitAudioContext)();const mix=ac.createMediaStreamDestination();if(ss?.getAudioTracks().length){const src=ac.createMediaStreamSource(new MediaStream(ss.getAudioTracks())),gain=ac.createGain();gain.gain.value=Number(originalVol.value);src.connect(gain).connect(mix)}music=document.createElement("audio");music.crossOrigin="anonymous";music.src=sound.value;music.loop=true;const ms=ac.createMediaElementSource(music),mg=ac.createGain();mg.gain.value=Number(musicVol.value);ms.connect(mg).connect(mix);mix.stream.getAudioTracks().forEach(t=>cs.addTrack(t))}if(ss)ss.getAudioTracks().forEach(t=>cs.addTrack(t));const mime=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(x=>MediaRecorder.isTypeSupported(x))||"";rec=new MediaRecorder(cs,mime?{mimeType:mime}:{});rec.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};rec.start(250);if(ac)await ac.resume();if(music){music.currentTime=Math.max(0,Number(audioIn.value)||0);await music.play();}let transitionAlpha=0,currentTransition="none",transitionStartedAt=0,projectElapsed=0,clipElapsedStart=0,textTrackStart=0,textTrackEnd=8;const draw=()=>{if(music&&Number(audioOut.value)>Number(audioIn.value)&&music.currentTime>=Number(audioOut.value))music.pause();const transitionProgress=Math.max(0,Math.min(1,((Number(video.currentTime)||0)-transitionStartedAt)/.45));ctx.save();if(currentTransition==="fade")ctx.globalAlpha=transitionProgress;else if(currentTransition==="zoom"){const z=.88+.12*transitionProgress;ctx.translate(C.width/2,C.height/2);ctx.scale(z,z);ctx.translate(-C.width/2,-C.height/2)}else if(currentTransition==="slide")ctx.translate((1-transitionProgress)*C.width*.18,0);else if(currentTransition==="wipe"){ctx.beginPath();ctx.rect(0,0,C.width*transitionProgress,C.height);ctx.clip()}ctx.filter=videoFilterValue(filter.value)+" brightness("+brightness.value+"%) contrast("+contrast.value+"%) saturate("+saturation.value+"%)";try{ctx.drawImage(video,0,0,C.width,C.height)}catch{}ctx.restore();ctx.filter="none";if(currentTransition==="fade"&&transitionProgress>=1)currentTransition="none";const projectNow=projectElapsed+Math.max(0,(Number(video.currentTime)||0)-clipElapsedStart);const textActive=projectNow>=textTrackStart&&projectNow<=textTrackEnd,label=textActive?overlay.value.trim():"";drawSticker(ctx,C.width,C.height,projectNow);if(label){const elapsed=projectNow-textTrackStart,progress=Math.max(0,Math.min(1,elapsed/.45)),remaining=Math.max(0,Math.min(1,(textTrackEnd-projectNow)/.45)),mode=textAnimation.value,exitMode=textExit.value;ctx.save();ctx.globalAlpha=(mode==="fade"?progress:1)*(exitMode==="fade"?remaining:1);const x=C.width*(Math.max(0,Math.min(100,Number(textX.value)||50))/100),baseY=C.height*(Math.max(0,Math.min(100,Number(textY.value)||85))/100),y=mode==="slide"?baseY+(1-progress)*C.height*.08:exitMode==="slide"?baseY-(1-remaining)*C.height*.08:baseY,scale=(mode==="zoom"?.75+.25*progress:1)*(exitMode==="zoom"?.75+.25*remaining:1);ctx.translate(x,y);ctx.scale(scale,scale);ctx.font="bold "+Math.max(22,C.width*.055)+"px system-ui";ctx.textAlign="center";ctx.fillStyle="#fff";ctx.shadowColor="#000";ctx.shadowBlur=7;ctx.fillText(label,0,0,C.width*.9);ctx.restore()}raf=requestAnimationFrame(draw)};draw();splitClip.disabled=exportProject.disabled=true;apply.disabled=true;exportProject.textContent="Joining…";let accumulatedProjectTime=0;for(let n=0;n<projectClips.length;n++){const c=projectClips[n];if(video.src!==c.url){video.pause();video.src=c.url;video.load();await wait("loadedmetadata")}const dur=Number(video.duration)||0,from=Math.max(0,Number(c.from)||0),to=Math.min(dur,Number(c.to)||dur);if(to<=from+.15)throw Error("Clip "+(n+1)+" has an invalid trim range");projectElapsed=accumulatedProjectTime;clipElapsedStart=from;textTrackStart=Math.max(0,Number(textIn.value)||0);textTrackEnd=Math.max(textTrackStart,Number(textOut.value)||0);currentTransition=n>0?(c.transition||"none"):"none";transitionStartedAt=from;transitionAlpha=0;video.currentTime=from;await new Promise(resolve=>{if(Math.abs(video.currentTime-from)<.05)resolve();else video.addEventListener("seeked",resolve,{once:true})});video.playbackRate=Number(speed.value)||1;await video.play();while(video.currentTime<to&&!video.ended){await new Promise(resolve=>requestAnimationFrame(resolve));status.textContent="Joining clip "+(n+1)+" of "+projectClips.length+"…"}video.pause();accumulatedProjectTime+=(to-from)/(Number(speed.value)||1)}cancelAnimationFrame(raf);await new Promise(resolve=>{rec.onstop=resolve;rec.stop()});if(music){music.pause();music.removeAttribute("src");music.load()}if(ac)await ac.close();cs.getTracks().forEach(t=>t.stop());if(ss)ss.getTracks().forEach(t=>t.stop());const blob=new Blob(chunks,{type:rec.mimeType||"video/webm"});if(blob.size>25*1024*1024){status.textContent="Joined video exceeds 25 MB. Use Data saver quality or fewer clips.";return}const out=new File([blob],"tikbook-joined-"+Date.now()+".webm",{type:blob.type});screen.remove();selectedMediaFile=out;document.getElementById("post-media-type").value="video";showSelectedMedia(out,true);const st=document.getElementById("upload-status");if(st)st.textContent="Joined video ready · "+(out.size/1048576).toFixed(1)+" MB · Publish to upload"}catch(e){cancelAnimationFrame(raf);try{if(rec&&rec.state!=="inactive")rec.stop()}catch{}if(music){music.pause();music.removeAttribute("src")}if(ac)ac.close().catch(()=>{});if(cs)cs.getTracks().forEach(t=>t.stop());if(ss)ss.getTracks().forEach(t=>t.stop());status.textContent="Join failed: "+e.message}finally{video.playbackRate=1;splitClip.disabled=exportProject.disabled=false;apply.disabled=false;exportProject.textContent="Export joined video"}});

 const startWrap=el("label","video-editor-field","Start (seconds)"),start=el("input","video-editor-number");start.type="number";start.min="0";start.step="0.1";start.value="0";startWrap.append(start);
 const endWrap=el("label","video-editor-field","End (seconds)"),end=el("input","video-editor-number");end.type="number";end.min="0";end.step="0.1";endWrap.append(end);
 const filterWrap=el("label","video-editor-field","Visual filter"),filter=el("select","video-editor-select");
 [["none","Original"],["warm","Warm"],["mono","Black & white"],["vivid","Vivid"],["soft","Soft"],["cool","Cool"],["cinematic","Cinematic"],["fade","Fade"],["sepia","Vintage"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;filter.append(o)});filterWrap.append(filter);
 const textWrap=el("label","video-editor-field video-editor-wide","Text overlay"),overlay=el("input","video-editor-text"),textAnimation=el("select","video-editor-select"),textExit=el("select","video-editor-select");overlay.type="text";overlay.maxLength=70;overlay.placeholder="Add a title or short message";[["none","No animation"],["fade","Fade in"],["slide","Slide up"],["zoom","Zoom in"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;textAnimation.append(o)});[["none","No exit"],["fade","Fade out"],["slide","Slide down"],["zoom","Zoom out"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;textExit.append(o)});textAnimation.setAttribute("aria-label","Text entrance animation");textExit.setAttribute("aria-label","Text exit animation");textWrap.append(overlay,textAnimation,textExit);
 const previewOverlay=el("div","video-editor-text-preview");previewOverlay.hidden=true;
 const stickerWrap=el("div","video-editor-field","Stickers"),stickerLayers=[],stickerLayerList=el("div","video-editor-sticker-controls"),addSticker=el("button","video-editor-cancel","＋ Add sticker");
 const stickerChoices=[["✨","Sparkles"],["❤️","Heart"],["🔥","Fire"],["😂","Laugh"],["⭐","Star"],["👑","Crown"],["🌈","Rainbow"],["💎","Diamond"],["🎵","Music"],["⚡","Lightning"]];
 const syncStickerPreview=()=>{previewOverlay.textContent=[...stickerLayers.map(x=>x.value),overlay.value].filter(Boolean).join("  ");previewOverlay.hidden=!previewOverlay.textContent};
 const addStickerLayer=()=>{if(stickerLayers.length>=8){status.textContent="You can add up to 8 stickers to one video.";return}const card=el("div","video-editor-sticker-layer"),head=el("div","video-editor-sticker-layer-head"),choice=el("select","video-editor-select"),remove=el("button","video-editor-cancel","Remove");stickerChoices.forEach(([v,t])=>{const o=el("option","",v+" "+t);o.value=v;choice.append(o)});choice.value=stickerChoices[stickerLayers.length%stickerChoices.length][0];remove.type="button";head.append(choice,remove);const layer={value:choice.value,x:50,y:50,size:100,rotation:0,from:0,to:30,animation:"none",keyframes:[]};const controls=el("div","video-editor-sticker-controls");const addControl=(key,label,type,min,max,value)=>{const input=el("input","video-editor-number");input.type=type;input.min=String(min);input.max=String(max);input.step=type==="range"?"1":"0.1";input.value=String(value);input.setAttribute("aria-label",label);const wrap=el("label","video-editor-sticker-control",label);wrap.append(input);controls.append(wrap);input.addEventListener("input",()=>{layer[key]=Number(input.value)})};addControl("x","Horizontal position","range",0,100,50);addControl("y","Vertical position","range",0,100,50);addControl("size","Size","range",40,250,100);addControl("rotation","Rotation","range",0,360,0);addControl("from","Start time (sec)","number",0,600,0);addControl("to","End time (sec)","number",0,600,30);const anim=el("select","video-editor-select");[["none","No animation"],["pulse","Pulse"],["bounce","Bounce"],["spin","Spin"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;anim.append(o)});const animWrap=el("label","video-editor-sticker-control","Animation");animWrap.append(anim);controls.append(animWrap);anim.addEventListener("change",()=>layer.animation=anim.value);const keyframeButton=el("button","video-editor-cancel","＋ Add keyframe at playhead"),keyframeCount=el("small","video-editor-note","0 motion keyframes");keyframeButton.type="button";keyframeButton.addEventListener("click",()=>{const time=Math.max(0,Number(video.currentTime)||0),frame={time,x:layer.x,y:layer.y,size:layer.size,rotation:layer.rotation},existing=layer.keyframes.findIndex(k=>Math.abs(k.time-time)<.08);if(existing>=0)layer.keyframes[existing]=frame;else layer.keyframes.push(frame);layer.keyframes.sort((a,b)=>a.time-b.time);keyframeCount.textContent=layer.keyframes.length+" motion keyframe"+(layer.keyframes.length===1?"":"s");status.textContent="Motion keyframe saved at "+time.toFixed(2)+" seconds. Move the playhead, adjust the sticker, then add another keyframe.";});controls.append(keyframeButton,keyframeCount);choice.addEventListener("change",()=>{layer.value=choice.value;syncStickerPreview()});remove.addEventListener("click",()=>{const index=stickerLayers.indexOf(layer);if(index>=0)stickerLayers.splice(index,1);card.remove();syncStickerPreview()});card.append(head,controls);stickerLayers.push(layer);stickerLayerList.append(card);syncStickerPreview()};
 addSticker.type="button";addSticker.addEventListener("click",addStickerLayer);stickerWrap.append(stickerLayerList,addSticker);
 const drawSticker=(ctx,width,height,time)=>{stickerLayers.forEach(layer=>{const from=Math.max(0,layer.from||0),to=Math.max(from,layer.to||0);if(!layer.value||time<from||time>to)return;let pose={x:layer.x,y:layer.y,size:layer.size,rotation:layer.rotation};const frames=layer.keyframes||[];if(frames.length){if(time<=frames[0].time)pose=frames[0];else if(time>=frames[frames.length-1].time)pose=frames[frames.length-1];else{let next=frames.findIndex(k=>k.time>=time),a=frames[next-1],b=frames[next],t=(time-a.time)/Math.max(.001,b.time-a.time);pose={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,size:a.size+(b.size-a.size)*t,rotation:a.rotation+(b.rotation-a.rotation)*t};}}const x=width*(pose.x/100),y=height*(pose.y/100),baseSize=Math.max(18,width*.11*(pose.size/100)),elapsed=time-from;let scale=1,angle=(pose.rotation||0)*Math.PI/180,offsetY=0;if(layer.animation==="pulse")scale=1+.13*Math.sin(elapsed*8);else if(layer.animation==="bounce")offsetY=Math.abs(Math.sin(elapsed*5))*height*.025;else if(layer.animation==="spin")angle+=elapsed*2.5;ctx.save();ctx.translate(x,y-offsetY);ctx.rotate(angle);ctx.scale(scale,scale);ctx.font=baseSize+"px system-ui, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.shadowColor="rgba(0,0,0,.45)";ctx.shadowBlur=5;ctx.fillText(layer.value,0,0);ctx.restore()})};
 const soundWrap=el("label","video-editor-field video-editor-wide","Background soundtrack"),sound=el("select","video-editor-select");
 const noSound=el("option","","No soundtrack — keep original audio");noSound.value="";sound.append(noSound);
 const existingSound=document.getElementById("post-sound");if(existingSound)Array.from(existingSound.options).forEach(o=>{if(o.value){const copy=el("option","",o.textContent);copy.value=o.value;sound.append(copy)}});
 const speedWrap=el("label","video-editor-field","Playback speed"),speed=el("select","video-editor-select");[[.5,"0.5× Slow"],[.75,"0.75×"],[1,"1× Normal"],[1.25,"1.25×"],[1.5,"1.5×"],[2,"2× Fast"]].forEach(([v,t])=>{const o=el("option","",t);o.value=String(v);speed.append(o)});speedWrap.append(speed);
 const qualityWrap=el("label","video-editor-field","Export quality"),quality=el("select","video-editor-select");[["balanced","Balanced · 720p"],["saver","Data saver · 480p"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;quality.append(o)});quality.value="balanced";qualityWrap.append(quality);
 const originalWrap=el("label","video-editor-field","Original video volume"),originalVol=el("input","video-editor-number");originalVol.type="range";originalVol.min="0";originalVol.max="1";originalVol.step=".05";originalVol.value=".8";originalWrap.append(originalVol);
 const musicWrap=el("label","video-editor-field","Music volume"),musicVol=el("input","video-editor-number");musicVol.type="range";musicVol.min="0";musicVol.max="1";musicVol.step=".05";musicVol.value=".35";musicWrap.append(musicVol);
 const note=el("p","video-editor-note","Choose a soundtrack from your TIKBOOK sound library. The export mixes it with the video's original audio. Use only audio you own or have permission to use.");
 const status=el("p","video-editor-status","Set your trim points and style, then tap Apply edits and export.");
 const apply=el("button","primary-button","Apply edits and export");apply.type="button";
 const brightnessWrap=el("label","video-editor-field","Brightness"),brightness=el("input","video-editor-number");brightness.type="range";brightness.min="50";brightness.max="150";brightness.value="100";brightnessWrap.append(brightness);
 const contrastWrap=el("label","video-editor-field","Contrast"),contrast=el("input","video-editor-number");contrast.type="range";contrast.min="50";contrast.max="160";contrast.value="100";contrastWrap.append(contrast);
 const saturationWrap=el("label","video-editor-field","Saturation"),saturation=el("input","video-editor-number");saturation.type="range";saturation.min="0";saturation.max="200";saturation.value="100";saturationWrap.append(saturation);
 grid.append(startWrap,endWrap,speedWrap,filterWrap,textWrap,stickerWrap,soundWrap,originalWrap,musicWrap,qualityWrap,brightnessWrap,contrastWrap,saturationWrap);
 const cancel=el("button","video-editor-cancel","Cancel");cancel.type="button";const tabs=[["trim","Trim"],["speed","Speed"],["filter","Filters"],["adjust","Adjust"],["text","Text"],["sticker","Stickers"],["audio","Audio"],["quality","Quality"]];const fields=Array.from(grid.children);function setTool(name){tools.querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.tool===name));trimTrack.hidden=name!=="trim";fields.forEach((f,i)=>{f.hidden=!(name==="trim"?i<2:name==="speed"?i===2:name==="filter"?i===3:name==="adjust"?i>=10:name==="text"?i===4:name==="sticker"?i===5:name==="quality"?i===9:i>=6&&i<=8)})}tabs.forEach(([key,label])=>{const b=el("button","tikbook-editor-tool",label);b.type="button";b.dataset.tool=key;b.addEventListener("click",()=>setTool(key));tools.append(b)});setTool("trim");panel.append(heading,tools,grid,note,status,apply,cancel);const previewParent=video.parentElement;stage.append(video,previewOverlay);screen.append(top,stage,timeline,clipPanel,trackPanel,trimTrack,panel);document.body.append(screen);const fmt=n=>{n=Math.max(0,Number(n)||0);return String(Math.floor(n/60)).padStart(2,"0")+":"+String(Math.floor(n%60)).padStart(2,"0")};const syncTimeline=()=>{const dur=Number(video.duration)||0;timelineRange.max=String(dur||100);timelineRange.value=String(video.currentTime||0);timeLabel.textContent=fmt(video.currentTime)+" / "+fmt(dur)};video.addEventListener("timeupdate",syncTimeline);timelineRange.addEventListener("input",()=>{video.currentTime=Number(timelineRange.value)||0});play.addEventListener("click",()=>{if(video.paused){video.play().then(()=>play.textContent="Ⅱ").catch(()=>{});}else{video.pause();play.textContent="▶"}});video.addEventListener("play",()=>play.textContent="Ⅱ");video.addEventListener("pause",()=>play.textContent="▶");const exitEditor=()=>{video.pause();screen.remove();previewParent.append(video,previewOverlay,panel)};back.addEventListener("click",exitEditor);cancel.addEventListener("click",exitEditor);done.addEventListener("click",exitEditor);
 const adjustmentFilter=()=>" brightness("+brightness.value+"%) contrast("+contrast.value+"%) saturate("+saturation.value+"%)";const sync=()=>{video.style.filter=videoFilterValue(filter.value)+adjustmentFilter();previewOverlay.textContent=[...stickerLayers.map(x=>x.value),overlay.value].filter(Boolean).join("  ");previewOverlay.hidden=!previewOverlay.textContent};
 filter.addEventListener("change",sync);[brightness,contrast,saturation].forEach(x=>x.addEventListener("input",sync));overlay.addEventListener("input",syncStickerPreview);
 const syncTrim=()=>{const dur=Number(video.duration)||0;if(!dur)return;let from=Math.max(0,Math.min(dur-.2,Number(trimStart.value)||0)),to=Math.max(from+.2,Math.min(dur,Number(trimEnd.value)||dur));start.value=from.toFixed(1);end.value=to.toFixed(1);trimStart.value=String(from);trimEnd.value=String(to);const left=from/dur*100,right=to/dur*100;trimTrack.style.setProperty("--trim-start",left+"%");trimTrack.style.setProperty("--trim-end",right+"%");};
 trimStart.addEventListener("input",()=>{if(Number(trimStart.value)>Number(trimEnd.value)-.2)trimEnd.value=String(Math.min(Number(video.duration)||100,Number(trimStart.value)+.2));syncTrim();video.currentTime=Number(trimStart.value)||0;syncTimeline()});
 trimEnd.addEventListener("input",()=>{if(Number(trimEnd.value)<Number(trimStart.value)+.2)trimStart.value=String(Math.max(0,Number(trimEnd.value)-.2));syncTrim()});
 start.addEventListener("change",()=>{trimStart.value=String(Math.max(0,Number(start.value)||0));syncTrim()});
 end.addEventListener("change",()=>{trimEnd.value=String(Math.min(Number(video.duration)||100,Number(end.value)||Number(video.duration)||100));syncTrim()});
 const syncDuration=()=>{if(!Number.isFinite(video.duration)||!video.duration)return;end.value=String(Math.max(.1,video.duration));end.max=String(video.duration);start.max=String(Math.max(0,video.duration-.1));timelineRange.max=String(video.duration);trimStart.max=String(video.duration);trimEnd.max=String(video.duration);trimStart.value=String(Math.max(0,Number(start.value)||0));trimEnd.value=String(video.duration);syncTrim();status.textContent="Clip duration: "+video.duration.toFixed(1)+" seconds. Drag IN and OUT to select the exact section.";syncTimeline()};video.addEventListener("loadedmetadata",syncDuration,{once:true});if(video.readyState>=1)syncDuration();
 apply.addEventListener("click",async()=>{
  const duration=Number(video.duration),from=Math.max(0,Number(start.value)||0),to=Math.min(duration,Number(end.value)||duration);
  if(!Number.isFinite(duration)||!duration){status.textContent="Wait for the video to finish loading.";return}
  if(to<=from+.2){status.textContent="End time must be after start time.";return}
  if(to-from>60){status.textContent="For this editor, trim the clip to 60 seconds or less.";return}
  const Canvas=document.createElement("canvas"),ctx=Canvas.getContext("2d"),w=video.videoWidth||720,h=video.videoHeight||1280,maxEdge=quality.value==="saver"?854:1280,scale=Math.min(1,maxEdge/Math.max(w,h));
  Canvas.width=Math.max(2,Math.round(w*scale));Canvas.height=Math.max(2,Math.round(h*scale));
  if(!Canvas.captureStream||typeof MediaRecorder==="undefined"){status.textContent="Video export is not supported by this browser. You can still publish the original clip.";return}
  const canvasStream=Canvas.captureStream(quality.value==="saver"?24:30),capture=video.captureStream||video.mozCaptureStream;let sourceStream=null,audioContext=null,soundtrack=null;
  try{if(capture)sourceStream=capture.call(video)}catch{}
  try{
   audioContext=new (window.AudioContext||window.webkitAudioContext)();
   const mix=audioContext.createMediaStreamDestination();
   if(sourceStream&&sourceStream.getAudioTracks().length){const originalSource=audioContext.createMediaStreamSource(new MediaStream(sourceStream.getAudioTracks()));const originalGain=audioContext.createGain();originalGain.gain.value=Number(originalVol.value);originalSource.connect(originalGain).connect(mix)}
   if(sound.value){soundtrack=document.createElement("audio");soundtrack.crossOrigin="anonymous";soundtrack.preload="auto";soundtrack.src=sound.value;soundtrack.volume=1;const musicSource=audioContext.createMediaElementSource(soundtrack),musicGain=audioContext.createGain();musicGain.gain.value=Number(musicVol.value);musicSource.connect(musicGain).connect(mix)}
   mix.stream.getAudioTracks().forEach(t=>canvasStream.addTrack(t));
  }catch(err){canvasStream.getTracks().forEach(t=>t.stop());if(sourceStream)sourceStream.getTracks().forEach(t=>t.stop());if(audioContext)audioContext.close().catch(()=>{});status.textContent="Audio mixing could not start in this browser. Try Chrome or export without soundtrack.";return}
  const mime=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(t=>MediaRecorder.isTypeSupported(t))||"";
  const targetBitrate=quality.value==="saver"?550000:1100000;let recorder;try{recorder=new MediaRecorder(canvasStream,mime?{mimeType:mime,videoBitsPerSecond:targetBitrate}: {videoBitsPerSecond:targetBitrate})}catch{canvasStream.getTracks().forEach(t=>t.stop());if(sourceStream)sourceStream.getTracks().forEach(t=>t.stop());if(audioContext)audioContext.close().catch(()=>{});status.textContent="This browser cannot export the edited video. Try Chrome or publish the original.";return}
  const chunks=[];let renderedBytes=0;recorder.ondataavailable=e=>{if(e.data&&e.data.size){chunks.push(e.data);renderedBytes+=e.data.size;status.textContent="Processing video… "+(renderedBytes/1024/1024).toFixed(1)+" MB rendered"}};
  apply.disabled=true;apply.textContent="Exporting…";status.textContent="Compressing to "+(quality.value==="saver"?"480p data-saver":"720p balanced")+" quality… Keep TIKBOOK open.";
  let raf=0,stopped=false;const cleanup=()=>{cancelAnimationFrame(raf);canvasStream.getTracks().forEach(t=>t.stop());if(sourceStream)sourceStream.getTracks().forEach(t=>t.stop());if(soundtrack){soundtrack.pause();soundtrack.removeAttribute("src");soundtrack.load()}if(audioContext)audioContext.close().catch(()=>{})};
  const draw=()=>{if(stopped)return;ctx.clearRect(0,0,Canvas.width,Canvas.height);ctx.filter=videoFilterValue(filter.value)+" brightness("+brightness.value+"%) contrast("+contrast.value+"%) saturate("+saturation.value+"%)";ctx.drawImage(video,0,0,Canvas.width,Canvas.height);ctx.filter="none";const label=overlay.value.trim();drawSticker(ctx,Canvas.width,Canvas.height,video.currentTime);if(label){const progress=Math.max(0,Math.min(1,(video.currentTime-from)/.45)),remaining=Math.max(0,Math.min(1,(to-video.currentTime)/.45)),mode=textAnimation.value,exitMode=textExit.value;ctx.save();ctx.globalAlpha=(mode==="fade"?progress:1)*(exitMode==="fade"?remaining:1);const y=Canvas.height*(mode==="slide"?.86+(1-progress)*.08:exitMode==="slide"?.86-(1-remaining)*.08:.86),scale=(mode==="zoom"?.75+.25*progress:1)*(exitMode==="zoom"?.75+.25*remaining:1);ctx.translate(Canvas.width/2,y);ctx.scale(scale,scale);const size=Math.max(22,Math.round(Canvas.width*.055));ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="bold "+size+"px system-ui, sans-serif";ctx.shadowColor="rgba(0,0,0,.8)";ctx.shadowBlur=7;ctx.fillStyle="#fff";ctx.fillText(label,0,0,Canvas.width*.9);ctx.restore()}if(video.currentTime>=to||video.ended){stopped=true;try{recorder.stop()}catch{}return}raf=requestAnimationFrame(draw)};
  recorder.onstop=()=>{video.playbackRate=1;cleanup();screen.remove();const blob=new Blob(chunks,{type:recorder.mimeType||"video/webm"});if(blob.size>25*1024*1024){status.textContent="Edited file is over 25 MB. Choose Data saver · 480p or shorten the clip.";apply.disabled=false;apply.textContent="Apply edits and export";return}const out=new File([blob],"tikbook-edited-"+Date.now()+".webm",{type:blob.type});selectedMediaFile=out;document.getElementById("post-media-type").value="video";showSelectedMedia(out,true);const st=document.getElementById("upload-status");if(st)st.textContent="Edited video ready · "+(out.size/1024/1024).toFixed(1)+" MB · Publish to upload";status.textContent="Compressed video ready · "+(out.size/1024/1024).toFixed(1)+" MB";apply.disabled=false;apply.textContent="Apply edits and export";};
  try{
   if(audioContext)await audioContext.resume();
   video.currentTime=from;await new Promise(resolve=>{if(Math.abs(video.currentTime-from)<.05){resolve();return}const done=()=>resolve();video.addEventListener("seeked",done,{once:true})});
   video.playbackRate=Number(speed.value)||1;video.muted=false;if(soundtrack){soundtrack.currentTime=0;await soundtrack.play()}await video.play();recorder.start(250);draw();
  }catch(err){stopped=true;try{if(recorder.state!=="inactive")recorder.stop();else cleanup()}catch{}status.textContent="Could not play the video or soundtrack. Check the sound link and browser permissions.";apply.disabled=false;apply.textContent="Apply edits and export"}
 });
}function showSelectedMedia(file,skipEditor=false){const preview=document.getElementById("post-media-preview");if(!preview)return;preview.replaceChildren();const remove=document.getElementById("remove-post-media");if(remove){remove.hidden=false;remove.classList.add("media-preview-remove");preview.append(remove)}updateComposerPostType();if(selectedMediaPreviewUrl)URL.revokeObjectURL(selectedMediaPreviewUrl);selectedMediaPreviewUrl=URL.createObjectURL(file);const media=document.createElement(detectMediaType(file)==="video"?"video":"img");media.src=selectedMediaPreviewUrl;media.className="composer-preview-media";const details=el("small","composer-media-details",file.name+" · "+(file.size/1024/1024).toFixed(1)+" MB · Reading media details…");preview.append(details);const updateDetails=extra=>{details.textContent=file.name+" · "+(file.size/1024/1024).toFixed(1)+" MB"+(extra?" · "+extra:"")};if(media.tagName==="VIDEO"){media.controls=true;media.playsInline=true;media.muted=true;media.preload="metadata";media.addEventListener("loadedmetadata",()=>{const duration=Number.isFinite(media.duration)?Math.floor(media.duration):0,mins=Math.floor(duration/60),secs=String(duration%60).padStart(2,"0");updateDetails((media.videoWidth&&media.videoHeight?media.videoWidth+" × "+media.videoHeight+" · ":"")+mins+":"+secs+" · Video")},{once:true});media.addEventListener("error",()=>updateDetails("Video preview unavailable"),{once:true});preview.append(media);if(!skipEditor)buildVideoEditor(media,file)}else{media.alt="Selected post preview";media.addEventListener("load",()=>updateDetails(media.naturalWidth+" × "+media.naturalHeight+" · Photo"),{once:true});media.addEventListener("error",()=>updateDetails("Preview unavailable"),{once:true});preview.append(media)}const status=document.getElementById("upload-status");if(status)status.textContent="Preview ready · "+(file.size/1024/1024).toFixed(1)+" MB · Upload starts when you publish."}
function setComposerUploadProgress(percent,label){const wrap=document.getElementById("composer-upload-progress"),bar=document.getElementById("composer-upload-bar"),value=document.getElementById("composer-upload-percent"),heading=document.getElementById("composer-upload-label");if(wrap)wrap.hidden=false;if(bar)bar.style.width=Math.max(0,Math.min(100,percent))+"%";if(value)value.textContent=Math.max(0,Math.min(100,percent))+"%";if(heading)heading.textContent=label||"Uploading your media";}
function detectMediaType(file){const mime=String(file.type||"").toLowerCase(),name=String(file.name||"").toLowerCase();if(mime.startsWith("video/")||/\.(mp4|mov|webm|m4v|3gp|mkv)$/i.test(name))return "video";if(mime.startsWith("image/")||/\.(jpg|jpeg|png|gif|webp|heic|heif|avif)$/i.test(name))return "image";return ""}
async function uploadPostMedia(file){
 const status=document.getElementById("upload-status"),type=detectMediaType(file);
 if(!type)throw new Error("Choose a supported photo or video (JPG, PNG, WebP, MP4, MOV or WebM).");
 if(type==="image"&&file.size>10*1024*1024)throw new Error("Cloudinary free storage accepts images up to 10 MB. Choose a smaller photo.");if(type==="video"&&file.size>25*1024*1024)throw new Error("This video is larger than TIKBOOK's current 25 MB upload limit. Compress it or choose a shorter clip.");
 const token=getToken();if(!token)throw new Error("Your session has expired. Sign in again before uploading.");
 setComposerUploadProgress(0,"Preparing secure TIKBOOK upload");if(status)status.textContent="Preparing your "+(type==="video"?"video":"photo")+"…";
 const data=new FormData();data.append("file",file,file.name||("tikbook-media-"+Date.now()));
 const result=await new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();xhr.open("POST",API_BASE+"/api/uploads/media");xhr.timeout=300000;
  xhr.setRequestHeader("authorization","Bearer "+token);
  xhr.upload.onprogress=e=>{if(e.lengthComputable){const pct=Math.round(e.loaded/e.total*100),mb=(e.loaded/1024/1024).toFixed(1),total=(e.total/1024/1024).toFixed(1);setComposerUploadProgress(pct,"Uploading "+(type==="video"?"video":"photo"));if(status)status.textContent="Uploading "+(type==="video"?"video":"photo")+" · "+pct+"% · "+mb+" of "+total+" MB"}};
  xhr.onload=()=>{let body={};try{body=JSON.parse(xhr.responseText)}catch{}if(xhr.status>=200&&xhr.status<300&&body.ok&&body.mediaUrl)resolve(body);else reject(new Error(body.error||("TIKBOOK upload failed (HTTP "+xhr.status+"). Please try again.")))};
  xhr.onerror=()=>reject(new Error("Upload connection interrupted. Check your internet and try again."));
  xhr.ontimeout=()=>reject(new Error("Upload timed out after 5 minutes. Try a smaller video or a stronger connection."));
  xhr.onabort=()=>reject(new Error("Upload cancelled."));
  xhr.send(data);
 });
 selectedMediaUpload={file,mediaUrl:result.mediaUrl,mediaType:result.mediaType||type};
 setComposerUploadProgress(100,"Upload complete · ready to publish");if(status)status.textContent="Your "+(type==="video"?"video":"photo")+" is uploaded and ready to publish.";
 return {mediaUrl:result.mediaUrl,mediaType:result.mediaType||type,fileId:result.fileId||null};
}

const draftStoreKey=()=> "tikbook_post_drafts_"+String(currentUser?.id||currentUser?.username||"guest");
function readPostDrafts(){try{const v=JSON.parse(localStorage.getItem(draftStoreKey())||"[]");return Array.isArray(v)?v:[]}catch{return[]}}
function writePostDrafts(items){try{localStorage.setItem(draftStoreKey(),JSON.stringify(items.slice(0,25)));return true}catch{return false}}
function currentDraftData(){return {body:postText.value||"",location:document.getElementById("post-location")?.value||"",mediaUrl:document.getElementById("post-media-url")?.value||"",mediaType:document.getElementById("post-media-type")?.value||"",soundUrl:document.getElementById("post-sound")?.value||"",audience:document.getElementById("post-audience")?.value||"public",updatedAt:Date.now()}}
const draftTools=el("div","post-draft-tools"),saveDraftButton=el("button","secondary-button","Save draft"),showDraftsButton=document.getElementById("composer-drafts-link"),draftPanel=el("section","post-draft-panel");saveDraftButton.type="button";draftPanel.hidden=true;draftPanel.setAttribute("aria-label","Saved post drafts");
function paintDraftPanel(){const drafts=readPostDrafts();draftPanel.replaceChildren();draftPanel.append(el("strong","","Your drafts"));if(!drafts.length){draftPanel.append(el("p","muted","No saved drafts yet."));return}drafts.forEach(d=>{const row=el("div","post-draft-row"),info=el("div","post-draft-info"),name=el("strong","",String(d.body||"Untitled post").slice(0,72)||"Untitled post"),meta=el("small","",new Date(d.updatedAt||Date.now()).toLocaleString()),load=el("button","secondary-button","Open"),remove=el("button","remove-media-button","Delete");load.type=remove.type="button";info.append(name,meta);row.append(info,load,remove);load.addEventListener("click",()=>{postText.value=d.body||"";clearSelectedMedia();const loc=document.getElementById("post-location"),url=document.getElementById("post-media-url"),type=document.getElementById("post-media-type"),sound=document.getElementById("post-sound");if(loc)loc.value=d.location||"";if(url)url.value=d.mediaUrl||"";if(type)type.value=d.mediaType||"";if(sound)sound.value=d.soundUrl||"";const audience=document.getElementById("post-audience");if(audience)audience.value=d.audience||"public";updateComposerPostType();if(captionCounter)captionCounter.textContent=postText.value.length+" / 2,000";if(d.mediaUrl&&document.getElementById("upload-status"))document.getElementById("upload-status").textContent="Draft media link restored. Local gallery files must be selected again.";draftPanel.hidden=true;postText.focus()});remove.addEventListener("click",()=>{writePostDrafts(readPostDrafts().filter(x=>x.id!==d.id));paintDraftPanel()});draftPanel.append(row)})}
saveDraftButton.addEventListener("click",()=>{const data=currentDraftData();if(!data.body.trim()&&!data.mediaUrl&&!selectedMediaFile){draftPanel.hidden=false;paintDraftPanel();return}const items=readPostDrafts(),draft={...data,id:"draft_"+Date.now(),title:data.body.trim().slice(0,72)||"Media post"};items.unshift(draft);if(!writePostDrafts(items)){alert("Could not save this draft. Check available storage on your device.");return}saveDraftButton.textContent="Saved ✓";paintDraftPanel();});
showDraftsButton?.addEventListener("click",()=>{draftPanel.hidden=!draftPanel.hidden;paintDraftPanel()});
draftTools.append(saveDraftButton);const draftMount=form.querySelector(".dialog-foot");if(draftMount){draftMount.append(draftTools);draftMount.parentNode.insertBefore(draftPanel,draftMount)}
postText.addEventListener("input",()=>{if(!currentUser)return;const data=currentDraftData();if(!data.body.trim()&&!data.location.trim())return;const items=readPostDrafts().filter(x=>x.id!=="autosave");items.unshift({...data,id:"autosave",title:"Autosaved draft"});writePostDrafts(items)});
form.addEventListener("submit",async e=>{e.preventDefault();if(!currentUser){dialog.close();showAuth();return}const body=postText.value.trim(),location=document.getElementById("post-location")?.value.trim()||"",soundUrl=document.getElementById("post-sound")?.value||"",audience=document.getElementById("post-audience")?.value||"public";let mediaUrl=document.getElementById("post-media-url")?.value.trim()||"",mediaType=document.getElementById("post-media-type")?.value||"";if(!body&&!mediaUrl&&!selectedMediaFile){alert("Add a caption or choose a photo/video first.");return}if(selectedMediaFile&&(selectedMediaFile.size>25*1024*1024)){alert("Choose a file smaller than 25 MB.");return}const b=form.querySelector('button[type="submit"]');b.disabled=true;b.textContent="Sharing…";try{if(selectedMediaFile){const uploaded=selectedMediaUpload?.file===selectedMediaFile?selectedMediaUpload:await uploadPostMedia(selectedMediaFile);mediaUrl=uploaded.mediaUrl;mediaType=uploaded.mediaType}const status=document.getElementById("upload-status");setComposerUploadProgress(100,"Media ready · sharing with TIKBOOK");if(status)status.textContent="Sharing your moment with the TIKBOOK community…";await api("/api/posts",{method:"POST",body:JSON.stringify({body,mediaUrl,mediaType,location,soundUrl,audience})});postText.value="";writePostDrafts(readPostDrafts().filter(x=>x.id!=="autosave"));if(document.getElementById("post-location"))document.getElementById("post-location").value="";if(captionCounter)captionCounter.textContent="0 / 2,000";clearSelectedMedia();dialog.close();await renderView(currentView)}catch(x){alert(x.message);const status=document.getElementById("upload-status");if(status)status.textContent=x.message}finally{b.disabled=false;b.textContent="Share to TIKBOOK ↗"}});

const captionCounter=document.getElementById("caption-count");if(postText&&captionCounter){postText.addEventListener("input",()=>captionCounter.textContent=postText.value.length+" / 2,000");}
function el(tag,cls,txt){const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=txt;return x}
function setPage(title,subtitle){document.getElementById("page-title").textContent=title;document.getElementById("page-subtitle").textContent=subtitle;feed.classList.toggle("reels-page-feed",title==="TIKBOOK Reels")}
function postCopy(value){const p=el("p","post-copy");const bits=String(value||"").split(/(#[a-z0-9_]{2,40})/gi);bits.forEach(bit=>{if(/^#[a-z0-9_]{2,40}$/i.test(bit)){const b=el("button","hashtag-link",bit);b.addEventListener("click",()=>renderHashtag(bit.slice(1)));p.append(b)}else p.append(document.createTextNode(bit))});return p}
async function renderHashtag(tag){currentView="hashtag";setNavActive(null);setPage("#"+tag,"Posts using this hashtag.");feed.replaceChildren(el("p","muted","Loading hashtag…"));try{const d=await api("/api/hashtags/"+encodeURIComponent(tag));feed.replaceChildren();if(!d.posts.length)feed.append(el("div","card empty-feed","No public posts use this hashtag yet."));d.posts.forEach(p=>feed.append(postCard(p)))}catch(x){feed.replaceChildren(el("p","muted",x.message))}}
let storyItems=[],activeStoryIndex=0;
async function renderStories(){
 const box=document.getElementById("stories");if(!box)return;
 try{
  const d=await api("/api/stories");storyItems=d.stories||[];box.replaceChildren();
  const add=el("button","story add-story");add.type="button";
  const addRing=el("span","story-ring story-add-ring");addRing.append(el("b","","＋"));
  add.append(addRing,el("small","","Your story"));add.addEventListener("click",addStory);box.append(add);
  const seenUsers=new Set();
  storyItems.forEach((s,index)=>{
   if(seenUsers.has(s.user_id))return;seenUsers.add(s.user_id);
   const group=storyItems.map((item,i)=>({item,i})).filter(x=>x.item.user_id===s.user_id);
   const b=el("button","story");b.type="button";
   const ring=el("span","story-ring story-ring-live", ""),avatar=el("span","story-avatar");
   setAvatar(avatar,{displayName:s.display_name,avatarKey:s.avatar_key});
   ring.append(avatar);const label=el("small","",s.display_name+(group.length>1?" · "+group.length:""));
   b.append(ring,label);b.addEventListener("click",()=>openStory(s,index));box.append(b)
  });
 }catch{}
}
async function addStory(){
 if(!currentUser){showAuth();return}
 const old=document.getElementById("story-create-dialog");if(old)old.remove();
 const d=el("dialog","post-dialog story-create-dialog");d.id="story-create-dialog";
 const head=el("div","dialog-head story-create-head"),heading=el("div","story-create-heading");
 heading.append(el("small","story-create-kicker","✦ TIKBOOK STORIES · 24-HOUR MOMENTS"),el("h2","","Share a moment"));
 const close=el("button","close-dialog","×");close.type="button";close.setAttribute("aria-label","Close story creator");close.addEventListener("click",()=>d.close());head.append(heading,close);
 const form=el("form","story-create-form");form.method="dialog";
 const captionLabel=el("label","story-create-caption-label","Add a caption");captionLabel.htmlFor="story-caption-input";const caption=el("textarea","story-create-caption");caption.id="story-caption-input";caption.maxLength=500;caption.placeholder="Give your followers a little context. What are you up to?";caption.rows=3;
 const pick=el("label","story-media-picker"),pickIcon=el("span","story-picker-icon","＋"),pickCopy=el("span","story-picker-copy");
 pickCopy.append(el("strong","","Choose your story media"),el("small","","Photos or videos · Vertical 9:16 looks best · Up to 25 MB"));
 const file=el("input","");file.type="file";file.accept="image/*,video/*";pick.append(pickIcon,pickCopy,file);
 const preview=el("div","story-create-preview"),location=el("input","story-location-input");location.type="text";location.maxLength=80;location.placeholder="＋ Add a location (optional)";
 const soundLabel=el("label","story-sound-label","♫ Add a sound (optional)"),soundSelect=el("select","market-input");
 soundSelect.append(el("option","","No added sound"));soundSelect.options[0].value="";
 try{const sounds=await api("/api/sounds");(sounds.sounds||[]).forEach(x=>{const o=el("option","",x.title+" — "+x.artist);o.value=x.audio_url;soundSelect.append(o)})}catch{}
 soundLabel.append(soundSelect);
 const status=el("p","story-upload-status","Your story is yours for 24 hours. Add a photo, video or a few words to get started.");status.id="upload-status";const progress=el("div","composer-upload-progress");progress.id="composer-upload-progress";progress.hidden=true;const progressTop=el("div","composer-upload-progress-top"),progressLabel=el("strong","","Preparing your story"),progressPercent=el("span","","0%");progressLabel.id="composer-upload-label";progressPercent.id="composer-upload-percent";progressTop.append(progressLabel,progressPercent);const progressTrack=el("div","composer-upload-track"),progressBar=el("span","");progressBar.id="composer-upload-bar";progressTrack.append(progressBar);progress.append(progressTop,progressTrack);
 let selected=null,objectUrl=null;
 file.addEventListener("change",()=>{
  selected=file.files?.[0]||null;preview.replaceChildren();if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;
  if(!selected)return;
  if(!detectMediaType(selected)){status.textContent="Choose a supported photo or video.";selected=null;file.value="";return}
  if(selected.size>25*1024*1024){status.textContent="Choose a file smaller than 25 MB.";selected=null;file.value="";return}
  objectUrl=URL.createObjectURL(selected);const media=el(detectMediaType(selected)==="video"?"video":"img","story-preview-media");media.src=objectUrl;
  if(media.tagName==="VIDEO"){media.controls=true;media.muted=true;media.playsInline=true}else media.alt="Story preview";
  preview.append(media);status.textContent="Your "+(media.tagName==="VIDEO"?"video":"photo")+" is ready. Preview it, then share your story."
 });
 const publish=el("button","primary-button story-publish","Share my story ↗");publish.type="submit";
 form.append(captionLabel,caption,pick,preview,progress,location,soundLabel,status,publish);
 form.addEventListener("submit",async e=>{
  e.preventDefault();if(!caption.value.trim()&&!selected){status.textContent="Add text or choose a photo/video.";return}
  publish.disabled=true;publish.textContent="Sharing your story…";
  try{
   let mediaUrl="",mediaType="";if(selected){const uploaded=await uploadPostMedia(selected);mediaUrl=uploaded.mediaUrl;mediaType=uploaded.mediaType}
   await api("/api/stories",{method:"POST",body:JSON.stringify({body:caption.value.trim(),mediaUrl,mediaType,location:location.value.trim(),soundUrl:soundSelect.value})});
   d.close();await renderStories()
  }catch(x){status.textContent=x.message;publish.disabled=false;publish.textContent="Share my story ↗"}
 });
 d.append(head,form);document.body.append(d);d.addEventListener("close",()=>{if(objectUrl)URL.revokeObjectURL(objectUrl);d.remove()},{once:true});d.showModal()
}
function openStory(s,index){
 if(!Array.isArray(storyItems)||!storyItems.length)storyItems=[s];
 activeStoryIndex=Number.isInteger(index)?index:Math.max(0,storyItems.findIndex(x=>x.id===s.id));
 const dialog=document.getElementById("story-viewer"),box=document.getElementById("story-viewer-content");
 const head=dialog.querySelector(".dialog-head"),heading=head?.querySelector("h2");
 if(heading)heading.textContent="Stories";
 let storyTimer=null;
 function show(indexToShow){
  if(storyTimer)clearTimeout(storyTimer);
  activeStoryIndex=Math.max(0,Math.min(storyItems.length-1,indexToShow));
  const item=storyItems[activeStoryIndex];box.replaceChildren();
  const frame=el("section","story-fullscreen-frame");
  const progress=el("div","story-progress-track");
  storyItems.forEach((x,i)=>{const segment=el("span","story-progress-segment");segment.classList.toggle("complete",i<activeStoryIndex);segment.classList.toggle("current",i===activeStoryIndex);progress.append(segment)});
  const top=el("div","story-fullscreen-top"),identity=el("div","story-fullscreen-identity"),av=el("div","avatar story-viewer-avatar");
  setAvatar(av,{displayName:item.display_name,avatarKey:item.avatar_key});
  const details=el("span","story-viewer-details");details.append(el("strong","",item.display_name),el("small","",item.location?"📍 "+item.location:(item.created_at?new Date(String(item.created_at).replace(" ","T")+"Z").toLocaleString(undefined,{hour:"numeric",minute:"2-digit"}):"TIKBOOK story")));
  identity.append(av,details);
  const actions=el("div","story-fullscreen-actions"),prev=el("button","story-nav-button","‹"),next=el("button","story-nav-button","›"),close=el("button","story-close-button","×");
  prev.type=next.type=close.type="button";prev.setAttribute("aria-label","Previous story");next.setAttribute("aria-label","Next story");close.setAttribute("aria-label","Close story");
  prev.disabled=activeStoryIndex===0;next.disabled=activeStoryIndex===storyItems.length-1;
  prev.addEventListener("click",()=>show(activeStoryIndex-1));next.addEventListener("click",()=>show(activeStoryIndex+1));close.addEventListener("click",()=>dialog.close());
  actions.append(prev,next,close);top.append(identity,actions);
  const stage=el("div","story-fullscreen-stage");
  if(item.media_key){
   const media=el(item.media_type==="video"?"video":"img","story-fullscreen-media");media.src=item.media_key;
   if(item.media_type==="video"){media.controls=true;media.autoplay=true;media.playsInline=true;media.preload="metadata"}else{media.alt="Story by "+item.display_name;media.loading="eager"}
   stage.append(media)
  }else stage.classList.add("story-text-only");
  if(item.body){const caption=el("p","story-viewer-caption",item.body);stage.append(caption)}
  if(item.sound_url){const audio=el("audio","story-sound-player");audio.controls=true;audio.src=item.sound_url;audio.preload="none";stage.append(audio)}
  const footer=el("div","story-fullscreen-footer");footer.append(el("small","",String(activeStoryIndex+1)+" of "+storyItems.length+" stories"),el("small","","Stories disappear after 24 hours"));
  frame.append(progress,top,stage,footer);box.append(frame);
  const advance=()=>{if(activeStoryIndex<storyItems.length-1)show(activeStoryIndex+1);else dialog.close()};
  if(item.media_type==="video"){const video=stage.querySelector("video");if(video)video.addEventListener("ended",advance,{once:true});}
  else storyTimer=setTimeout(advance,5000);
  let touchStartX=0,touchStartY=0;
  stage.addEventListener("click",e=>{const rect=stage.getBoundingClientRect(),x=e.clientX-rect.left;if(x<rect.width*.32&&activeStoryIndex>0)show(activeStoryIndex-1);else if(x>rect.width*.68)advance()});
  stage.addEventListener("touchstart",e=>{touchStartX=e.changedTouches[0].clientX;touchStartY=e.changedTouches[0].clientY},{passive:true});
  stage.addEventListener("touchend",e=>{const dx=e.changedTouches[0].clientX-touchStartX,dy=e.changedTouches[0].clientY-touchStartY;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)){if(dx<0)advance();else if(activeStoryIndex>0)show(activeStoryIndex-1)}},{passive:true});
 }
 dialog.addEventListener("close",()=>{if(storyTimer)clearTimeout(storyTimer)},{once:true});
 show(activeStoryIndex);dialog.showModal()
}

async function renderBookmarks(){setPage("Saved posts","Posts you've bookmarked.");feed.replaceChildren(el("p","muted","Loading saved posts…"));try{const d=await api("/api/bookmarks");feed.replaceChildren();if(!d.posts.length)feed.append(el("div","card empty-feed","You haven't saved any posts yet. Use Save on a post to keep it here."));d.posts.forEach(p=>feed.append(postCard(p)))}catch(x){feed.replaceChildren(el("div","card empty-feed",x.message))}}
async function renderSounds(){setPage("Sound library","Discover and share audio links you have permission to use.");feed.replaceChildren();const wrap=el("div","sound-library"),add=el("button","primary-button","＋ Add a sound");add.addEventListener("click",async()=>{if(!currentUser){showAuth();return}const title=prompt("Sound title:");if(!title?.trim())return;const artist=prompt("Artist / creator name:",currentUser.displayName)||currentUser.displayName;const audioUrl=prompt("Direct HTTPS audio URL (use audio you own or have permission to share):");if(!audioUrl)return;try{await api("/api/sounds",{method:"POST",body:JSON.stringify({title,artist,audioUrl})});await renderSounds()}catch(x){alert(x.message)}});wrap.append(add);const list=el("div","sound-list");wrap.append(list);feed.append(wrap);try{const d=await api("/api/sounds");if(!d.sounds.length)list.append(el("div","card empty-feed","No sounds yet. Add an original sound or audio you have permission to share."));d.sounds.forEach(s=>{const card=el("div","card sound-card"),meta=el("div","sound-meta");meta.append(el("strong","",s.title),el("small","",s.artist+" · @"+s.username));const audio=el("audio","sound-player");audio.controls=true;audio.preload="none";audio.src=s.audio_url;card.append(meta,audio);list.append(card)})}catch(x){list.append(el("div","card empty-feed",x.message))}}
function getViewSessionKey(){try{let key=sessionStorage.getItem("tikbook_view_session");if(!key){key=crypto.randomUUID().replace(/-/g,"");sessionStorage.setItem("tikbook_view_session",key)}return key}catch{return "session_"+Math.random().toString(36).slice(2)+Date.now().toString(36)}}
async function recordVideoView(postId,watchSeconds,video){if(!video||video.dataset.viewRecorded==="1")return;video.dataset.viewRecorded="1";try{const d=await api("/api/posts/"+encodeURIComponent(postId)+"/view",{method:"POST",body:JSON.stringify({viewerKey:getViewSessionKey(),watchSeconds})});const count=video.closest(".post-card-modern")?.querySelector(".view-total")||video.closest(".reel-card")?.querySelector(".view-total");if(count)count.textContent=Number(d.viewCount||0).toLocaleString()+" views"}catch{video.dataset.viewRecorded="0"}}
let activeFeedVideo=null;
function unifyPost(raw){
 const comments=Array.isArray(raw.comments)?raw.comments.slice():[];
 const post={id:raw.id,author:raw.display_name||raw.author||"",handle:raw.username||raw.handle||"",avatar:raw.avatar_key||raw.avatar||"",mediaUrl:raw.media_key||raw.mediaUrl||"",caption:raw.body||raw.caption||"",likesCount:Number(raw.like_count??raw.likesCount??0),isLiked:Boolean(raw.liked??raw.isLiked),comments,sharesCount:Number(raw.share_count??raw.sharesCount??0),savesCount:Number(raw.save_count??raw.savesCount??0),createdAt:raw.created_at||raw.createdAt||""};
 const aliases={display_name:"author",username:"handle",avatar_key:"avatar",media_key:"mediaUrl",body:"caption",like_count:"likesCount",liked:"isLiked",created_at:"createdAt",save_count:"savesCount",share_count:"sharesCount"};
 return new Proxy(post,{get(target,key){if(key==="comment_count")return Math.max(target.comments.length,Number(raw.comment_count||0));if(key in aliases)return target[aliases[key]];if(key in target)return target[key];return raw[key]},set(target,key,value){if(key==="comment_count"){raw.comment_count=Number(value)||0;return true}if(key in aliases){target[aliases[key]]=value;return true}if(key in target){target[key]=value;return true}raw[key]=value;return true}});
}
function postCard(raw){
 const p=unifyPost(raw);
 const a=el("article","post card post-card-modern");a.dataset.postId=p.id;
 const h=el("div","post-head"),av=el("div","avatar avatar-me");setAvatar(av,{displayName:p.display_name,avatarKey:p.avatar_key});
 const author=el("div","post-author"),who=el("button","creator-link",p.display_name+(p.is_verified?" ✓":""));if(p.is_founder)author.append(el("span","founder-badge","✦ TIKBOOK FOUNDER"));who.addEventListener("click",()=>openCreator(p.username));
 author.append(who,el("small","","@"+p.username+" · "+new Date((p.created_at||"").replace(" ","T")+"Z").toLocaleString()));
 const creatorFollow=el("button","post-follow-button",p.followed?"Following":"Follow");creatorFollow.type="button";creatorFollow.hidden=Boolean(currentUser&&String(currentUser.id)===String(p.user_id));creatorFollow.setAttribute("aria-label","Follow @"+p.username);creatorFollow.addEventListener("click",async()=>{if(!currentUser){showAuth();return}creatorFollow.disabled=true;try{const result=await api("/api/users/"+encodeURIComponent(p.user_id)+"/follow",{method:"POST",body:"{}"});p.followed=Boolean(result.following);creatorFollow.textContent=p.followed?"Following":"Follow";creatorFollow.classList.toggle("is-following",p.followed)}catch(err){alert(err.message)}finally{creatorFollow.disabled=false}});
 h.append(av,author,creatorFollow);a.append(h);
  const isOfficialDemo=String(p.username||"").toLowerCase()==="tikbookstudio";
 const caption=p.body?postCopy(p.body):null;
 if(p.media_key&&p.media_type==="video"){
  const stage=el("div","post-video-stage"),cover=el("div","post-video-cover");
  const fallbackTitle=el("strong","post-video-fallback-title",(p.body||"Watch this video").slice(0,110));
  const fallbackPlay=el("span","post-video-fallback-play","▶");cover.append(fallbackPlay,fallbackTitle);stage.append(cover);
  const m=el("video","post-media post-video-player");m.src=p.media_key;m.muted=true;m.playsInline=true;m.preload="metadata";m.controls=false;m.loop=true;m.setAttribute("aria-label",p.body||"TIKBOOK video");
  const poster=p.thumbnail_url||p.poster_url||p.thumbnail||p.cover_url||p.poster;if(poster&&(String(poster).startsWith("https://")||String(poster).startsWith("http://")))m.poster=poster;
  m.addEventListener("loadeddata",()=>{m.classList.add("has-video-frame");cover.classList.add("has-video-frame");try{if(!poster&&m.videoWidth&&m.videoHeight){const canvas=document.createElement("canvas");canvas.width=Math.min(480,m.videoWidth);canvas.height=Math.round(canvas.width*m.videoHeight/m.videoWidth);const ctx=canvas.getContext("2d");ctx.drawImage(m,0,0,canvas.width,canvas.height);m.poster=canvas.toDataURL("image/jpeg",.72)}}catch(_){}});
  const play=el("button","post-video-play","▶");play.type="button";play.setAttribute("aria-label","Play or pause video");
  const meta=el("div","post-video-meta"),views=el("span","post-video-views","◉ "+Number(p.view_count||0).toLocaleString()+" views"),duration=el("span","post-video-duration","Video");meta.append(views,duration);
  m.addEventListener("loadedmetadata",()=>{const sec=Math.max(0,Math.floor(m.duration||0));duration.textContent=Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0")});
  const sound=el("button","post-video-sound","♪");sound.type="button";sound.setAttribute("aria-label","Turn sound on");
  sound.addEventListener("click",e=>{e.stopPropagation();m.muted=!m.muted;sound.textContent=m.muted?"♪":"♫";sound.classList.toggle("is-on",!m.muted);sound.setAttribute("aria-label",m.muted?"Turn sound on":"Mute video")});
  const togglePlayback=()=>{if(m.paused){m.play().then(()=>{play.textContent="Ⅱ"}).catch(()=>{});}else{m.pause();play.textContent="▶"}};
  play.addEventListener("click",e=>{e.stopPropagation();togglePlayback()});m.addEventListener("click",togglePlayback);m.addEventListener("play",()=>play.textContent="Ⅱ");m.addEventListener("pause",()=>play.textContent="▶");
  m.addEventListener("timeupdate",()=>{if(m.currentTime>=5)recordVideoView(p.id,Math.floor(m.currentTime),m)});
  stage.append(m,play,meta,sound);
  if(p.sound_name||p.sound_url){const music=el("span","post-video-music","♫ "+(p.sound_name||"Original sound"));stage.append(music)}
  a.append(stage);
  if("IntersectionObserver" in window){
   const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting&&entry.intersectionRatio>=.62){if(activeFeedVideo&&activeFeedVideo!==m){activeFeedVideo.pause();activeFeedVideo.muted=true}activeFeedVideo=m;m.play().then(()=>{play.textContent="Ⅱ"}).catch(()=>{})}else if(entry.intersectionRatio<.2){m.pause();play.textContent="▶";if(activeFeedVideo===m)activeFeedVideo=null}}),{threshold:[0,.2,.62],rootMargin:"420px 0px"});
   observer.observe(stage);stage._videoObserver=observer;
  }
  if(p.sound_url){const soundTrack=el("audio","post-attached-sound");soundTrack.src=p.sound_url;soundTrack.preload="none";stage.append(soundTrack)}
 }else if(p.media_key&&p.media_type==="image"){
  const stage=el("div","post-photo-stage"),m=el("img","post-media");m.src=p.media_key;m.alt=p.body||"Photo post";m.loading="lazy";m.decoding="async";stage.append(m);a.append(stage);
 }else{
  const textCard=el("div","post-text-cover");textCard.append(el("span","post-text-cover-mark","TIKBOOK"),el("strong","",p.body||"A moment worth sharing"));a.append(textCard)
 }
 if(caption)a.append(caption);
 const stats=el("div","post-stats post-stats-modern"),count=el("strong","like-total","♥ "+Number(p.like_count||0).toLocaleString()),commentCount=el("button","comment-count","▢ "+Number(p.comment_count||0).toLocaleString());
  count.setAttribute("aria-label",Number(p.like_count||0).toLocaleString()+" likes");commentCount.type="button";commentCount.setAttribute("aria-label",Number(p.comment_count||0).toLocaleString()+" comments");
  const viewCount=el("span","view-total","◉ "+Number(p.view_count||0).toLocaleString());viewCount.setAttribute("aria-label",Number(p.view_count||0).toLocaleString()+" views");stats.append(count,commentCount,viewCount);if(p.location)a.append(el("small","post-location-label","⌖ "+p.location));a.append(stats);
  
  const actions=el("div","post-actions post-actions-modern"),like=el("button","like-button big-like",p.liked?"♥":"♡"),comment=el("button","comment-button big-action","▢"),share=el("button","share-button big-action","↗"),bookmark=el("button","bookmark-button big-action",p.bookmarked?"▣":"▱"),repost=el("button","repost-button big-action",p.reposted?"✓":"⟳");like.append(el("span","action-count",Number(p.like_count||0).toLocaleString()));comment.append(el("span","action-count",Number(p.comment_count||0).toLocaleString()));
  [[like,p.liked?"Unlike":"Like"],[comment,"Comment"],[share,"Share"],[bookmark,p.bookmarked?"Remove saved post":"Save post"],[repost,p.reposted?"Undo repost":"Repost"]].forEach(([b,label])=>{b.type="button";b.title=label;b.setAttribute("aria-label",label)});
  if(p.liked)like.classList.add("liked");if(p.bookmarked)bookmark.classList.add("saved");if(p.reposted)repost.classList.add("reposted");
  const options=el("button","post-options-button","⋯");options.type="button";options.title="More options";options.setAttribute("aria-label","More post options");options.addEventListener("click",()=>{const menu=el("dialog","post-dialog post-options-dialog"),head=el("div","dialog-head");head.append(el("h2","","Post options"));const close=el("button","close-dialog","×");close.onclick=()=>menu.close();head.append(close);const copy=el("button","profile-menu-option","Copy post link");copy.onclick=async()=>{const url=location.origin+"/?post="+encodeURIComponent(p.id);try{await navigator.clipboard.writeText(url);copy.textContent="Link copied"}catch{prompt("Copy post link:",url)}};const report=el("button","profile-menu-option","Report post");report.onclick=()=>{menu.close();showReportDialog("post",p.id)};menu.append(head,copy,report);document.body.append(menu);menu.addEventListener("close",()=>menu.remove(),{once:true});menu.showModal()});actions.append(like,comment,share,bookmark,repost,options);a.append(actions);
  const panel=el("section","comments-panel");panel.hidden=true;const panelHead=el("div","comments-panel-head");panelHead.append(el("strong","","Comments"),el("button","comments-close","×"));const commentList=el("div","comments-list"),commentForm=el("form","comment-compose"),commentInput=el("input","", ""),send=el("button","primary-button","Send");commentInput.placeholder="Add a comment…";commentInput.maxLength=1000;commentForm.append(commentInput,send);panel.append(panelHead,commentList,commentForm);a.append(panel);
  panel.querySelector(".comments-close").addEventListener("click",()=>panel.hidden=true);
  async function openComments(){panel.hidden=false;commentList.replaceChildren(el("small","muted","Loading comments…"));try{const d=await api("/api/posts/"+p.id+"/comments");p.comments=Array.isArray(d.comments)?d.comments.slice():[];p.comment_count=p.comments.length;commentList.replaceChildren();if(!d.comments.length)commentList.append(el("p","muted","Be the first to comment."));d.comments.forEach(c=>{const row=el("div","comment-row"),meta=el("div","comment-meta");meta.append(el("strong","",c.display_name||c.username),el("small","","@"+c.username));row.append(meta,el("p","",c.body));commentList.append(row)})}catch(x){commentList.replaceChildren(el("small","muted",x.message))}}
  comment.addEventListener("click",()=>{if(!currentUser){showAuth();return}openComments();commentInput.focus()});commentCount.addEventListener("click",openComments);
  commentForm.addEventListener("submit",async e=>{e.preventDefault();if(!currentUser){showAuth();return}const value=commentInput.value.trim();if(!value)return;send.disabled=true;try{const created=await api("/api/posts/"+p.id+"/comments",{method:"POST",body:JSON.stringify({body:value})});commentInput.value="";p.comments.push(created.comment||{body:value,display_name:currentUser.displayName||currentUser.username,username:currentUser.username,created_at:new Date().toISOString()});p.comment_count=p.comments.length;const reelCommentCount=actions.querySelector(".comment-button .reel-reaction-label");if(reelCommentCount)reelCommentCount.textContent=Number(p.comment_count).toLocaleString();commentCount.textContent="▢ "+Number(p.comment_count).toLocaleString();comment.querySelector(".action-count").textContent=Number(p.comment_count).toLocaleString();commentCount.setAttribute("aria-label",Number(p.comment_count).toLocaleString()+" comments");await openComments()}catch(x){alert(x.message)}finally{send.disabled=false}});
  like.addEventListener("click",async()=>{if(!currentUser){showAuth();return}like.disabled=true;try{const d=await api("/api/posts/"+p.id+"/like",{method:"POST",body:"{}"});p.liked=d.liked;p.like_count=d.likeCount;if(like.querySelector(".reel-reaction-label"))like.querySelector(".reel-reaction-label").textContent=Number(p.like_count).toLocaleString();else like.firstChild.nodeValue=p.liked?"♥":"♡";like.querySelector(".action-count").textContent=Number(p.like_count).toLocaleString();like.title=p.liked?"Unlike":"Like";like.setAttribute("aria-label",like.title);like.classList.toggle("liked",p.liked);count.textContent="♥ "+Number(p.like_count).toLocaleString();count.setAttribute("aria-label",Number(p.like_count).toLocaleString()+" likes")}catch(x){alert(x.message)}finally{like.disabled=false}});
  share.addEventListener("click",()=>{const url=location.origin+"/?post="+encodeURIComponent(p.id),dlg=el("dialog","dialog share-center-dialog"),head=el("div","dialog-head"),title=el("h2","","Share post"),close=el("button","close-dialog","×");close.type="button";close.onclick=()=>dlg.close();head.append(title,close);const preview=el("div","share-center-preview");preview.append(el("strong","","Share this post"),el("p","muted",(p.body||"A post on TIKBOOK").slice(0,140)));const actions=el("div","share-center-actions");const makeAction=(label,detail,fn)=>{const b=el("button","share-center-option"),t=el("strong","",label),d=el("small","muted",detail);b.type="button";b.append(t,d);b.addEventListener("click",async()=>{b.disabled=true;try{await fn();b.querySelector("small").textContent="Done"}catch(e){b.querySelector("small").textContent=e.message||"Could not complete"}finally{b.disabled=false}});actions.append(b)};makeAction("Share with…","Open your phone's share menu",async()=>{if(!navigator.share)throw new Error("Phone sharing is unavailable");await navigator.share({title:"Post by "+(p.display_name||p.username),text:p.body||"See this post on TIKBOOK",url})});makeAction("Copy post link","Copy a direct link to this post",async()=>{if(!navigator.clipboard?.writeText)throw new Error("Clipboard unavailable");await navigator.clipboard.writeText(url)});makeAction("Copy caption and link","Copy the post text with its link",async()=>{if(!navigator.clipboard?.writeText)throw new Error("Clipboard unavailable");await navigator.clipboard.writeText((p.body||"See this post on TIKBOOK")+"\\n"+url)});dlg.append(head,preview,actions);document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});dlg.showModal()});
  bookmark.addEventListener("click",async()=>{if(!currentUser){showAuth();return}bookmark.disabled=true;try{const d=await api("/api/posts/"+p.id+"/bookmark",{method:"POST",body:"{}"});p.bookmarked=d.bookmarked;p.save_count=Number(d.saveCount??p.save_count??0);const reelSaveCount=bookmark.querySelector(".reel-reaction-label");if(reelSaveCount)reelSaveCount.textContent=Number(p.save_count).toLocaleString();bookmark.textContent=p.bookmarked?"▣":"▱";bookmark.title=p.bookmarked?"Remove saved post":"Save post";bookmark.setAttribute("aria-label",bookmark.title);bookmark.classList.toggle("saved",p.bookmarked)}catch(x){alert(x.message)}finally{bookmark.disabled=false}});
  repost.addEventListener("click",async()=>{if(!currentUser){showAuth();return}repost.disabled=true;try{const d=await api("/api/posts/"+p.id+"/repost",{method:"POST",body:"{}"});p.reposted=d.reposted;repost.textContent=p.reposted?"✓":"⟳";repost.title=p.reposted?"Undo repost":"Repost";repost.setAttribute("aria-label",repost.title);repost.classList.toggle("reposted",p.reposted)}catch(x){alert(x.message)}finally{repost.disabled=false}});
  return a
}
async function renderPosts(endpoint){if(activeFeedVideo){activeFeedVideo.pause();activeFeedVideo=null}feed.classList.toggle("tiktok-home-feed",endpoint.includes("/api/feed"));feed.replaceChildren(el("p","muted","Loading posts…"));try{const d=await api(endpoint);feed.replaceChildren();if(["/api/feed?mode=for-you","/api/feed?mode=following"].includes(endpoint)){try{const noticeData=await api("/api/announcements");(noticeData.announcements||[]).forEach(item=>{const notice=el("section","card tikbook-announcement");notice.append(el("span","founder-kicker","TIKBOOK ANNOUNCEMENT"),el("h3","",item.title),el("p","",item.body),el("small","muted","Official community update"));feed.append(notice)})}catch(_){}}const items=(d.posts||[]).slice();if(endpoint==="/api/feed?mode=for-you"||endpoint==="/api/feed?mode=following"){const stamp=value=>{if(!value)return 0;const raw=String(value).trim().replace(" ","T");const normalized=/([zZ]|[+-]\d{2}:?\d{2})$/.test(raw)?raw:raw+"Z";const time=Date.parse(normalized);return Number.isFinite(time)?time:0};items.sort((a,b)=>stamp(b.created_at)-stamp(a.created_at))}if(!items.length){feed.append(el("div","card empty-feed","No posts here yet. Be the first to share something."));return}items.forEach(p=>{const card=postCard(p);if(p.media_key){card.classList.add("tiktok-media-post");card.classList.add(p.media_type==="video"?"tiktok-video-post":"tiktok-photo-post")}feed.append(card)})}catch(x){feed.replaceChildren(el("div","card empty-feed",x.message))}}
async function openCreator(username){
 if(currentView!=="creator")viewHistory.push(currentView);
 currentView="creator";setNavActive(null);setPage("Creator profile","Discover and follow creators on TIKBOOK.");
 feed.replaceChildren(el("p","muted","Loading creator profile…"));
 try{
  const d=await api("/api/users/"+encodeURIComponent(username)),p=d.profile;
  if(!p)throw new Error("This creator profile could not be found.");
  const wrap=el("section","public-creator-profile"),cover=el("div","public-creator-cover");
  if(p.cover_url&&/^https?:\/\//i.test(p.cover_url))cover.style.backgroundImage="linear-gradient(180deg,#00000008,#00000035),url("+JSON.stringify(p.cover_url)+")";
  wrap.append(cover);
  const identity=el("section","public-creator-identity"),avatar=el("div","avatar avatar-me public-creator-avatar");
  setAvatar(avatar,{displayName:p.display_name,avatarKey:p.avatar_key});
  const name=el("h2","public-creator-name",p.display_name||p.username);
  if(p.is_verified){const badge=el("span","creator-verified-badge","✓");badge.title="Verified creator";badge.setAttribute("aria-label","Verified creator");name.append(badge)}
  const handle=el("p","public-creator-handle","@"+p.username);
  const stats=el("div","public-creator-stats");
  [["posts",p.post_count||0,"Posts"],["followers",p.followers||0,"Followers"],["following",p.following||0,"Following"]].forEach(([kind,value,label])=>{const s=el("button","public-creator-stat public-creator-stat-button");s.type="button";s.append(el("strong","",Number(value).toLocaleString()),el("small","",label));if(kind==="posts"){s.disabled=true;s.title="Published posts"}else s.addEventListener("click",()=>openProfileConnections(p,kind));stats.append(s)});
  const actions=el("div","public-creator-actions");
  const isSelf=Boolean(currentUser&&String(currentUser.username).toLowerCase()===String(p.username).toLowerCase());
  const follow=el("button",p.followed?"public-follow-button is-following":"public-follow-button",p.followed?"Following":p.requested?"Cancel request":"Follow");
  follow.type="button";follow.disabled=isSelf;
  const refreshFollow=state=>{follow.textContent=state==="following"?"Following":state==="requested"?"Requested · Cancel":"Follow";follow.classList.toggle("is-following",state!=="none");follow.setAttribute("aria-pressed",String(state==="following"))};
  refreshFollow(p.followed?"following":p.requested?"requested":"none");
  follow.addEventListener("click",async()=>{
   if(!currentUser){showAuth();return}
   follow.disabled=true;
   try{const x=await api("/api/users/"+encodeURIComponent(p.id)+"/follow",{method:"POST",body:"{}"});p.followed=Boolean(x.following);p.requested=Boolean(x.requested);p.followers=Number(x.followerCount??p.followers);stats.children[1].querySelector("strong").textContent=p.followers.toLocaleString();refreshFollow(p.followed?"following":p.requested?"requested":"none")}
   catch(err){alert(err.message)}
   finally{follow.disabled=isSelf}
  });
  if(!isSelf)actions.append(follow);
  if(!isSelf){
   const message=el("button","public-profile-secondary","✉ Message");message.type="button";message.addEventListener("click",()=>{if(!currentUser){showAuth();return}renderConversation(p.username)});actions.append(message);
   const more=el("button","public-profile-more","⋯");more.type="button";more.setAttribute("aria-label","More profile actions");
   more.addEventListener("click",()=>{const menu=el("dialog","post-dialog post-options-dialog"),head=el("div","dialog-head");head.append(el("h2","","Profile options"));const close=el("button","close-dialog","×");close.onclick=()=>menu.close();head.append(close);const report=el("button","profile-menu-option","Report account");report.onclick=()=>{menu.close();showReportDialog("user",p.id)};const block=el("button","profile-menu-option","Block account");block.onclick=async()=>{menu.close();if(!confirm("Block @"+p.username+"? They will no longer be able to follow or message you, and both accounts will be unfollowed."))return;block.disabled=true;try{await api("/api/users/"+encodeURIComponent(p.id)+"/block",{method:"POST",body:"{}"});await renderView("home")}catch(err){alert(err.message);block.disabled=false}};menu.append(head,report,block);document.body.append(menu);menu.addEventListener("close",()=>menu.remove(),{once:true});menu.showModal()});
   actions.append(more);
  }
  identity.append(avatar,name,handle,stats);
  if(p.creator_category)identity.append(el("span","public-creator-category",p.creator_category));
  identity.append(actions);
  const bio=el("p","public-creator-bio",p.bio||"This creator hasn't added a bio yet.");identity.append(bio);
  const socials=el("div","public-creator-links");
  [["website_url","Website","↗"],["instagram_url","Instagram","◎"],["tiktok_url","TikTok","♪"],["youtube_url","YouTube","▶"]].forEach(([key,label,icon])=>{const raw=p[key];if(!raw)return;try{const url=new URL(raw);if(!["https:","http:"].includes(url.protocol))return;const a=el("a","public-creator-link",icon+" "+label);a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";socials.append(a)}catch{}});
  if(socials.children.length)identity.append(socials);
  wrap.append(identity);
  const posts=d.posts||[],videos=posts.filter(x=>x.media_type==="video"),photos=posts.filter(x=>x.media_type==="image"),tabs=el("div","public-creator-tabs"),grid=el("div","public-creator-grid");
  const datasets=[["posts","▦","Posts",posts],["videos","▶","Videos",videos],["photos","▧","Photos",photos]];
  const openCreatorVideoViewer=(creatorVideos,postId,profile)=>{
   const ordered=creatorVideos.slice().sort((a,b)=>Number(!!b.is_pinned)-Number(!!a.is_pinned)),initial=Math.max(0,ordered.findIndex(item=>String(item.id)===String(postId)));
   const dlg=el("dialog","tiktok-creator-video-viewer"),head=el("div","tiktok-creator-viewer-head"),back=el("button","market-button","‹ Back to profile"),close=el("button","close-dialog","×"),scroller=el("div","tiktok-creator-video-scroll");
   back.type=close.type="button";back.addEventListener("click",()=>dlg.close());close.setAttribute("aria-label","Close creator videos");close.addEventListener("click",()=>dlg.close());head.append(back,el("strong","","@"+profile.username+" · Videos"),close);
   ordered.forEach((item,index)=>{const section=el("section","tiktok-creator-video-item");section.dataset.videoIndex=String(index);const card=postCard({...item,display_name:profile.display_name,username:profile.username,avatar_key:profile.avatar_key,is_verified:profile.is_verified});card.classList.add("tiktok-creator-video-card");const v=card.querySelector("video.post-media");if(v){v.controls=true;v.playsInline=true;v.preload=index===initial?"auto":"metadata";v.loop=true}section.append(card);scroller.append(section)});
   dlg.append(head,scroller);document.body.append(dlg);
   const sync=()=>{const sections=[...scroller.querySelectorAll(".tiktok-creator-video-item")],bounds=scroller.getBoundingClientRect();let active=null,best=0;sections.forEach(section=>{const r=section.getBoundingClientRect(),fraction=Math.max(0,Math.min(r.bottom,bounds.bottom)-Math.max(r.top,bounds.top))/Math.max(1,Math.min(r.height,scroller.clientHeight));if(fraction>best){best=fraction;active=section}});sections.forEach(section=>{const v=section.querySelector("video");if(v){if(section===active&&best>=.65)v.play().catch(()=>{});else v.pause()}})};
   const observer="IntersectionObserver" in window?new IntersectionObserver(sync,{root:scroller,threshold:[0,.25,.5,.65,.85,1]}):null;scroller.querySelectorAll(".tiktok-creator-video-item").forEach(section=>observer?.observe(section));scroller.addEventListener("scroll",sync,{passive:true});
   dlg.addEventListener("close",()=>{observer?.disconnect();scroller.querySelectorAll("video").forEach(v=>v.pause());dlg.remove()},{once:true});dlg.addEventListener("cancel",event=>{event.preventDefault();dlg.close()});dlg.showModal();requestAnimationFrame(()=>{scroller.querySelector('[data-video-index="'+initial+'"]')?.scrollIntoView({block:"start"});sync()});
  };
  const showTab=key=>{
   tabs.querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.publicTab===key));
   grid.replaceChildren();
   const selected=datasets.find(x=>x[0]===key)?.[3]||[];
   if(!selected.length){const empty=el("div","public-creator-empty");empty.append(el("span","","▦"),el("strong","",key==="videos"?"No videos yet":key==="photos"?"No photos yet":"No posts yet"),el("small","",key==="videos"?"This creator hasn't shared any videos.":key==="photos"?"This creator hasn't shared any photos.":"This creator hasn't shared any public posts yet."));grid.append(empty);return}
   selected.forEach(post=>{
    const tile=el("button","public-creator-tile");tile.type="button";
    if(post.media_key&&post.media_type==="video"){const media=el("video","public-creator-tile-media");media.src=post.media_key;media.muted=true;media.playsInline=true;media.preload="metadata";tile.append(media);tile.append(el("span","public-creator-tile-kind","▶ Video"))}
    else if(post.media_key){const media=el("img","public-creator-tile-media");media.src=post.media_key;media.alt="Creator post";media.loading="lazy";media.decoding="async";tile.append(media)}
    else tile.append(el("span","public-creator-tile-text",(post.body||"Creator post").slice(0,130)));
    tile.addEventListener("click",()=>{if(post.media_type==="video"){openCreatorVideoViewer(videos,post.id,p);return}const dlg=el("dialog","post-dialog tiktok-post-dialog"),head=el("div","dialog-head"),close=el("button","close-dialog","×");close.type="button";head.append(el("strong","","Post by @"+p.username),close);close.addEventListener("click",()=>dlg.close());dlg.append(head,postCard({...post,display_name:p.display_name,username:p.username,avatar_key:p.avatar_key,is_verified:p.is_verified}));document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});dlg.showModal()});
    grid.append(tile)
   })
  };
  datasets.forEach(([key,icon,label])=>{const b=el("button","public-creator-tab");b.type="button";b.dataset.publicTab=key;b.append(el("span","",icon),el("small","",label));b.addEventListener("click",()=>showTab(key));tabs.append(b)});
  wrap.append(tabs,grid);feed.replaceChildren(wrap);showTab("posts");
 }catch(err){feed.replaceChildren(el("div","card empty-feed",err.message));const retry=el("button","primary-button","Try again");retry.addEventListener("click",()=>openCreator(username));feed.append(retry)}
}
async function renderBlockedAccounts(){
 if(!currentUser){showAuth();return}
 setPage("Blocked accounts","Only you can see this list. Unblock an account whenever you choose.");
 feed.replaceChildren(el("p","muted","Loading blocked accounts…"));
 try{
  const d=await api("/api/blocks"),wrap=el("div","settings-wrap");
  const back=el("button","settings-back","‹ Back to settings");back.addEventListener("click",()=>renderView("settings"));wrap.append(back);
  if(!(d.blocked||[]).length)wrap.append(el("div","card empty-feed","You haven't blocked any accounts."));
  (d.blocked||[]).forEach(p=>{
   const row=el("div","card settings-row"),info=el("div","settings-info"),avatar=el("div","avatar avatar-me");
   setAvatar(avatar,{displayName:p.display_name,avatarKey:p.avatar_key});
   info.append(el("strong","",p.display_name),el("small","","@"+p.username));
   const unblock=el("button","settings-action","Unblock");
   unblock.addEventListener("click",async()=>{unblock.disabled=true;try{await api("/api/users/"+encodeURIComponent(p.id)+"/block",{method:"DELETE"});row.remove();if(!wrap.querySelector(".settings-row"))wrap.append(el("div","card empty-feed","Your blocked list is empty."))}catch(x){alert(x.message);unblock.disabled=false}});
   row.append(avatar,info,unblock);wrap.append(row);
  });
  feed.replaceChildren(wrap);
 }catch(x){feed.replaceChildren(el("div","card empty-feed",x.message))}
}
async function renderDiscover(){
 setPage("Discover","Find creators, explore trending topics and discover popular posts.");
 feed.replaceChildren();
 const wrap=el("div","discover-wrap discover-hub"),hero=el("section","discover-hero discover-hero-pro");
 const eyebrow=el("p","discover-eyebrow","TIKBOOK · DISCOVER"),title=el("h2","","Your next favourite creator is here."),sub=el("p","","Explore fresh ideas, people and moments from across TIKBOOK.");
 hero.append(eyebrow,title,sub);
 const searchWrap=el("div","discover-search-wrap"),searchIcon=el("span","discover-search-icon","⌕"),search=el("input","discover-input");
 search.type="search";search.setAttribute("aria-label","Search creators and posts");search.placeholder="Search creators, posts or hashtags…";search.value=document.getElementById("search").value;
 const clear=el("button","discover-clear","×");clear.type="button";clear.setAttribute("aria-label","Clear search");clear.hidden=!search.value;clear.addEventListener("click",()=>{search.value="";document.getElementById("search").value="";clear.hidden=true;search.focus();run()});
 searchWrap.append(searchIcon,search,clear);
 const suggestions=el("div","discover-suggestions");suggestions.hidden=true;
 let trendingItems=[];
 function paintSuggestions(){const q=search.value.trim().toLowerCase().replace(/^#/,"");suggestions.replaceChildren();const matches=trendingItems.filter(x=>!q||x.tag.toLowerCase().includes(q)).slice(0,6);if(!matches.length){suggestions.hidden=true;return}suggestions.append(el("p","discover-suggestions-label",q?"Matching hashtags":"Trending searches"));matches.forEach(x=>{const b=el("button","discover-suggestion");b.type="button";b.append(el("span","discover-suggestion-hash","#"),el("strong","",x.tag),el("small","",Number(x.post_count||0).toLocaleString()+" posts"));b.addEventListener("click",()=>{search.value="#"+x.tag;document.getElementById("search").value=search.value;suggestions.hidden=true;renderHashtag(x.tag)});suggestions.append(b)});suggestions.hidden=false}
 search.addEventListener("focus",paintSuggestions);search.addEventListener("blur",()=>setTimeout(()=>{suggestions.hidden=true},160));
 const trendPanel=el("section","discover-trend-panel"),trendHead=el("div","discover-section-heading");
 trendHead.append(el("h2","","Trending topics"),el("span","","POPULAR NOW"));
 const tags=el("div","discover-tags");
 trendPanel.append(trendHead,tags);
 const results=el("div","discover-results");
 wrap.append(hero,searchWrap,suggestions,trendPanel,results);feed.append(wrap);
 try{
  const t=await api("/api/hashtags/trending");trendingItems=t.hashtags||[];
  if((t.hashtags||[]).length){(t.hashtags||[]).slice(0,12).forEach((x,i)=>{
   const b=el("button","discover-tag");b.append(el("span","discover-tag-rank",String(i+1).padStart(2,"0")),el("span","discover-tag-copy", "#"+x.tag),el("small","discover-tag-count",Number(x.post_count||0).toLocaleString()+" posts"));
   b.addEventListener("click",()=>renderHashtag(x.tag));tags.append(b)
  })}else{trendPanel.hidden=true}
 }catch{trendPanel.hidden=true}
 let timer=0,requestNo=0;
 async function run(){
  const q=search.value.trim();clear.hidden=!q;document.getElementById("search").value=q;
  const thisRequest=++requestNo;
  results.replaceChildren(el("p","muted discover-loading","Finding creators and posts…"));
  try{
   const apiQuery=q.startsWith("#")?q.slice(1):q;const d=await api("/api/discover?q="+encodeURIComponent(apiQuery));
   if(thisRequest!==requestNo)return;
   results.replaceChildren();
   const creators=d.creators||[],posts=d.posts||[];
   const creatorSection=el("section","discover-result-section"),heading=el("div","discover-section-heading");
   heading.append(el("h2","",q?"Creator matches":"Creators to explore"),el("span","",creators.length+" creators"));
   creatorSection.append(heading);
   if(creators.length){
    const grid=el("div","discover-creator-grid");
    creators.forEach(p=>{
     const card=el("article","discover-creator-card discover-creator-card-pro"),top=el("div","discover-creator-card-top");
     const avatar=el("div","avatar avatar-me discover-avatar");setAvatar(avatar,{displayName:p.display_name,avatarKey:p.avatar_key});
     const meta=el("div","discover-creator-meta"),name=el("strong","",p.display_name||p.username);
     if(p.is_verified)name.append(el("span","creator-verified-badge","✓"));
     meta.append(name,el("small","","@"+p.username),el("small","discover-follower-count",Number(p.follower_count||0).toLocaleString()+" followers"));
     top.append(avatar,meta);
     const bio=el("p","discover-creator-bio",p.bio||"Creator on TIKBOOK");
     const actions=el("div","discover-creator-actions");
     const follow=el("button",p.followed?"discover-follow is-following":"discover-follow",p.followed?"Following":"Follow");
     follow.type="button";follow.setAttribute("aria-pressed",String(Boolean(p.followed)));
     follow.addEventListener("click",async()=>{
      if(!currentUser){showAuth();return}
      follow.disabled=true;
      try{
       const x=await api("/api/users/"+encodeURIComponent(p.id)+"/follow",{method:"POST",body:"{}"});
       p.followed=Boolean(x.following);follow.textContent=p.followed?"Following":x.requested?"Requested":"Follow";
       follow.classList.toggle("is-following",p.followed||Boolean(x.requested));follow.setAttribute("aria-pressed",String(p.followed));
       const count=card.querySelector(".discover-follower-count");if(count&&x.followerCount!==undefined)count.textContent=Number(x.followerCount).toLocaleString()+" followers";
      }catch(err){alert(err.message)}finally{follow.disabled=false}
     });
     const view=el("button","discover-open","View profile");view.type="button";view.addEventListener("click",()=>openCreator(p.username));
     actions.append(follow,view);card.append(top,bio,actions);grid.append(card)
    });
    creatorSection.append(grid)
   }else creatorSection.append(el("div","card discover-empty",q?"No creators matched that search. Try a different name or keyword.":"Creator recommendations will appear as more people join TIKBOOK."));
   results.append(creatorSection);
   const postSection=el("section","discover-result-section"),postHead=el("div","discover-section-heading");
   postHead.append(el("h2","",q?"Posts matching your search":"Popular posts"),el("span","",posts.length+" posts"));
   postSection.append(postHead);
   if(posts.length){
    const grid=el("div","discover-post-grid");
    posts.forEach(p=>{
     const tile=el("button","discover-post-tile discover-post-tile-pro");tile.type="button";
     if(p.media_key){
      const m=el(p.media_type==="video"?"video":"img","discover-tile-media");m.src=p.media_key;
      if(p.media_type==="video"){m.muted=true;m.playsInline=true;m.loop=true;m.autoplay=true;m.preload="metadata";m.setAttribute("aria-label","Video preview by "+p.display_name)}else{m.alt="Post by "+p.display_name;m.loading="lazy"}
      tile.append(m)
     }else tile.append(el("span","discover-tile-copy",(p.body||"").slice(0,140)));
     const overlay=el("span","discover-tile-overlay"),author=el("span","discover-tile-author","@"+p.username),stats=el("span","discover-tile-count","♥ "+Number(p.like_count||0).toLocaleString());
     overlay.append(author,stats);tile.append(overlay);
     tile.addEventListener("click",()=>{
      const card=postCard(p),dlg=document.getElementById("story-viewer"),box=document.getElementById("story-viewer-content");
      box.replaceChildren(card);dlg.querySelector("h2").textContent="Post";dlg.showModal()
     });grid.append(tile)
    });
    postSection.append(grid)
   }else postSection.append(el("div","card discover-empty",q?"No matching public posts yet. Try another search.":"Popular posts will appear here as creators publish."));
   results.append(postSection);
  }catch(x){if(thisRequest===requestNo)results.replaceChildren(el("div","card discover-empty",x.message+" Try again in a moment."))}
 }
 search.addEventListener("input",()=>{clear.hidden=!search.value.trim();paintSuggestions();clearTimeout(timer);timer=setTimeout(run,300)});
 search.addEventListener("keydown",e=>{if(e.key==="Escape"){suggestions.hidden=true;search.blur()}if(e.key==="Enter"){suggestions.hidden=true;clearTimeout(timer);run()}});
 run();
}

async function renderReels(){
 setPage("TIKBOOK Reels",currentUser?"Your feed learns from creators you follow, videos you like and what you watch.":"Sign in to personalise your Reels feed. Discover videos from TIKBOOK creators.");
 const welcome=document.querySelector(".welcome-row");
 let toolbar=document.getElementById("reels-toolbar");
 if(!toolbar){toolbar=el("div","reels-toolbar");toolbar.id="reels-toolbar";welcome?.append(toolbar)}
 toolbar.replaceChildren();
 const refresh=el("button","reels-refresh-button","↻ Refresh Reels");refresh.type="button";
 refresh.addEventListener("click",()=>{refresh.disabled=true;refresh.textContent="Refreshing…";renderReels()});
 toolbar.append(refresh);
 window.__tikbookReelObservers?.forEach(o=>o.disconnect());window.__tikbookReelObservers=[];
 feed.replaceChildren(el("p","muted","Loading videos…"));
 try{
  const d=await api("/api/reels?refresh="+Date.now()),reels=d.reels||[];if(currentView!=="reels")return;feed.replaceChildren();
  const creatorCount=new Set(reels.map(reel=>reel.user_id)).size;
  feed.append(el("p","reels-feed-info",(d.personalized?"PERSONALISED FOR YOU · ":"DISCOVER · ")+reels.length+" videos from "+creatorCount+" creators"));
  if(!reels.length){
   const empty=el("section","card reels-empty-state");empty.append(el("div","reels-empty-icon","▶"),el("h2","","Your Reels feed starts here"),el("p","","Short videos from TIKBOOK creators will appear here. Be the first to share a video."));
   const create=el("button","primary-button","Create a video post");create.type="button";create.addEventListener("click",()=>{if(!currentUser){showAuth();return}dialog.showModal()});empty.append(create);feed.append(empty);return
  }
  const list=el("div","reels-list reels-feed-pro");
  const observers=[];window.__tikbookReelObservers=observers;
  reels.forEach((p,index)=>{
   const card=postCard(p);card.classList.add("reel-card-pro");card.dataset.reelIndex=String(index);
   card.querySelector(".post-options-button")?.remove();
   const video=card.querySelector("video.post-media");
   const stage=el("div","reel-media-stage"),details=el("div","reel-details");
   const creator=card.querySelector(".post-head"),caption=card.querySelector(".post-copy,.post-text"),stats=card.querySelector(".post-stats"),actionsReel=card.querySelector(".post-actions"),locationLabel=card.querySelector(".post-location-label");
   if(video){
     const originalMediaStage=video.closest(".post-video-stage");
     if(originalMediaStage){
      stage.append(...Array.from(originalMediaStage.childNodes));
      originalMediaStage.replaceWith(stage);
     }else{
      const directChild=[...card.children].find(child=>child===video||child.contains(video));
      if(directChild){directChild.replaceWith(stage);stage.append(video)}
      else{stage.append(video);card.append(stage)}
     }
    }
   
   const polishIcon=(button,svg,label,count)=>{if(!button)return;button.innerHTML=svg;button.setAttribute("aria-label",label+" · "+Number(count||0).toLocaleString());button.title=label;button.classList.add("reel-reaction-button");button.append(el("span","reel-reaction-label",Number(count||0).toLocaleString()))};
   polishIcon(actionsReel?.querySelector(".like-button"),'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 5.2-8.8 10-8.8 10S3.2 14 3.2 8.8A4.7 4.7 0 0 1 12 6.2a4.7 4.7 0 0 1 8.8 2.6Z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',p.liked?"Liked":"Like",p.like_count);
   polishIcon(actionsReel?.querySelector(".comment-button"),'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-9.5a7.5 7.5 0 0 1 7.5-7.5h2A7.5 7.5 0 0 1 20 11.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 11h8M8 14h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',"Comment",p.comment_count);
   polishIcon(actionsReel?.querySelector(".share-button"),'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',"Share",p.share_count);
   polishIcon(actionsReel?.querySelector(".bookmark-button"),'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-4-6 4V4.8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',p.bookmarked?"Saved":"Save",p.save_count);
   if(creator)details.append(creator);if(caption)details.append(caption);if(locationLabel)details.append(locationLabel);if(stats)details.append(stats);
   if(stage){stage.append(details);if(actionsReel)stage.append(actionsReel)}else{const anchor=card.querySelector(".comments-panel");if(anchor&&anchor.parentNode===card){card.insertBefore(details,anchor);if(actionsReel&&actionsReel.parentNode===card)card.insertBefore(actionsReel,anchor);else if(actionsReel)card.append(actionsReel)}else{card.append(details);if(actionsReel)card.append(actionsReel)}}
   if(video){
    if(p.sound_name||p.sound_url){const track=el("div","reel-track-name","♫  "+(p.sound_name||"Original sound"));track.setAttribute("aria-label","Soundtrack "+(p.sound_name||"Original sound"));stage.append(track)}
    video.classList.add("reel-video-pro");video.muted=true;video.loop=true;video.playsInline=true;video.preload=index<2?"auto":"metadata";video.controls=true;
    video.setAttribute("aria-label","Video by "+p.display_name);
    video.controls=false;
    video.setAttribute("webkit-playsinline","");
    let lastTap=0;
    const doubleTapHeart=el("div","reel-doubletap-heart","♥");
    doubleTapHeart.setAttribute("aria-hidden","true");
    video.parentElement?.append(doubleTapHeart);
    const triggerQuickLike=async()=>{
     if(!currentUser){showAuth();return}
     doubleTapHeart.classList.remove("show");void doubleTapHeart.offsetWidth;doubleTapHeart.classList.add("show");
     if(!p.liked){try{const result=await api("/api/posts/"+p.id+"/like",{method:"POST",body:"{}"});p.liked=result.liked;p.like_count=result.likeCount;const likeButton=card.querySelector(".like-button");if(likeButton){if(likeButton.querySelector(".reel-reaction-label"))likeButton.querySelector(".reel-reaction-label").textContent=p.liked?"Liked":"Like";else likeButton.textContent=p.liked?"♥":"♡";likeButton.classList.toggle("liked",p.liked)}const total=card.querySelector(".like-total");if(total)total.textContent="♥ "+Number(p.like_count).toLocaleString()}catch(err){console.warn("Quick like failed",err)}}
    };
    video.addEventListener("pointerup",event=>{
     if(event.pointerType==="mouse"&&event.button!==0)return;
     const now=Date.now();
     if(now-lastTap<300){lastTap=0;triggerQuickLike()}
     else lastTap=now;
    });
    video.addEventListener("timeupdate",()=>{if(video.currentTime>=2)recordVideoView(p.id,Math.floor(video.currentTime),video)});
    const media=video.parentElement;
    const sound=el("button","reel-sound-toggle","♫");sound.type="button";sound.setAttribute("aria-label","Unmute video");sound.title="Unmute video";
    sound.addEventListener("click",()=>{video.muted=!video.muted;sound.textContent=video.muted?"♫":"♪";sound.setAttribute("aria-label",video.muted?"Unmute video":"Mute video");sound.title=video.muted?"Unmute video":"Mute video";if(!video.muted)video.play().catch(()=>{})});
    media?.append(sound);
    if("IntersectionObserver" in window){
     const observer=new IntersectionObserver(()=>{
      const bounds=feed.getBoundingClientRect(),cards=[...list.querySelectorAll(".reel-card-pro")];
      let active=null,best=0;
      cards.forEach(item=>{const r=item.getBoundingClientRect(),visible=Math.max(0,Math.min(r.bottom,bounds.bottom)-Math.max(r.top,bounds.top)),ratio=visible/Math.max(1,Math.min(r.height,feed.clientHeight||r.height));if(ratio>best){best=ratio;active=item}});
      cards.forEach(item=>{const v=item.querySelector("video.reel-video-pro");if(!v)return;if(item===active&&best>=.68){if(v.ended)v.currentTime=0;v.play().catch(()=>{})}else v.pause()});
     },{root:feed,threshold:[0,.25,.5,.68,.85,1]});
     observer.observe(card);observers.push(observer)
    }
   }
   const author=card.querySelector(".post-head");if(author)author.classList.add("reel-author-head");
   const actions=card.querySelector(".post-actions");if(actions)actions.classList.add("reel-actions-pro");
   list.append(card)
  });
  feed.append(list);
  const stop=()=>observers.forEach(o=>o.disconnect());
  window.addEventListener("pagehide",stop,{once:true});
 }catch(x){feed.replaceChildren(el("div","card empty-feed",x.message))}
}

function openQuickDrawer(){
 const existing=document.getElementById("quick-navigation-dialog");if(existing)existing.remove();
 const d=el("dialog","post-dialog quick-navigation-dialog");d.id="quick-navigation-dialog";
 const head=el("div","dialog-head"),brand=el("div","quick-drawer-brand");brand.append(el("span","quick-drawer-mark","t"),el("strong","","TIKBOOK"));
 const close=el("button","quick-drawer-close","×");close.type="button";close.setAttribute("aria-label","Close menu");close.onclick=()=>d.close();head.append(brand,close);d.append(head);
 const paths={home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8z"/>',reels:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m10 8 6 4-6 4zM3 9h18M8 4l3 5M15 4l3 5"/>',users:'<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',plus:'<path d="M12 5v14M5 12h14"/>',inbox:'<path d="M4 5h16v14H4z"/><path d="M4 13h4l2 3h4l2-3h4"/>',bell:'<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',chart:'<path d="M4 19V5M4 19h17"/><path d="m7 15 4-4 3 2 6-7"/>',music:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',bag:'<path d="M5 8h14l1 13H4z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.3 1.7c-1.2 1.1-1.9 1.5-1.9 3M12 17h.01"/>'};
 const makeIcon=name=>{const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.8");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");svg.innerHTML=paths[name]||paths.help;return svg};
 const sections=[["FEED",[["home","Home","home"],["compass","Discover","discover"],["reels","Reels","reels"],["users","Following","following"]]],["YOUR SPACE",[["plus","Create","create"],["inbox","Inbox","inbox"],["bell","Notifications","notifications"],["bookmark","Saved","bookmarks"]]],["CREATOR",[["user","My profile","profile"],["chart","Creator analytics","analytics"],["music","Sound library","sounds"],["bag","Marketplace","marketplace"],["help","Help Center","support"]]]];
 const body=el("div","quick-drawer-scroll");
 sections.forEach(([title,items])=>{const section=el("section","quick-drawer-section");section.append(el("h3","quick-drawer-section-title",title));const list=el("div","quick-drawer-list");items.forEach(([icon,label,view])=>{const b=el("button","quick-drawer-item");b.type="button";const iw=el("span","quick-drawer-icon");iw.append(makeIcon(icon));b.append(iw,el("span","quick-drawer-item-label",label));if(view!=="create"){b.append(el("span","quick-drawer-chevron","›"))}b.addEventListener("click",()=>{d.close();if(view==="create")document.getElementById("composer-open")?.click();else navigateView(view)});list.append(b)});section.append(list);body.append(section)});
 d.append(body);
 const footer=el("div","quick-drawer-footer"),settings=el("button","quick-drawer-settings");settings.type="button";const si=el("span","quick-drawer-icon");si.append(makeIcon("user"));settings.append(si,el("span","","Settings and privacy"),el("span","quick-drawer-chevron","›"));settings.onclick=()=>{d.close();navigateView("settings")};
 const theme=el("button","quick-drawer-theme");theme.type="button";const updateTheme=()=>{theme.textContent=document.documentElement.dataset.theme==="light"?"☾  Switch to dark mode":"☀  Switch to light mode"};updateTheme();theme.onclick=()=>{toggleTikbookTheme();updateTheme()};footer.append(settings,theme);d.append(footer);
 document.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});
 let start=null;const reset=()=>{d.classList.remove("dragging");d.style.transform="";start=null};
 d.addEventListener("pointerdown",e=>{if(e.pointerType==="touch")start={x:e.clientX,y:e.clientY,active:false}},{passive:true});
 d.addEventListener("pointermove",e=>{if(!start||e.pointerType!=="touch")return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(!start.active){if(Math.abs(dy)>Math.abs(dx)||dx>-8)return;start.active=true;d.classList.add("dragging")}if(dx<0)d.style.transform="translateX("+Math.max(dx,-d.clientWidth)+"px)"},{passive:true});
 d.addEventListener("pointerup",e=>{if(!start||e.pointerType!=="touch")return;const dx=e.clientX-start.x,dy=e.clientY-start.y,closeIt=start.active&&dx< -Math.max(100,d.clientWidth*.28)&&Math.abs(dy)<100;if(closeIt){d.classList.remove("dragging");d.style.transform="";d.close()}else reset()},{passive:true});
 d.addEventListener("pointercancel",reset,{passive:true});d.showModal();
}
function openProfileMenu(){if(!currentUser){showAuth();return}const existing=document.getElementById("profile-options-dialog");if(existing)existing.remove();const d=el("dialog","post-dialog profile-options-dialog");d.id="profile-options-dialog";const head=el("div","dialog-head");head.append(el("h2","","Menu and settings"));const close=el("button","close-dialog","×");close.addEventListener("click",()=>d.close());head.append(close);d.append(head,el("p","muted","Your account, creator tools and app options."));const ownerItems=currentUser.username.toLowerCase()==="biberkiller"?[["Founder Launch Dashboard","Private launch tools and real performance data",()=>renderView("founder")],["Verification review","Review creator badge applications",()=>renderView("verification-admin")],["Safety and moderation","Review user reports",()=>renderView("moderation")],["Creator programme rules","Set draft creator eligibility targets",()=>renderView("creator-program-admin")],["Creator programme review","Review qualified creator activity",()=>renderView("creator-review")]]:[];const groups=[["CREATOR", [...ownerItems,["Creator analytics","Views, likes, comments and shares",()=>renderView("analytics")],["Creator Growth Centre","Audience insights and content improvement tips",()=>renderView("creator-growth")],["Creator verification","Request your blue verified badge",()=>renderView("verification")],["Edit profile","Name, bio and profile photo",editProfile],["Your posts","Open your creator profile",()=>renderView("profile")],["For You feed","Discover public posts recommended for you",()=>renderView("home")]]],["YOUR ACTIVITY", [["Following feed","Posts from creators you follow",()=>renderView("following")],["Saved posts","Your bookmarked videos and posts",()=>renderView("bookmarks")],["Sound library","Browse available creator sounds",()=>renderView("sounds")],["Notifications","Your activity updates",()=>renderView("notifications")],["Comments and community","Commenting and community guidance",()=>showSettingsInfo("Comments and community","You can comment on public posts while signed in. Keep comments respectful. Per-account comment filters and restricted-comment controls are not available yet.")]]],["APP AND ACCOUNT", [["Invite friends","Share your personal link and track visits, installs and sign-ups",()=>renderView("referrals")],["Settings and privacy","Account, privacy and app preferences",()=>renderView("settings")],["Blocked accounts","Manage accounts you have blocked",()=>renderView("blocked")],["Discover","Find creators, topics and posts",()=>renderView("discover")],["Inbox","Open your messages",()=>renderView("inbox")],["Location and permissions","Choose an optional city or place when sharing. Precise location is never added automatically.",()=>showSettingsInfo("Location and permissions","Type an optional city or public place when publishing a post or story. TIKBOOK does not collect or publish your precise GPS location.")],["Help and about","Community safety and TIKBOOK information",()=>showSettingsInfo("Help and about","Share content you own or have permission to use. Protect your login details and report problems to the TIKBOOK team.")]]]];groups.forEach(([title,items])=>{d.append(el("h3","profile-menu-group-title",title));items.forEach(([label,desc,action])=>{const b=el("button","profile-menu-option");b.type="button";const info=el("span","profile-menu-option-copy");info.append(el("strong","",label),el("small","",desc));b.append(info,el("span","profile-menu-option-arrow","›"));b.addEventListener("click",()=>{d.close();action()});d.append(b)})});const logout=el("button","settings-logout","Log out");logout.addEventListener("click",()=>{d.close();authButton()});d.append(logout);document.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});let swipeStart=null;const resetDrawer=()=>{d.classList.remove("dragging");d.style.transform="";swipeStart=null};d.addEventListener("pointerdown",event=>{if(event.pointerType!=="touch")return;swipeStart={x:event.clientX,y:event.clientY,active:false};},{passive:true});d.addEventListener("pointermove",event=>{if(!swipeStart||event.pointerType!=="touch")return;const dx=event.clientX-swipeStart.x,dy=event.clientY-swipeStart.y;if(!swipeStart.active){if(Math.abs(dy)>Math.abs(dx)||dx<8)return;swipeStart.active=true;d.classList.add("dragging")}if(swipeStart.active&&dx>0){d.style.transform="translateX("+Math.min(dx,d.clientWidth)+"px)";}},{passive:true});d.addEventListener("pointerup",event=>{if(!swipeStart||event.pointerType!=="touch")return;const dx=event.clientX-swipeStart.x,dy=event.clientY-swipeStart.y;const shouldClose=swipeStart.active&&dx>Math.max(105,d.clientWidth*.28)&&Math.abs(dy)<100;if(shouldClose){d.classList.remove("dragging");d.style.transform="";d.close()}else resetDrawer()},{passive:true});d.addEventListener("pointercancel",resetDrawer,{passive:true});d.showModal()}


function showReportDialog(targetType,targetId){
 if(!currentUser){showAuth();return}
 const d=el("dialog","post-dialog report-dialog"),head=el("div","dialog-head");head.append(el("h2","","Report "+(targetType==="post"?"post":"account")));const close=el("button","close-dialog","×");close.onclick=()=>d.close();head.append(close);d.append(head);
 const form=el("form","report-form"),label=el("label","verification-field","Why are you reporting this?"),select=el("select","verification-input");select.required=true;
 [["","Choose a reason"],["spam","Spam or misleading content"],["harassment","Harassment or bullying"],["hate","Hate or hateful conduct"],["nudity","Nudity or sexual content"],["violence","Violence or dangerous content"],["scam","Scam or fraud"],["impersonation","Impersonation"],["copyright","Copyright concern"],["other","Something else"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;select.append(o)});label.append(select);
 const detailLabel=el("label","verification-field","Additional details (optional)"),details=el("textarea","verification-input");details.placeholder="Share details that can help our safety team review this report.";details.maxLength=1000;details.rows=4;detailLabel.append(details);
 const status=el("p","verification-message"),submit=el("button","primary-button","Send report");submit.type="submit";form.append(label,detailLabel,status,submit);form.addEventListener("submit",async e=>{e.preventDefault();submit.disabled=true;status.textContent="Sending…";try{const r=await api("/api/reports",{method:"POST",body:JSON.stringify({targetType,targetId,reason:select.value,details:details.value})});status.textContent=r.message||"Report sent.";setTimeout(()=>d.close(),700)}catch(err){status.textContent=err.message;submit.disabled=false}});d.append(form);document.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal()
}
async function renderModeration(){
 if(!currentUser){showAuth();return}
 setPage("Safety and moderation","Private review queue for reported posts and accounts.");
 feed.replaceChildren(el("p","muted","Loading reports…"));
 try{const data=await api("/api/admin/reports"),wrap=el("div","verification-wrap");if(!data.reports?.length)wrap.append(el("div","card empty-feed","No reports have been submitted."));
 (data.reports||[]).forEach(r=>{const card=el("section","card verification-review-card"),head=el("div","verification-review-head");head.append(el("strong","",r.target_type==="post"?"Reported post":"Reported account"),el("span","verification-state",r.status));card.append(head,el("p","", "Reason: "+r.reason),el("p","muted","Reported by @"+r.reporter_username+" · "+(r.target_username?"Target @"+r.target_username:"Target unavailable")));if(r.post_body)card.append(el("p","","Post: "+r.post_body));if(r.details)card.append(el("p","","Details: "+r.details));if(r.status==="open"){const actions=el("div","verification-review-actions");[["reviewed","Mark reviewed"],["action_taken","Action taken"],["dismissed","Dismiss"]].forEach(([status,label])=>{const b=el("button",status==="action_taken"?"primary-button":"secondary-button",label);b.onclick=async()=>{try{await api("/api/admin/reports/"+r.id,{method:"PATCH",body:JSON.stringify({status})});await renderModeration()}catch(e){alert(e.message)}};actions.append(b)});card.append(actions)}wrap.append(card)});feed.replaceChildren(wrap)
 }catch(e){feed.replaceChildren(el("div","card empty-feed",e.message))}
}
async function renderVerification(){
 if(!currentUser){showAuth();return}
 setPage("Creator verification","Build trust with an authentic TIKBOOK creator badge.");
 feed.replaceChildren(el("p","muted","Loading verification status…"));
 try{
  const d=await api("/api/verification/me"),wrap=el("div","verification-wrap");
  const hero=el("section","verification-hero");
  const emblem=el("div","verification-hero-icon","✓");
  const heroCopy=el("div","verification-hero-copy");
  heroCopy.append(el("span","verification-eyebrow","TIKBOOK CREATOR TRUST"),el("h2","","Creator verification"),el("p","","A blue badge helps viewers recognise the authentic account of a creator, artist, public figure or business."));
  hero.append(emblem,heroCopy);wrap.append(hero);
  if(d.isVerified){
   const card=el("section","card verification-status verification-approved");
   card.append(el("span","verification-status-icon","✓"),el("div","", "Your account is verified"),el("p","muted","Your blue verification badge is active and appears beside your name across TIKBOOK."));
   wrap.append(card);feed.replaceChildren(wrap);return;
  }
  if(d.request?.status==="pending"){
   const card=el("section","card verification-status verification-pending");
   card.append(el("span","verification-status-icon","◷"),el("strong","","Application under review"),el("p","muted","Your request is in the review queue. You cannot submit another request while this one is pending."),el("small","","Submitted: "+new Date(String(d.request.created_at).replace(" ","T")+"Z").toLocaleString()));
   if(d.request.proof_url){const link=el("a","verification-proof-link","View submitted public proof ↗");link.href=d.request.proof_url;link.target="_blank";link.rel="noopener noreferrer";card.append(link)}
   wrap.append(card);feed.replaceChildren(wrap);return;
  }
  if(d.request?.status==="rejected"){
   const card=el("section","card verification-status verification-rejected");
   card.append(el("strong","","Previous request was not approved"),el("p","muted",d.request.review_note||"You may apply again with clearer public proof and more information."));
   wrap.append(card);
  }
  const guidance=el("section","verification-guidance");
  guidance.append(el("h3","","What helps your application"),el("ul","",""));
  const list=guidance.querySelector("ul");
  ["Use the public name people know you by","Share an official website or established public profile","Explain how your identity can be independently confirmed","Make sure the link is public and begins with https://"].forEach(x=>list.append(el("li","",x)));
  wrap.append(guidance);
  const form=el("form","card verification-form"),title=el("h2","","Apply for your blue badge"),intro=el("p","muted","Applications are reviewed manually by the TIKBOOK team. There is no payment required to submit this request.");
  form.append(title,intro);
  const field=(label,type,placeholder,max)=>{const l=el("label","verification-field",label),input=el(type==="textarea"?"textarea":"input","verification-input");input.placeholder=placeholder;if(max)input.maxLength=max;if(type!=="textarea")input.type=type;l.append(input);form.append(l);return input};
  const creator=field("Public / professional name","text","Name your audience knows",100),category=field("Creator category","text","Musician, actor, athlete, business, public figure…",50),proof=field("Official public proof link","url","https://your-official-profile.com",500),statement=field("Tell us why this account is authentic","textarea","Describe your public presence and how people can independently confirm this is your account.",1000);
  creator.required=category.required=proof.required=statement.required=true;proof.autocomplete="url";statement.rows=5;statement.minLength=30;
  const preview=el("a","verification-proof-link","");preview.hidden=true;preview.target="_blank";preview.rel="noopener noreferrer";
  proof.addEventListener("input",()=>{try{const u=new URL(proof.value);const valid=u.protocol==="https:";preview.hidden=!valid;if(valid){preview.href=u.href;preview.textContent="Preview public proof ↗"}}catch{preview.hidden=true}});
  form.append(preview);
  const note=el("p","muted verification-note","Submit public links only. Never include passwords, private identity documents, bank details or other sensitive information."),status=el("p","verification-message"),submit=el("button","primary-button","Submit verification request");
  submit.type="submit";form.append(note,status,submit);
  form.addEventListener("submit",async e=>{e.preventDefault();submit.disabled=true;status.textContent="Submitting your request…";try{const result=await api("/api/verification/me",{method:"POST",body:JSON.stringify({creatorName:creator.value,category:category.value,proofUrl:proof.value,statement:statement.value})});status.textContent=result.message||"Request submitted.";await renderVerification()}catch(err){status.textContent=err.message;submit.disabled=false}});
  wrap.append(form);feed.replaceChildren(wrap);
 }catch(e){feed.replaceChildren(el("div","card empty-feed",e.message))}
}
async function renderVerificationAdmin(){
 if(!currentUser){showAuth();return}
 setPage("Verification review","Private TIKBOOK admin review queue.");
 feed.replaceChildren(el("p","muted","Loading requests…"));
 try{const d=await api("/api/admin/verification"),wrap=el("div","verification-wrap");if(!d.requests?.length)wrap.append(el("div","card empty-feed","No creator verification requests yet."));
 (d.requests||[]).forEach(r=>{const card=el("section","card verification-review-card"),head=el("div","verification-review-head");head.append(el("strong","",r.creator_name+" · @"+r.username),el("span","verification-state",r.status));card.append(head,el("p","muted",r.category),el("p","",r.statement));const link=el("a","tiktok-social-link","Open public proof ↗");link.href=r.proof_url;link.target="_blank";link.rel="noopener noreferrer";card.append(link);if(r.status==="pending"){const actions=el("div","verification-review-actions"),approve=el("button","primary-button","Approve and verify"),reject=el("button","secondary-button","Reject");approve.onclick=()=>review(r.id,"approved");reject.onclick=()=>review(r.id,"rejected");actions.append(approve,reject);card.append(actions)}wrap.append(card)});
  async function review(id,status){try{await api("/api/admin/verification/"+id,{method:"PATCH",body:JSON.stringify({status})});await renderVerificationAdmin()}catch(e){alert(e.message)}}
  feed.replaceChildren(wrap)
 }catch(e){feed.replaceChildren(el("div","card empty-feed",e.message))}
}
async function openProfileConnections(profile,kind){
 const type=kind==="following"?"following":"followers";
 const dlg=el("dialog","connections-dialog"),head=el("div","connections-dialog-head"),title=el("div","connections-title"),close=el("button","close-dialog","×");
 title.append(el("small","","CREATOR COMMUNITY"),el("h2","",type==="followers"?"Followers":"Following"));close.type="button";close.setAttribute("aria-label","Close connections");close.addEventListener("click",()=>dlg.close());head.append(title,close);
 const searchWrap=el("label","connections-search-wrap"),search=el("input","connections-search");search.type="search";search.placeholder="Search by name or username";search.autocomplete="off";searchWrap.append(search);
 const list=el("div","connections-list"),status=el("p","connections-status","Loading accounts…");dlg.append(head,searchWrap,status,list);document.body.append(dlg);
 dlg.addEventListener("close",()=>dlg.remove(),{once:true});dlg.addEventListener("cancel",e=>{e.preventDefault();dlg.close()});dlg.showModal();
 let timer=0,sequence=0;
 async function load(q=""){
  const run=++sequence;status.textContent="Loading accounts…";list.replaceChildren();
  try{
   const data=await api("/api/users/"+encodeURIComponent(profile.username)+"/connections?type="+type+"&q="+encodeURIComponent(q));
   if(run!==sequence||!dlg.open)return;
   const rows=data.connections||[];status.textContent=rows.length?(rows.length+" account"+(rows.length===1?"":"s")):"No accounts found";
   rows.forEach(user=>{
    const row=el("div","connection-row"),avatar=el("div","avatar connection-avatar");setAvatar(avatar,{displayName:user.display_name,avatarKey:user.avatar_key});
    const identity=el("div","connection-identity"),name=el("strong","",user.display_name);if(user.is_verified)name.append(el("span","creator-verified-badge","✓"));identity.append(name,el("small","","@"+user.username));
    row.append(avatar,identity);
    if(currentUser&&currentUser.id!==user.id){const follow=el("button","connection-follow",user.followed?"Following":"Follow");follow.type="button";follow.classList.toggle("is-following",!!user.followed);follow.addEventListener("click",async()=>{follow.disabled=true;try{const result=await api("/api/users/"+encodeURIComponent(user.id)+"/follow",{method:"POST",body:"{}"});user.followed=!!result.following;follow.textContent=user.followed?"Following":result.requested?"Requested":"Follow";follow.classList.toggle("is-following",user.followed||!!result.requested);follow.disabled=false}catch(e){follow.disabled=false;alert(e.message)}});row.append(follow)}
    row.addEventListener("click",e=>{if(e.target.closest("button"))return;dlg.close();if(typeof openCreator==="function")openCreator(user.username)});list.append(row);
   });
  }catch(e){if(run===sequence){status.textContent=e.message||"Could not load accounts";list.replaceChildren()}}
 }
 search.addEventListener("input",()=>{clearTimeout(timer);timer=setTimeout(()=>load(search.value.trim()),220)});
 load();search.focus();
}
function openProfileVideoViewer(creatorVideos,postId,profile){
 const ordered=creatorVideos.slice().sort((a,b)=>Number(!!b.is_pinned)-Number(!!a.is_pinned));
 const initial=Math.max(0,ordered.findIndex(item=>String(item.id)===String(postId)));
 const dlg=el("dialog","tiktok-creator-video-viewer"),head=el("div","tiktok-creator-viewer-head"),back=el("button","market-button","‹ Back to profile"),close=el("button","close-dialog","×"),scroller=el("div","tiktok-creator-video-scroll");
 back.type=close.type="button";
 back.addEventListener("click",()=>dlg.close());
 close.setAttribute("aria-label","Close creator videos");
 close.addEventListener("click",()=>dlg.close());
 head.append(back,el("strong","","@"+profile.username+" · Videos"),close);
 ordered.forEach((item,index)=>{
  const section=el("section","tiktok-creator-video-item");section.dataset.videoIndex=String(index);
  const card=postCard({...item,display_name:profile.display_name,username:profile.username,avatar_key:profile.avatar_key,is_verified:profile.is_verified});
  card.classList.add("tiktok-creator-video-card");
  const v=card.querySelector("video.post-media");
  if(v){v.controls=true;v.playsInline=true;v.preload=index===initial?"auto":"metadata";v.loop=true}
  section.append(card);scroller.append(section);
 });
 dlg.append(head,scroller);document.body.append(dlg);
 const sync=()=>{
  const sections=[...scroller.querySelectorAll(".tiktok-creator-video-item")],bounds=scroller.getBoundingClientRect();let active=null,best=0;
  sections.forEach(section=>{const r=section.getBoundingClientRect(),fraction=Math.max(0,Math.min(r.bottom,bounds.bottom)-Math.max(r.top,bounds.top))/Math.max(1,Math.min(r.height,scroller.clientHeight));if(fraction>best){best=fraction;active=section}});
  sections.forEach(section=>{const v=section.querySelector("video");if(v){if(section===active&&best>=.65)v.play().catch(()=>{});else v.pause()}});
 };
 const observer="IntersectionObserver" in window?new IntersectionObserver(sync,{root:scroller,threshold:[0,.25,.5,.65,.85,1]}):null;
 scroller.querySelectorAll(".tiktok-creator-video-item").forEach(section=>observer?.observe(section));
 scroller.addEventListener("scroll",sync,{passive:true});
 dlg.addEventListener("close",()=>{observer?.disconnect();scroller.querySelectorAll("video").forEach(v=>v.pause());dlg.remove()},{once:true});
 dlg.addEventListener("cancel",event=>{event.preventDefault();dlg.close()});
 dlg.showModal();
 requestAnimationFrame(()=>{scroller.querySelector('[data-video-index="'+initial+'"]')?.scrollIntoView({block:"start"});sync()});
}
async function renderProfile(){
 if(!currentUser){setPage("Your profile","Sign in to build your creator identity.");feed.replaceChildren();const box=el("section","profile-guest card");box.append(el("div","profile-guest-icon","◎"),el("h2","","Your creator space"),el("p","muted","Sign in to post videos and build your audience."));const b=el("button","primary-button","Sign in or join");b.addEventListener("click",()=>showAuth());box.append(b);feed.append(box);return}
 setPage("Your profile","Your creator identity, audience and published content.");
 feed.replaceChildren(el("p","muted","Loading your profile…"));
 try{
  const d=await api("/api/users/"+encodeURIComponent(currentUser.username));
  if(!d.profile)throw new Error("Your profile could not be loaded. Please try again.");
  const p=d.profile;feed.replaceChildren();const wrap=el("section","tiktok-profile");const profileTools=el("div","profile-tools-bar"),toolsLabel=el("strong","","CREATOR PROFILE"),menuButton=el("button","profile-menu-trigger","☰");menuButton.type="button";menuButton.setAttribute("aria-label","Open profile menu");menuButton.addEventListener("click",openProfileMenu);profileTools.append(toolsLabel);const toolActions=el("div","profile-tools-actions"),editButton=el("button","profile-edit-primary","✎ Edit profile"),insightsButton=el("button","profile-share-primary","▥ Insights"),shareButton=el("button","profile-share-primary","↗ Share");editButton.type=insightsButton.type=shareButton.type="button";insightsButton.addEventListener("click",renderCreatorGrowth);editButton.addEventListener("click",editProfile);shareButton.addEventListener("click",async()=>{const url=location.origin+"/?profile="+encodeURIComponent(p.username);const shareData={title:p.display_name+" on TIKBOOK",text:"Follow @"+p.username+" on TIKBOOK",url};try{if(navigator.share)await navigator.share(shareData);else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);shareButton.textContent="✓ Link copied";setTimeout(()=>shareButton.textContent="↗ Share",1800)}else{const input=el("input","");input.value=url;wrap.append(input);input.select();document.execCommand("copy");input.remove();shareButton.textContent="✓ Link copied";setTimeout(()=>shareButton.textContent="↗ Share",1800)}}catch(err){if(err.name!=="AbortError")console.warn("Profile share unavailable",err)}});menuButton.type="button";menuButton.setAttribute("aria-label","Open profile menu");menuButton.addEventListener("click",openProfileMenu);profileTools.append(menuButton);wrap.append(profileTools);
  const cover=el("div","tiktok-profile-cover");if(p.cover_url){const coverImage=el("img","tiktok-profile-cover-image");coverImage.src=p.cover_url;coverImage.alt="Profile background";coverImage.loading="eager";coverImage.decoding="async";coverImage.addEventListener("load",()=>cover.classList.add("cover-image-loaded"),{once:true});coverImage.addEventListener("error",()=>{cover.classList.add("cover-image-error");coverImage.remove();const note=el("span","tiktok-cover-load-error","Background image could not load · Edit profile to replace it");cover.append(note)},{once:true});cover.append(coverImage);cover.classList.add("has-cover")}const coverAdd=el("button","tiktok-cover-add",p.cover_url?"✎ Change background":"＋ Add background");coverAdd.type="button";const coverInput=el("input","tiktok-cover-file");coverInput.type="file";coverInput.accept="image/jpeg,image/png,image/webp,image/gif,image/avif";coverInput.hidden=true;const coverStatus=el("span","tiktok-cover-upload-status","");coverAdd.addEventListener("click",()=>coverInput.click());coverInput.addEventListener("change",async()=>{const selected=coverInput.files?.[0];if(!selected)return;coverAdd.disabled=true;coverStatus.textContent="Preparing background…";try{const coverUrl=await uploadProfileImage(selected,coverStatus);coverStatus.textContent="Saving background…";const saved=await api("/api/profile",{method:"PATCH",body:JSON.stringify({coverUrl})});currentUser=saved.user;updateUserUI();await renderProfile()}catch(err){coverStatus.textContent="";alert(err.message||"Could not update your profile background. Please try again.")}finally{coverAdd.disabled=false;coverInput.value=""}});cover.append(coverInput,coverAdd,coverStatus);wrap.append(cover);
  const avatar=el("div","avatar avatar-me tiktok-profile-avatar");setAvatar(avatar,{displayName:p.display_name,avatarKey:p.avatar_key});const avatarAdd=el("button","tiktok-avatar-add","＋");avatarAdd.type="button";avatarAdd.setAttribute("aria-label","Add or change profile photo");avatarAdd.title="Add profile photo";avatarAdd.addEventListener("click",()=>editProfile("avatar"));avatar.append(avatarAdd);
  const name=el("h2","tiktok-profile-name",p.display_name);if(p.is_verified||p.is_founder){const verified=el("span","creator-verified-badge");verified.setAttribute("aria-label","Verified creator");verified.title="Verified creator";verified.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 14.7 4l3.1-.1 1.2 2.9 2.5 1.8-.8 3 0 3.1-2.5 1.8-1.2 2.9-3.1-.1L12 21.5l-2.7-1.5-3.1.1L5 17.2l-2.5-1.8.8-3.0 0-3.1 2.5-1.8L7 4.6l3.1.1Z" fill="url(#verifiedGradient)"/><path d="m8.2 12.2 2.4 2.4 5.3-5.3" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><defs><linearGradient id="verifiedGradient" x1="3" y1="3" x2="21" y2="21"><stop stop-color="#2688ff"/><stop offset="1" stop-color="#8154e8"/></linearGradient></defs></svg>';name.append(verified)}
  const handle=el("p","tiktok-profile-handle","@"+p.username);
  const stats=el("div","tiktok-profile-stats");
  [["following","Following",p.following],["followers","Followers",p.followers],["likes","Likes",p.total_likes||0]].forEach(([kind,label,n])=>{const item=el("button","tiktok-profile-stat tiktok-profile-stat-button");item.type="button";item.append(el("strong","",String(n??0)),el("small","",label));if(kind==="likes"){item.disabled=true;item.title="Total likes received"}else item.addEventListener("click",()=>openProfileConnections(p,kind));stats.append(item)});
  const profileBio=[p.is_founder?"Founder": "",p.bio||""].filter(Boolean).join(" · ");const bio=el("p","tiktok-profile-bio",profileBio||"Add a short bio to tell people what you create.");if(!profileBio)bio.classList.add("profile-bio-empty");
  const top=el("div","tiktok-profile-top");top.append(avatar,name,handle,stats);if(p.creator_category)top.append(el("span","tiktok-creator-category",p.creator_category));if(p.bio||p.is_founder)top.append(bio);
  const profileActions=el("div","tiktok-profile-action-row");
  const profileEdit=el("button","tiktok-profile-action","Edit profile");
  const profileShare=el("button","tiktok-profile-action","Share profile");
  const profileLink=el("button","tiktok-profile-link-action");
  profileEdit.type=profileShare.type=profileLink.type="button";
  profileEdit.addEventListener("click",editProfile);
  const profileUrl=location.origin+"/?profile="+encodeURIComponent(p.username);
  profileShare.addEventListener("click",async()=>{try{if(navigator.share)await navigator.share({title:p.display_name+" on TIKBOOK",text:"Follow @"+p.username+" on TIKBOOK",url:profileUrl});else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(profileUrl);profileShare.textContent="Link copied";setTimeout(()=>profileShare.textContent="Share profile",1800)}}catch(err){if(err.name!=="AbortError")console.warn("Profile share unavailable",err)}});
  profileLink.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13.5 14 9.5M8.2 15.8l-1.4 1.4a3.4 3.4 0 0 1-4.8-4.8l4-4a3.4 3.4 0 0 1 4.8 0M15.8 8.2l1.4-1.4a3.4 3.4 0 0 1 4.8 4.8l-4 4a3.4 3.4 0 0 1-4.8 0" /></svg>';
  profileLink.type="button";profileLink.setAttribute("aria-label","Copy profile link");profileLink.title="Copy profile link";
  profileLink.addEventListener("click",async()=>{try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(profileUrl);else{const input=el("input","");input.value=profileUrl;wrap.append(input);input.select();document.execCommand("copy");input.remove()}profileLink.classList.add("copied");profileLink.setAttribute("aria-label","Profile link copied");setTimeout(()=>{profileLink.classList.remove("copied");profileLink.setAttribute("aria-label","Copy profile link")},1600)}catch(err){console.warn("Could not copy profile link",err)}});
  profileActions.append(profileEdit,profileShare,profileLink);top.append(profileActions);
  const social=el("div","tiktok-profile-social-links");const links=[["website_url","Website","↗"],["instagram_url","Instagram","◎"],["tiktok_url","TikTok","♪"],["youtube_url","YouTube","▶"]];links.forEach(([key,label,icon])=>{if(p[key]){const link=el("a","tiktok-social-link",icon+" "+label);link.href=p[key];link.target="_blank";link.rel="noopener noreferrer";link.setAttribute("aria-label",label+" profile link");social.append(link)}});if(social.children.length)top.append(social);wrap.append(top);
  const tabs=el("div","tiktok-profile-tabs"),grid=el("div","tiktok-profile-grid");
  const rawPosts=d.posts||[],seenPostIds=new Set(),posts=rawPosts.filter(post=>{const key=post&&post.id!=null?String(post.id):"";if(!key)return true;if(seenPostIds.has(key))return false;seenPostIds.add(key);return true}),videos=posts.filter(x=>x.media_type==="video"),pinned=posts.filter(x=>!!x.is_pinned);
  const photos=posts.filter(x=>x.media_type==="image"),tabData=[["posts","grid","Posts",posts],["videos","play","Videos",videos],["photos","photo","Photos",photos],["pinned","bookmark","Pinned",pinned]];
  const showTab=key=>{tabs.querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.profileTab===key));grid.replaceChildren();const selected=(tabData.find(x=>x[0]===key)?.[3]||[]).slice().sort((a,b)=>Number(!!b.is_pinned)-Number(!!a.is_pinned));
   if(!selected.length){const empty=el("div","tiktok-profile-empty");empty.append(el("div","tiktok-empty-icon",key==="videos"?"▶":key==="photos"?"▧":key==="pinned"?"📌":"▦"),el("strong","",key==="videos"?"No videos yet":key==="photos"?"No photos yet":key==="pinned"?"No pinned posts yet":"No posts yet"),el("small","",key==="videos"?"Your published videos will appear here.":key==="photos"?"Photo posts will be collected in this gallery.":key==="pinned"?"Pin your best posts so visitors can find them here.":"Share your first photo or video to fill your profile."));grid.append(empty);return}
   selected.forEach((post,index)=>{const tile=el("div","tiktok-post-tile");tile.setAttribute("role","button");tile.tabIndex=0;tile.setAttribute("aria-label",(post.is_pinned?"Pinned ":"")+(post.media_type==="video"?"Video":"Post")+" by "+p.display_name);
    if(post.media_key&&post.media_type==="image"){const img=el("img","tiktok-tile-media");img.src=post.media_key;img.alt="Post media";img.loading=index<6?"eager":"lazy";img.decoding="async";tile.append(img)}
    else if(post.media_key&&post.media_type==="video"){const video=el("video","tiktok-tile-media");video.src=post.media_key;video.muted=true;video.playsInline=true;video.preload=index<6?"metadata":"none";const poster=post.thumbnail_url||post.poster_url||post.thumbnail||post.cover_url;if(poster)video.poster=poster;video.addEventListener("loadedmetadata",()=>{if(!video.poster){try{video.currentTime=Math.min(.1,video.duration||.1)}catch(_){}}},{once:true});video.addEventListener("seeked",()=>video.pause(),{once:true});tile.classList.add("tiktok-tile-video");tile.append(video)}
    else tile.append(el("span","tiktok-tile-text",post.body||"A creator post"));
    if(post.is_pinned){const pinnedTag=el("span","tiktok-pinned-label","Pinned");tile.append(pinnedTag)}
    const overlay=el("span","tiktok-tile-overlay");if(post.media_type==="video"){overlay.append(el("strong","tiktok-tile-views","◉ "+Number(post.view_count||0).toLocaleString()))}else{overlay.append(el("span","","▧ Post"),el("strong","","♥ "+String(post.like_count||0)))}tile.append(overlay);
    tile.addEventListener("click",()=>{if(post.media_type==="video")openProfileVideoViewer(videos,post.id,p);else{const dlg=el("dialog","post-dialog tiktok-post-dialog tiktok-video-viewer"),head=el("div","dialog-head"),close=el("button","close-dialog","×");close.type="button";close.addEventListener("click",()=>dlg.close());head.append(el("strong","","Creator post"),close);dlg.append(head,postCard({...post,display_name:p.display_name,username:p.username,avatar_key:p.avatar_key,is_verified:p.is_verified}));document.body.append(dlg);dlg.addEventListener("close",()=>dlg.remove(),{once:true});dlg.showModal()}});if(currentUser&&currentUser.username===p.username&&post.media_type!=="video"){const pinMenu=el("div","tiktok-post-more-wrap"),more=el("button","tiktok-post-more","•••"),pin=el("button","tiktok-pin-toggle",post.is_pinned?"Unpin post":"Pin post");more.type=pin.type="button";more.setAttribute("aria-label","Post options");pin.hidden=true;more.addEventListener("click",e=>{e.stopPropagation();pin.hidden=!pin.hidden});pin.addEventListener("click",async e=>{e.stopPropagation();pin.disabled=true;try{await api("/api/posts/"+encodeURIComponent(post.id)+"/pin",{method:"POST",body:"{}"});await renderProfile()}catch(x){alert(x.message);pin.disabled=false}});pinMenu.append(more,pin);tile.append(pinMenu)}
    tile.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();tile.click()}});
    grid.append(tile)
   })
  };
  const tabSvgs={grid:'<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/></svg>',play:'<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="m10 8.5 6 3.5-6 3.5z"/></svg>',photo:'<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m4 17 5-5 3 3 3-4 5 6"/></svg>',bookmark:'<svg viewBox="0 0 24 24"><path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-4-6 4z"/></svg>'};
  tabData.forEach(([key,icon,label,items])=>{const b=el("button","tiktok-profile-tab");b.type="button";b.dataset.profileTab=key;b.setAttribute("aria-label",label);b.title=label;const glyph=el("span","tiktok-profile-tab-icon");glyph.innerHTML=tabSvgs[icon];b.append(glyph);b.addEventListener("click",()=>showTab(key));tabs.append(b)});
  wrap.append(tabs,grid);feed.append(wrap);showTab("posts");
 }catch(x){feed.replaceChildren(el("div","card empty-feed",x.message));const retry=el("button","primary-button","Try again");retry.addEventListener("click",renderProfile);feed.append(retry)}
}
async function renderInbox(){
 if(!currentUser){setPage("Inbox","Sign in to start conversations.");const b=el("button","primary-button","Sign in");b.addEventListener("click",()=>showAuth());feed.replaceChildren(b);return}
 setPage("Inbox","Private conversations with your creator community.");
 const shell=el("section","inbox-shell card"),head=el("div","inbox-heading"),title=el("div","inbox-title-block"),refresh=el("button","inbox-refresh","↻");
 title.append(el("span","inbox-kicker","YOUR COMMUNITY"),el("h2","","Messages"),el("p","","Your private conversations, all in one place."));
 refresh.type="button";refresh.setAttribute("aria-label","Refresh conversations");refresh.addEventListener("click",load);head.append(title,refresh);
 const stats=el("div","inbox-summary"),total=el("div","inbox-summary-card"),unread=el("div","inbox-summary-card");
 total.append(el("small","","CONVERSATIONS"),el("strong","","—"));unread.append(el("small","","UNREAD MESSAGES"),el("strong","","—"));stats.append(total,unread);
 const searchWrap=el("div","inbox-search-wrap"),searchIcon=el("span","inbox-search-symbol","⌕"),search=el("input","inbox-search");search.placeholder="Search creators by name or username";search.type="search";search.autocomplete="off";searchWrap.append(searchIcon,search);
 const results=el("div","inbox-search-results"),filterbar=el("div","inbox-filterbar"),allBtn=el("button","inbox-filter active","All"),unreadBtn=el("button","inbox-filter","Unread"),list=el("div","conversation-list"),empty=el("div","inbox-empty");
 allBtn.type=unreadBtn.type="button";filterbar.append(el("strong","","Recent chats"),allBtn,unreadBtn);
 let conversations=[],showUnread=false,searchTimer;
 allBtn.addEventListener("click",()=>{showUnread=false;allBtn.classList.add("active");unreadBtn.classList.remove("active");draw()});
 unreadBtn.addEventListener("click",()=>{showUnread=true;unreadBtn.classList.add("active");allBtn.classList.remove("active");draw()});
 function draw(){
  const shown=conversations.filter(c=>!showUnread||Number(c.unread_count)>0);
  list.replaceChildren();
  shown.forEach(c=>{
   const row=el("button","conversation-row"+(Number(c.unread_count)>0?" conversation-row-unread":""));row.type="button";
   const av=el("div","avatar avatar-me conversation-avatar");setAvatar(av,{displayName:c.display_name,avatarKey:c.avatar_key});
   const info=el("span","conversation-info"),top=el("span","conversation-topline");
   top.append(el("strong","",c.display_name||c.username),el("small","",c.last_message_at?new Date(String(c.last_message_at).replace(" ","T")+"Z").toLocaleDateString(undefined,{month:"short",day:"numeric"}):""));
   const preview=el("span","conversation-last",c.last_message||"Start chatting");
   info.append(top,el("small","conversation-handle","@"+c.username),preview);
   row.append(av,info);
   if(Number(c.unread_count)>0)row.append(el("span","conversation-unread",Number(c.unread_count)>99?"99+":String(c.unread_count)));
   row.addEventListener("click",()=>renderConversation(c.username));list.append(row)
  });
  empty.hidden=shown.length>0;
  empty.replaceChildren(el("span","inbox-empty-icon",showUnread?"✓":"✉"),el("strong","",showUnread?"You're all caught up":"No conversations yet"),el("small","",showUnread?"You have no unread messages right now.":"Search for a creator above to start your first conversation."));
  allBtn.textContent="All · "+conversations.length;
  const unreadTotal=conversations.reduce((sum,c)=>sum+Number(c.unread_count||0),0);
  unreadBtn.textContent="Unread · "+unreadTotal;
  total.querySelector("strong").textContent=String(conversations.length);
  unread.querySelector("strong").textContent=String(unreadTotal);
 }
 async function load(){
  refresh.disabled=true;list.replaceChildren(el("p","muted","Loading your conversations…"));
  try{const d=await api("/api/conversations");conversations=d.conversations||[];draw()}
  catch(x){list.replaceChildren(el("p","muted",x.message))}
  finally{refresh.disabled=false}
 }
 search.addEventListener("input",()=>{
  clearTimeout(searchTimer);searchTimer=setTimeout(async()=>{
   const query=search.value.trim();results.replaceChildren();if(!query)return;
   try{
    const d=await api("/api/discover?q="+encodeURIComponent(query));
    (d.creators||[]).filter(x=>x.username!==currentUser.username).slice(0,6).forEach(p=>{
     const b=el("button","inbox-search-result"),av=el("div","avatar avatar-me");setAvatar(av,{displayName:p.display_name,avatarKey:p.avatar_key});
     const copy=el("span","inbox-search-result-copy");copy.append(el("strong","",p.display_name),el("small","","@"+p.username));b.append(av,copy);
     b.addEventListener("click",()=>renderConversation(p.username));results.append(b)
    });
    if(!results.children.length)results.append(el("small","muted","No creators found."));
   }catch(x){results.replaceChildren(el("small","muted",x.message))}
  },250)
 });
 shell.append(head,stats,searchWrap,results,filterbar,list,empty);feed.replaceChildren(shell);await load()
}
async function renderConversation(username){
 if(!currentUser){showAuth();return}
 currentView="inbox";setNavActive("inbox");setPage("Messages","Private conversation on TIKBOOK.");feed.replaceChildren(el("p","muted","Opening conversation…"));
 try{
  const d=await api("/api/messages/"+encodeURIComponent(username));
  const shell=el("section","chat-shell card"),head=el("div","chat-head"),back=el("button","chat-back","‹");
  back.type="button";back.setAttribute("aria-label","Back to inbox");back.addEventListener("click",renderInbox);
  const av=el("div","avatar avatar-me chat-avatar");setAvatar(av,{displayName:d.creator.display_name,avatarKey:d.creator.avatar_key});
  const name=el("div","chat-person");name.append(el("strong","",d.creator.display_name),el("small","","@"+d.creator.username));
  const profile=el("button","chat-profile-link","View profile");profile.type="button";profile.addEventListener("click",()=>openCreator(d.creator.username));
  const person=el("div","chat-person-wrap");person.append(av,name);head.append(back,person,profile);
  const messages=el("div","chat-messages"),items=d.messages||[];let previousDay="";
  function messageDate(value){const raw=String(value||"").replace(" ","T"),date=new Date(raw.endsWith("Z")||/[+-]\\d\\d:\\d\\d$/.test(raw)?raw:raw+"Z");return Number.isNaN(date.getTime())?null:date}
  function dayLabel(date){const now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate()),day=new Date(date.getFullYear(),date.getMonth(),date.getDate()),diff=Math.round((today-day)/86400000);return diff===0?"Today":diff===1?"Yesterday":date.toLocaleDateString(undefined,{month:"long",day:"numeric",year:date.getFullYear()!==now.getFullYear()?"numeric":undefined})}
  items.forEach(m=>{
   const date=messageDate(m.created_at),day=date?dayLabel(date):"";
   if(day&&day!==previousDay){messages.append(el("div","chat-day-divider",day));previousDay=day}
   const mine=m.sender_id===currentUser.id,bubble=el("div",mine?"chat-bubble mine":"chat-bubble"),time=el("small","chat-message-time",date?date.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):"");
   bubble.append(el("p","",m.body),time);messages.append(bubble)
  });
  if(!items.length)messages.append(el("div","chat-first-note", "Say hello and start the conversation."));
  const form=el("form","chat-compose"),emoji=el("button","chat-emoji","☺"),input=el("input","chat-input"),send=el("button","chat-send","➤");
  emoji.type="button";emoji.setAttribute("aria-label","Add emoji");emoji.addEventListener("click",()=>{input.value+=(input.value?" ":"")+"😊";input.focus()});
  input.placeholder="Write a message…";input.maxLength=2000;input.autocomplete="off";send.type="submit";send.setAttribute("aria-label","Send message");form.append(emoji,input,send);
  form.addEventListener("submit",async e=>{
   e.preventDefault();const body=input.value.trim();if(!body)return;
   send.disabled=true;input.disabled=true;
   try{await api("/api/messages/"+encodeURIComponent(username),{method:"POST",body:JSON.stringify({body})});input.value="";await renderConversation(username)}
   catch(x){alert(x.message)}
   finally{send.disabled=false;input.disabled=false}
  });
  shell.append(head,messages,form);feed.replaceChildren(shell);messages.scrollTop=messages.scrollHeight;input.focus()
 }catch(x){feed.replaceChildren(el("div","card empty-feed",x.message));const b=el("button","primary-button","Back to inbox");b.addEventListener("click",renderInbox);feed.append(b)}
}
async function renderCreatorGrowth(){
 if(!currentUser){showAuth();return}
 setPage("Creator Growth Centre","Use your real post activity to understand what is working.");
 feed.replaceChildren(el("p","muted","Loading your growth insights…"));
 try{
  const d=await api("/api/creator/growth"),wrap=el("div","analytics-wrap"),summary=el("div","analytics-grid");
  const metric=(label,value,sub)=>{const c=el("section","card analytics-metric");c.append(el("small","",label),el("strong","",Number(value||0).toLocaleString()),el("span","",sub));summary.append(c)};
  metric("Views · last 7 days",d.views_last_7_days,"Across your public posts");
  metric("Content formats",(d.formats||[]).length,"Formats with published posts");
  metric("Posts with engagement",(d.engaging_posts||[]).filter(p=>Number(p.likes||0)+Number(p.comments||0)+Number(p.shares||0)>0).length,"Among your top five posts");
  wrap.append(summary);
  const daily=el("section","card monetization-eligibility");daily.append(el("h3","","Your daily views · last 7 days"),el("p","muted","These are recorded views, not unique viewers."));
  const chart=el("div","growth-bars");chart.style.cssText="display:flex;align-items:flex-end;gap:8px;min-height:150px;padding:14px 4px 4px";
  const days=d.daily_views||[],max=Math.max(1,...days.map(x=>Number(x.views||0)));
  for(const item of days){const col=el("div","growth-bar-column");col.style.cssText="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:7px;min-width:0;height:145px";const value=el("strong","",Number(item.views||0).toLocaleString());value.style.fontSize="11px";const bar=el("div","growth-bar");bar.style.cssText="width:100%;max-width:38px;min-height:3px;height:"+Math.max(3,Math.round(Number(item.views||0)/max*100))+"px;border-radius:7px 7px 2px 2px;background:var(--accent,#5b6cff)";const day=el("small","",String(item.day||"").slice(5));day.style.fontSize="10px";col.append(value,bar,day);chart.append(col)}
  if(!days.length)daily.append(el("p","muted","No daily view activity has been recorded in this period yet."));else daily.append(chart);
  wrap.append(daily);
  const formats=el("section","card monetization-eligibility");formats.append(el("h3","","Performance by content format"),el("p","muted","Compare recorded activity across your published formats."));
  const formatList=el("div","analytics-top-list");
  (d.formats||[]).forEach(x=>{const row=el("div","analytics-top-item"),left=el("div","analytics-post-copy"),right=el("div","analytics-post-stats");left.append(el("strong","",String(x.media_type||"Content").replace(/^./,c=>c.toUpperCase())),el("small","",Number(x.posts||0).toLocaleString()+" published posts"));right.append(el("strong","",Number(x.views||0).toLocaleString()+" views"),el("small","",Number(x.likes||0).toLocaleString()+" likes · "+Number(x.comments||0).toLocaleString()+" comments"));row.append(left,right);formatList.append(row)});
  if(!(d.formats||[]).length)formatList.append(el("p","muted","Publish public posts to start comparing formats."));formats.append(formatList);wrap.append(formats);
  const tips=el("section","card monetization-eligibility");tips.append(el("h3","","Growth suggestions"));
  const best=(d.engaging_posts||[])[0],topFormat=(d.formats||[])[0];
  const addTip=(head,body)=>{const item=el("div","analytics-top-item"),copy=el("div","analytics-post-copy");copy.append(el("strong","",head),el("small","",body));item.append(copy);tips.append(item)};
  if(best&&Number(best.likes||0)+Number(best.comments||0)+Number(best.shares||0)>0)addTip("Study your strongest post","Your most-interacted-with post has "+Number(best.likes||0)+" likes, "+Number(best.comments||0)+" comments and "+Number(best.shares||0)+" reposts. Try another post on a related topic or format.");
  else addTip("Start a repeatable content test","Publish a few public posts on related topics, then compare their views and interactions here. There is not enough engagement data to identify a winning topic yet.");
  if(topFormat)addTip("Compare your content formats",String(topFormat.media_type||"Content")+" currently leads by total recorded views ("+Number(topFormat.views||0).toLocaleString()+"). Compare views per post too before deciding it performs better.");
  addTip("Give viewers a reason to respond","Use a clear opening, one main idea and a natural question or invitation to comment. Review the results after publishing.");
  addTip("Build a consistent schedule","Choose a posting rhythm you can maintain. TIKBOOK does not yet have enough historical data to recommend a reliable best posting time.");
  wrap.append(tips);
  const note=el("p","analytics-note","Insights use activity recorded on TIKBOOK. They do not guarantee reach or growth. Daily totals and format comparisons may include repeat views.");wrap.append(note);
  const refresh=el("button","secondary-button","Refresh insights");refresh.addEventListener("click",renderCreatorGrowth);wrap.append(refresh);
  feed.replaceChildren(wrap);
 }catch(e){feed.replaceChildren(el("div","card empty-feed",e.message));const retry=el("button","primary-button","Try again");retry.addEventListener("click",renderCreatorGrowth);feed.append(retry)}
}
async function renderCreatorAnalytics(){if(!currentUser){showAuth();return}setPage("Creator analytics","Understand how your TIKBOOK content is performing.");feed.replaceChildren(el("p","muted","Loading your creator insights…"));try{const d=await api("/api/creator/analytics"),t=d.totals||{},wrap=el("div","analytics-wrap"),grid=el("div","analytics-grid");const metric=(label,value,sub)=>{const c=el("div","card analytics-metric");c.append(el("small","",label),el("strong","",Number(value||0).toLocaleString()),el("span","",sub));grid.append(c)};metric("Video views",t.views,"All public posts");metric("Views · last 7 days",d.views_last_7_days,"Recent viewing activity");metric("Likes",t.likes,"Across your posts");metric("Comments",t.comments,"Community responses");metric("Shares / reposts",t.shares,"Reposts on TIKBOOK");metric("Followers",d.followers,"Current audience");metric("Published posts",t.post_count,"Public posts");wrap.append(grid);wrap.append(el("h2","analytics-section-title","Top-performing posts"));const list=el("div","analytics-top-list");(d.top_posts||[]).forEach((p,i)=>{const row=el("div","card analytics-top-item"),left=el("div","analytics-post-copy");left.append(el("strong","",String(i+1)+". "+(p.body||"Media post").slice(0,85)),el("small","",p.media_type==="video"?"Video":"Post"));const right=el("div","analytics-post-stats");right.append(el("strong","",Number(p.views||0).toLocaleString()+" views"),el("small","",Number(p.likes||0).toLocaleString()+" likes · "+Number(p.comments||0).toLocaleString()+" comments"));row.append(left,right);list.append(row)});if(!(d.top_posts||[]).length)list.append(el("div","card empty-feed","Publish your first post to start seeing performance insights."));wrap.append(list);const note=el("p","analytics-note","Views are counted after a video is watched for at least 2 seconds. Current follower count is shown; historical follower-growth tracking will be added after follow-event history is introduced.");wrap.append(note);feed.replaceChildren(wrap)}catch(x){feed.replaceChildren(el("div","card empty-feed",x.message));const retry=el("button","primary-button","Try again");retry.addEventListener("click",renderCreatorAnalytics);feed.append(retry)}}
async function renderCreatorMonetization(){
 if(!currentUser){showAuth();return}
 setPage("Creator monetization","Track your creator progress and future earning status.");
 feed.replaceChildren(el("p","muted","Loading your creator progress…"));
 try{
  const [analytics,eligibility]=await Promise.all([api("/api/creator/analytics"),api("/api/creator/eligibility")]);
  const t=analytics.totals||{},m=eligibility.metrics||{},p=eligibility.program||{},wrap=el("div","monetization-wrap");
  const intro=el("section","card monetization-hero");
  intro.append(el("span","monetization-kicker","TIKBOOK CREATOR PROGRAM"),el("h2","","Build your audience. Get ready to earn."),el("p","","Your creator programme is being prepared. These are draft eligibility targets only; they are not official rules and no creator payouts are enabled."));
  const status=el("div","monetization-status");status.append(el("span","monetization-status-dot"),el("strong","","Programme rules are still in draft"),el("small","","No eligible earnings or payout balance is being calculated."));
  intro.append(status);wrap.append(intro);
  const grid=el("div","analytics-grid");
  const metric=(label,value,sub)=>{const c=el("section","card analytics-metric");c.append(el("small","",label),el("strong","",Number(value||0).toLocaleString()),el("span","",sub));grid.append(c)};
  metric("Total post views",t.views,"Recorded views on your public posts");
  metric("Views · last 7 days",analytics.views_last_7_days,"Recent audience activity");
  metric("Followers",analytics.followers,"Your current audience");
  metric("Published posts",t.post_count,"Public posts on TIKBOOK");
  wrap.append(el("h3","analytics-section-title","Your creator performance"),grid);
  const targets=el("section","card monetization-eligibility");
  targets.append(el("h3","","Draft eligibility progress"),el("p","muted","The targets below are internal proposals and may change before the programme launches."));
  const progress=(label,current,target)=>{const row=el("div","eligibility-progress"),top=el("div","eligibility-progress-top");top.append(el("strong","",label),el("span","",Number(current||0).toLocaleString()+" / "+Number(target||0).toLocaleString()));const track=el("div","eligibility-track"),bar=el("span","eligibility-bar");bar.style.width=Math.min(100,Math.max(0,(Number(current||0)/Math.max(1,Number(target||0)))*100))+"%";track.append(bar);row.append(top,track);targets.append(row)};
  progress("Followers",m.followers,p.minFollowers||1000);
  progress("Qualified views · last 30 days",m.views30Days,p.minViews30Days||10000);
  progress("Public posts",m.publicPosts,p.minPublicPosts||10);
  progress("Account age (days)",m.accountAgeDays,p.minAccountAgeDays||30);
  targets.append(el("p","muted","Draft qualified views count unique signed-in accounts that watch at least 5 seconds. Your own views, blocked accounts and anonymous guest views do not count toward this draft target. This is an initial safeguard, not a guarantee against all fake engagement."));
  const verify=el("p","muted",p.requireVerified?"A verified creator badge is included in the draft targets.":"Creator verification is not currently included in the draft targets.");targets.append(verify);
  wrap.append(targets);
  const earnings=el("section","card monetization-earnings"),top=el("div","monetization-earnings-top");top.append(el("div","","Estimated earnings"),el("strong","","Not available"));earnings.append(top,el("p","muted","TIKBOOK has not published eligible-view definitions or revenue rates. Ordinary views are performance statistics only and do not represent money owed."));
  const payout=el("div","monetization-payout");payout.append(el("div","","Payout status"),el("strong","","Disabled"),el("small","","Payment provider, payout country support and creator payment verification are not configured."));
  wrap.append(earnings,payout,el("p","analytics-note","TIKBOOK will announce final rules, eligible-view criteria, supported countries, revenue rates and payment terms before monetization begins."));
  feed.replaceChildren(wrap);
 }catch(x){feed.replaceChildren(el("div","card empty-feed",x.message));const retry=el("button","primary-button","Try again");retry.addEventListener("click",renderCreatorMonetization);feed.append(retry)}
}
async function renderCreatorReview(){
 if(!currentUser||String(currentUser.username||"").toLowerCase()!=="biberkiller"){setPage("Access restricted","This review is private to the TIKBOOK owner.");feed.replaceChildren(el("div","card empty-feed","You do not have permission to view this page."));return}
 setPage("Creator programme review","Private review of qualified creator activity over the last 30 days.");
 feed.replaceChildren(el("p","muted","Loading creator programme review…"));
 try{
  const d=await api("/api/admin/creator-review"),t=d.totals||{},wrap=el("div","monetization-wrap"),grid=el("div","analytics-grid");
  const metric=(label,value,sub)=>{const c=el("section","card analytics-metric");c.append(el("small","",label),el("strong","",Number(value||0).toLocaleString()),el("span","",sub));grid.append(c)};
  metric("Qualified views",t.qualified_views,"Unique signed-in account views · 30 days");
  metric("Creators with qualified views",t.creators,"Public creators in this period");
  metric("Public posts viewed",t.posts,"Posts with qualified activity");
  wrap.append(el("section","card monetization-hero", "Creator programme review"),grid);
  const panel=el("section","card monetization-eligibility");panel.append(el("h3","","Top creators · last 30 days"),el("p","muted","This is an internal activity report, not an earnings statement or payout ledger."));
  const list=el("div","analytics-top-list");
  (d.top_creators||[]).forEach((c,i)=>{const row=el("div","analytics-top-item"),left=el("div","analytics-post-copy"),right=el("div","analytics-post-stats");left.append(el("strong","",String(i+1)+". @"+c.username),el("small","",Number(c.public_posts||0).toLocaleString()+" public posts with views"));right.append(el("strong","",Number(c.qualified_views||0).toLocaleString()+" qualified views"),el("small","",c.last_qualified_view?"Last activity: "+new Date(c.last_qualified_view).toLocaleDateString():""));row.append(left,right);list.append(row)});
  if(!(d.top_creators||[]).length)list.append(el("p","muted","No qualified creator views have been recorded in the last 30 days."));
  panel.append(list);wrap.append(panel);
  const note=el("p","analytics-note","Programme status: "+String(d.program_status||"draft").toUpperCase()+". Qualified-view filters are an initial quality safeguard, not guaranteed fraud detection. Monetization and payouts remain disabled.");
  wrap.append(note);
  const refresh=el("button","secondary-button","Refresh review");refresh.addEventListener("click",renderCreatorReview);wrap.append(refresh);
  feed.replaceChildren(wrap);
 }catch(e){feed.replaceChildren(el("div","card empty-feed",e.message));const retry=el("button","primary-button","Try again");retry.addEventListener("click",renderCreatorReview);feed.append(retry)}
}
async function renderCreatorProgramAdmin(){
 if(!currentUser||String(currentUser.username||"").toLowerCase()!=="biberkiller"){setPage("Access restricted","This programme control is private to the TIKBOOK owner.");feed.replaceChildren(el("div","card empty-feed","You do not have permission to view this page."));return}
 setPage("Creator programme rules","Configure proposed eligibility targets. Saving keeps them in draft.");
 feed.replaceChildren(el("p","muted","Loading programme settings…"));
 try{
  const d=await api("/api/admin/creator-program"),p=d.program||{},wrap=el("div","monetization-wrap");
  const intro=el("section","card monetization-hero");intro.append(el("span","monetization-kicker","OWNER CONTROL · DRAFT ONLY"),el("h2","","Creator eligibility settings"),el("p","","These are proposed entry requirements, not published creator terms. Saving does not activate monetization, calculate earnings or enable payouts."));wrap.append(intro);
  const form=el("form","card creator-program-form");
  const field=(label,key,value,min,max)=>{const l=el("label","verification-field",label),input=el("input","verification-input");input.type="number";input.min=String(min);input.max=String(max);input.step="1";input.required=true;input.value=String(value??"");l.append(input);form.append(l);return input};
  const followers=field("Minimum followers","minFollowers",p.minFollowers,1,100000000);
  const views=field("Minimum public post views in the last 30 days","minViews30Days",p.minViews30Days,1,1000000000);
  const posts=field("Minimum number of public posts","minPublicPosts",p.minPublicPosts,1,1000000);
  const age=field("Minimum account age (days)","minAccountAgeDays",p.minAccountAgeDays,1,36500);
  const verifyLabel=el("label","creator-program-check"),verified=el("input","");verified.type="checkbox";verified.checked=Boolean(p.requireVerified);verifyLabel.append(verified,el("span","","Require creator verification badge"));form.append(verifyLabel);
  const note=el("p","muted","Suggested starting targets: 1,000 followers, 10,000 views in 30 days, 10 public posts and an account at least 30 days old. You can change these before any official announcement.");
  const status=el("p","verification-message",""),save=el("button","primary-button","Save draft requirements");save.type="submit";form.append(note,status,save);
  form.addEventListener("submit",async e=>{e.preventDefault();save.disabled=true;status.textContent="Saving draft…";try{const result=await api("/api/admin/creator-program",{method:"PATCH",body:JSON.stringify({minFollowers:Number(followers.value),minViews30Days:Number(views.value),minPublicPosts:Number(posts.value),minAccountAgeDays:Number(age.value),requireVerified:verified.checked})});status.textContent=result.message||"Draft saved.";save.disabled=false}catch(err){status.textContent=err.message;save.disabled=false}});
  wrap.append(form);
  const warning=el("p","analytics-note","Not included yet: eligible-view fraud checks, content originality review, revenue rates, tax handling, supported payout countries, payment provider setup or cash withdrawals. Do not announce payments until these are implemented and legally reviewed.");wrap.append(warning);
  feed.replaceChildren(wrap);
 }catch(e){feed.replaceChildren(el("div","card empty-feed",e.message))}
}
async function renderPublicAnnouncements(){
 try{
  const data=await api("/api/announcements");
  const items=Array.isArray(data.announcements)?data.announcements:[];
  if(!items.length)return;
  const banner=el("section","tikbook-announcement");
  banner.setAttribute("aria-label","TIKBOOK platform announcement");
  banner.append(el("span","founder-kicker","✦ TIKBOOK UPDATE"));
  banner.append(el("h3","",items[0].title||"Announcement"));
  banner.append(el("p","",items[0].body||""));
  const date=items[0].created_at?new Date(String(items[0].created_at).replace(" ","T")+"Z").toLocaleDateString():"";
  if(date)banner.append(el("small","muted","Posted "+date));
  feed.prepend(banner);
 }catch(error){console.warn("Announcements unavailable",error.message)}
}

async function renderFounderContentManager(){
 if(!currentUser||String(currentUser.username||"").toLowerCase()!=="biberkiller"){setPage("Access restricted","Founder tools are private.");feed.replaceChildren(el("div","card empty-feed","You do not have permission to manage founder content."));return}
 setPage("Founder Content Manager","Prepare featured placements and platform announcements. Everything stays private until a future publishing release.");
 feed.replaceChildren(el("p","muted","Loading your content drafts…"));
 try{
  const data=await api("/api/admin/founder-content"),wrap=el("div","founder-content-manager");
  const intro=el("section","card founder-content-intro");intro.append(el("span","founder-kicker","PRIVATE OWNER WORKSPACE"),el("h2","","Shape what the community sees"),el("p","","Choose your own public posts for a future featured section, and prepare announcements for review. Saving here does not publish anything to the public feed."));wrap.append(intro);
  const feature=el("section","card founder-content-panel");feature.append(el("h2","","Featured post drafts"),el("p","muted","Select one of your public posts to prepare a featured placement."));
  const featureForm=el("form","founder-content-form"),select=el("select","founder-content-select");select.name="postId";select.required=true;
  const placeholder=el("option","","Choose one of your public posts");placeholder.value="";select.append(placeholder);
  (data.posts||[]).forEach(p=>{const option=el("option","",(p.body||"Media post").slice(0,90)+" · "+new Date(String(p.created_at||"").replace(" ","T")+"Z").toLocaleDateString());option.value=p.id;select.append(option)});
  const add=el("button","primary-button","Save featured draft");add.type="submit";featureForm.append(select,add);featureForm.addEventListener("submit",async e=>{e.preventDefault();if(!select.value)return;add.disabled=true;try{const result=await api("/api/admin/founder-content",{method:"POST",body:JSON.stringify({kind:"featured_post",postId:select.value})});alert(result.message);await renderFounderContentManager()}catch(err){alert(err.message);add.disabled=false}});feature.append(featureForm);wrap.append(feature);
  const announcement=el("section","card founder-content-panel");announcement.append(el("h2","","Platform announcement draft"),el("p","muted","Write a message for a future TIKBOOK announcement area. It will not be sent or displayed publicly."));
  const form=el("form","founder-content-form"),title=el("input","founder-content-input"),body=el("textarea","founder-content-textarea"),save=el("button","primary-button","Save announcement draft");title.placeholder="Announcement title";title.maxLength=100;title.required=true;body.placeholder="Write your announcement…";body.maxLength=2000;body.required=true;save.type="submit";form.append(title,body,save);form.addEventListener("submit",async e=>{e.preventDefault();save.disabled=true;try{const result=await api("/api/admin/founder-content",{method:"POST",body:JSON.stringify({kind:"announcement",title:title.value,body:body.value})});alert(result.message);await renderFounderContentManager()}catch(err){alert(err.message);save.disabled=false}});announcement.append(form);wrap.append(announcement);
  const saved=el("section","founder-content-saved");saved.append(el("h2","","Saved private drafts"));
  if(!data.items?.length)saved.append(el("div","card empty-feed","No founder content drafts yet."));
  (data.items||[]).forEach(item=>{const card=el("article","card founder-content-item"),head=el("div","founder-content-item-head");head.append(el("span","founder-content-type",item.kind==="featured_post"?"FEATURED POST":"ANNOUNCEMENT"),el("span","founder-content-status",item.status==="queued"?"LIVE · PUBLIC":"PRIVATE DRAFT"));card.append(head);
   if(item.kind==="announcement"){card.append(el("strong","",item.title),el("p","",item.body))}else{const post=(data.posts||[]).find(p=>p.id===item.post_id);card.append(el("strong","",post?.body||"Selected post"),el("small","muted","Post ID: "+item.post_id))}
   if(item.kind==="announcement"){const publish=el("button",item.status==="queued"?"market-button":"primary-button",item.status==="queued"?"Move to drafts":"Publish now");publish.type="button";publish.addEventListener("click",async()=>{const action=item.status==="queued"?"unpublish":"publish";if(!confirm(action==="publish"?"Publish this announcement to the TIKBOOK home feed?":"Move this announcement back to private drafts?"))return;publish.disabled=true;try{const result=await api("/api/admin/founder-content",{method:"POST",body:JSON.stringify({action,id:item.id})});alert(result.message);await renderFounderContentManager()}catch(err){alert(err.message);publish.disabled=false}});card.append(publish)}
   const remove=el("button","founder-draft-remove","Remove");remove.type="button";remove.addEventListener("click",async()=>{if(!confirm("Remove this content item? If it is live, it will disappear from the public feed."))return;remove.disabled=true;try{await api("/api/admin/founder-content",{method:"DELETE",body:JSON.stringify({id:item.id})});await renderFounderContentManager()}catch(err){alert(err.message);remove.disabled=false}});card.append(remove);saved.append(card)
  });wrap.append(saved);
  const back=el("button","market-button","← Back to Founder Dashboard");back.type="button";back.addEventListener("click",renderFounderDashboard);wrap.append(back);feed.replaceChildren(wrap);
 }catch(err){feed.replaceChildren(el("div","card empty-feed",err.message));const retry=el("button","primary-button","Try again");retry.addEventListener("click",renderFounderContentManager);feed.append(retry)}
}
async function renderTikbookStudio(){
 if(!currentUser||String(currentUser.username||"").toLowerCase()!=="biberkiller"){setPage("Access restricted","Private to the TIKBOOK owner.");feed.replaceChildren(el("div","card empty-feed","Access denied"));return}
 setPage("TIKBOOK Studio","Private creator controls. Published Studio posts are public to everyone.");
 const wrap=el("div","studio-workspace"),box=el("section","card studio-hero");
 const accountPanel=el("section","card studio-account-panel");
 accountPanel.append(el("div","studio-account-kicker","PUBLIC SHOWCASE ACCOUNT"),el("h2","","@tikbookstudio"),el("p","","This is the public demo creator. Its published posts and Reels are visible to the TIKBOOK community; this control panel remains private to the owner."));
 const accountStats=el("div","studio-account-stats"),accountStatus=el("p","analytics-note","Loading public showcase details…");
 const stat=(label,value)=>{const item=el("div","studio-account-stat");item.append(el("strong","",Number(value||0).toLocaleString()),el("small","",label));accountStats.append(item)};
 const accountActions=el("div","studio-account-actions"),profileBtn=el("button","market-button","View public Studio profile"),reelsBtn=el("button","market-button","Open public Reels");
 profileBtn.type=reelsBtn.type="button";profileBtn.addEventListener("click",()=>{location.href=location.origin+"/?profile=tikbookstudio"});reelsBtn.addEventListener("click",()=>renderView("reels"));accountActions.append(profileBtn,reelsBtn);
 accountPanel.append(accountStats,accountStatus,accountActions);wrap.append(accountPanel);
 api("/api/users/tikbookstudio").then(d=>{const p=d.profile;if(!p)throw new Error("Showcase profile not found");stat("Public posts",p.post_count);stat("Followers",p.followers);stat("Following",p.following);accountStatus.textContent="Profile visibility: public · Demo content is published to everyone."}).catch(()=>{accountStatus.textContent="Public profile details could not be loaded right now. You can still open the profile link."});
 box.append(el("h2","","AI video production desk"),el("p","","Generate a script and video prompt, then create and schedule a public Reel."));
 const form=el("form","card studio-form"),topic=el("input","verification-input"),script=el("textarea","verification-input"),caption=el("textarea","verification-input"),status=el("p","verification-message","");
 topic.placeholder="Enter your video topic";topic.required=true;
 script.rows=10;script.placeholder="AI script and video prompt";
 caption.rows=3;caption.placeholder="Public Reel caption and hashtags";
 const gen=el("button","primary-button","Generate AI script");gen.type="submit";
 form.append(el("label","verification-field","Video topic"),topic,gen,status,el("label","verification-field","AI script"),script,el("label","verification-field","Public caption"),caption);
 form.addEventListener("submit",async e=>{e.preventDefault();gen.disabled=true;status.textContent="Generating…";try{const d=await api("/api/admin/ai-script",{method:"POST",body:JSON.stringify({topic:topic.value,format:"TIKBOOK short-form video",language:"Nigerian Pidgin and English",tone:"energetic, entertaining and family-friendly"})});script.value=d.content||"";caption.value=topic.value+" #TIKBOOK #TIKBOOKStudio #Reels";link.href="https://www.airesearchplus.com/open/video?k=video&prompt="+encodeURIComponent("Create an original vertical 9:16 short-form video for TIKBOOK based on this topic: "+topic.value+". Follow this production script and video prompt: "+script.value+". Use original visuals and original sound only.");status.textContent=d.notice||"Script ready."}catch(x){status.textContent=x.message}finally{gen.disabled=false}});
 const link=el("a","market-button studio-ai-link","Open AI Video Creator ↗");link.href="https://www.airesearchplus.com/open/video?k=video&prompt=Create%20a%20polished%2C%20energetic%20vertical%209%3A16%20social-media%20launch%20Reel%20for%20TIKBOOK%2C%20an%20original%20Nigerian-born%20social%20platform.%20Show%20a%20diverse%20group%20of%20young%20adult%20Nigerian%20creators%20filming%20short%20videos%2C%20dancing%2C%20making%20music%2C%20sharing%20photos%2C%20posting%20stories%2C%20chatting%20and%20discovering%20each%20other%27s%20content%20on%20modern%20smartphones.%20Include%20fast%20cinematic%20transitions%2C%20bright%20vivid%20colors%2C%20premium%20black-and-white%20TIKBOOK-inspired%20graphic%20accents%2C%20upbeat%20original%20Afrobeats-inspired%20instrumental%20music%20without%20copying%20any%20existing%20song%2C%20and%20a%20confident%20friendly%20voiceover%20in%20clear%20English%20with%20a%20light%20Nigerian%20tone.%20End%20with%20a%20clean%20logo-style%20title%20card%20reading%20exactly%3A%20TIKBOOK%20%E2%80%94%20CREATE.%20SHARE.%20CONNECT.%20Make%20it%20feel%20like%20a%20real%20high-quality%20app%20launch%20advertisement%2C%20with%20no%20fake%20app%20interface%20text%20or%20watermarks.&ratio=9:16&duration=5&title=TIKBOOK%20Demo%20Video";link.target="_blank";link.rel="noopener noreferrer";
 const schedule=el("form","card studio-form"),video=el("input","verification-input"),when=el("input","verification-input"),msg=el("p","verification-message",""),submit=el("button","primary-button","Schedule public Reel");video.type="url";video.required=true;video.placeholder="Direct HTTPS video link ending in .mp4";when.type="datetime-local";when.required=true;when.value=new Date(Date.now()+30*60000).toISOString().slice(0,16);submit.type="submit";
 schedule.append(el("h2","","Automatic public publishing"),el("label","verification-field","Direct video file URL"),video,el("label","verification-field","Publish date and time"),when,submit,msg);
 schedule.addEventListener("submit",async e=>{e.preventDefault();submit.disabled=true;msg.textContent="Scheduling…";try{const d=await api("/api/admin/auto-content",{method:"POST",body:JSON.stringify({videoUrl:video.value,caption:caption.value,scheduledAt:new Date(when.value).toISOString()})});msg.textContent="Scheduled for "+new Date(d.item.scheduled_at).toLocaleString()}catch(x){msg.textContent=x.message}finally{submit.disabled=false}});
 const back=el("button","market-button","Back to founder dashboard");back.type="button";back.addEventListener("click",renderFounderDashboard);
 wrap.append(box,form,link,el("p","analytics-note","The AI script step is free. The video maker opens separately; video generation needs an available provider plan or credits. Paste the finished MP4 link to schedule automatic publishing."),schedule,back);feed.replaceChildren(wrap);
}
async function renderFounderDashboard(){
 if(!currentUser||String(currentUser.username||"").toLowerCase()!=="biberkiller"){setPage("Access restricted","This private dashboard is available only to the TIKBOOK owner account.");feed.replaceChildren(el("div","card empty-feed","You do not have permission to view this page."));return}
 setPage("Founder Launch Dashboard","Private tools for introducing TIKBOOK to new creators.");
 feed.replaceChildren(el("p","muted","Loading your real account performance…"));
 try{
  const d=await api("/api/creator/analytics"),t=d.totals||{},wrap=el("div","analytics-wrap");
  const hero=el("section","card founder-hero");hero.append(el("span","founder-kicker","TIKBOOK · OWNER CONSOLE"),el("h2","","Launch your community"),el("p","","Feature your official posts, share the app and follow real audience activity. Preview figures below are examples only; they never change public post counts."));wrap.append(hero);
  const actions=el("div","founder-actions"),share=el("button","primary-button","Copy TIKBOOK app link"),profile=el("button","market-button","Open my public profile"),manage=el("button","market-button","Manage featured content");
  share.type=profile.type=manage.type="button";manage.addEventListener("click",renderFounderContentManager);share.addEventListener("click",async()=>{const link=location.origin+"/?ref=biberkiller";try{await navigator.clipboard.writeText(link);share.textContent="Link copied!";}catch{prompt("Copy your TIKBOOK launch link:",link)}});profile.addEventListener("click",()=>renderView("profile"));actions.append(share,profile,manage);wrap.append(actions);
  const grid=el("div","analytics-grid");const metric=(label,value,sub)=>{const c=el("div","card analytics-metric");c.append(el("small","",label),el("strong","",Number(value||0).toLocaleString()),el("span","",sub));grid.append(c)};
  metric("Real post views",t.views,"Counted TIKBOOK views");metric("Real likes",t.likes,"People who liked your posts");metric("Real shares",t.shares,"Actual reposts");metric("Real comments",t.comments,"Community responses");metric("Followers",d.followers,"Current followers");metric("Views · last 7 days",d.views_last_7_days,"Recent activity");wrap.append(el("h2","analytics-section-title","Your real performance"),grid);
  const topSection=el("section","founder-top-content"),topHead=el("div","founder-section-head");topHead.append(el("h2","","Top-performing posts"),el("span","","REAL RESULTS"));topSection.append(topHead);
  if(!d.top_posts?.length)topSection.append(el("div","card empty-feed","Your published posts will appear here once they start receiving views."));
  (d.top_posts||[]).forEach((p,index)=>{const card=el("article","card founder-post-row"),copy=el("div","founder-post-copy");copy.append(el("span","founder-post-rank","#"+(index+1)),el("strong","",String(p.body||"Your media post").trim().slice(0,90)),el("small","",new Date(String(p.created_at||"").replace(" ","T")+"Z").toLocaleDateString()));const stats=el("div","founder-post-stats");[["Views",p.views],["Likes",p.likes],["Comments",p.comments],["Reposts",p.shares]].forEach(([label,value])=>{const item=el("span","");item.append(el("b","",Number(value||0).toLocaleString()),el("small","",label));stats.append(item)});const link=el("button","founder-copy-post","Copy post link");link.type="button";link.addEventListener("click",async()=>{const url=location.origin+"/?post="+encodeURIComponent(p.id);try{await navigator.clipboard.writeText(url);link.textContent="Copied"}catch{prompt("Copy post link:",url)}});card.append(copy,stats,link);topSection.append(card)});
  wrap.append(topSection);
  const checklist=el("section","card founder-checklist");checklist.append(el("h2","","Your launch checklist"),el("p","muted","A practical path to bring the first creators onto TIKBOOK."));[["Complete your public profile","Add a clear profile photo, cover and short creator bio."],["Publish a welcome video","Explain what TIKBOOK is and invite people to join."],["Invite your first creators","Share your referral link with creators who will post consistently."],["Keep the community active","Post regularly and respond to early comments."]].forEach(([title,detail],i)=>{const row=el("div","founder-checklist-item"),num=el("span","founder-check-number",String(i+1));row.append(num,el("div","",title),el("small","",detail));checklist.append(row)});wrap.append(checklist);
  const tip=el("p","analytics-note","All dashboard performance figures come from recorded TIKBOOK activity. Public counters are not inflated. Advertising integrations, creator payouts and platform-wide featured announcements are not active yet.");wrap.append(tip);feed.replaceChildren(wrap);
 }catch(x){feed.replaceChildren(el("div","card empty-feed",x.message));const retry=el("button","primary-button","Try again");retry.addEventListener("click",renderFounderDashboard);feed.append(retry)}
}
let activeNotificationFilter="all";
function notificationCategory(type){if(type==="announcement")return"updates";if(type==="like")return"likes";if(type==="comment")return"comments";if(type==="follow"||type==="follow_request"||type==="follow_approved")return"follows";if(type==="message")return"messages";if(type==="mention")return"mentions";if(type==="order"||type==="order_update")return"orders";return"all"}
function updateNotificationBadges(count){const n=Math.max(0,Number(count)||0);document.querySelectorAll(".notification-count-badge").forEach(b=>{b.textContent=n>99?"99+":String(n);b.hidden=n===0});document.querySelectorAll("[data-notification-link]").forEach(b=>b.setAttribute("aria-label",n?("Notifications, "+n+" unread"):"Notifications"))}
async function refreshNotificationBadges(){if(!currentUser){updateNotificationBadges(0);return}try{const d=await api("/api/notifications");updateNotificationBadges(d.unreadCount)}catch{}}
function updateMessageBadges(count){const n=Math.max(0,Number(count)||0);document.querySelectorAll(".message-count-badge").forEach(b=>{b.textContent=n>99?"99+":String(n);b.hidden=n===0});document.querySelectorAll("[data-view=\"inbox\"]").forEach(b=>b.setAttribute("aria-label",n?("Inbox, "+n+" unread messages"):"Inbox"))}
async function refreshMessageBadges(){if(!currentUser){updateMessageBadges(0);return}try{const d=await api("/api/conversations");updateMessageBadges((d.conversations||[]).reduce((sum,c)=>sum+Number(c.unread_count||0),0))}catch{}}
async function renderNotifications(){
 if(!currentUser){showAuth();return}
 setPage("Notifications","Your activity, creator interactions and account updates.");
 feed.replaceChildren(el("p","muted","Loading your activity…"));
 try{
  const d=await api("/api/notifications"),items=d.notifications||[];
  updateNotificationBadges(d.unreadCount);
  feed.replaceChildren();
  const wrap=el("div","notification-center"),hero=el("section","notification-hero"),eyebrow=el("p","notification-eyebrow","YOUR ACTIVITY"),heading=el("h2","","Stay in the loop"),sub=el("p","","See what's happening with your posts, followers and shop.");
  const summary=el("div","notification-summary"),total=el("div","notification-summary-card"),unread=el("div","notification-summary-card");
  total.append(el("small","","RECENT ACTIVITY"),el("strong","",Number(items.length).toLocaleString()),el("span","","Notifications available"));
  unread.append(el("small","","UNREAD"),el("strong","",Number(d.unreadCount||0).toLocaleString()),el("span","","Need your attention"));
  summary.append(total,unread);hero.append(eyebrow,heading,sub,summary);
  const toolbar=el("div","notification-toolbar"),filters=el("div","notification-filters"),tools=el("div","notification-tools"),list=el("div","notification-list"),empty=el("div","notification-empty");
  const options=[["all","All"],["updates","TIKBOOK updates"],["likes","Likes"],["comments","Comments"],["follows","Follows"],["messages","Messages"],["mentions","Mentions"],["orders","Orders"]];
  let unreadOnly=false;
  const mark=el("button","notification-mark-read","✓ Mark all as read");mark.type="button";
  mark.disabled=Number(d.unreadCount||0)===0;
  mark.addEventListener("click",async()=>{
   mark.disabled=true;mark.textContent="Updating…";
   try{await api("/api/notifications/read",{method:"POST",body:JSON.stringify({all:true})});items.forEach(n=>{n.read_at=n.read_at||new Date().toISOString()});d.unreadCount=0;updateNotificationBadges(0);unread.querySelector("strong").textContent="0";draw()}
   catch(err){alert(err.message);mark.disabled=false;mark.textContent="✓ Mark all as read"}
  });
  const only=el("button","notification-unread-toggle","● Unread only");only.type="button";
  only.setAttribute("aria-pressed","false");
  only.addEventListener("click",()=>{unreadOnly=!unreadOnly;only.classList.toggle("active",unreadOnly);only.setAttribute("aria-pressed",String(unreadOnly));draw()});
  tools.append(only,mark);
  function relativeTime(value){
   const raw=String(value||"").replace(" ","T"),date=new Date(raw.endsWith("Z")||/[+-]\d\d:\d\d$/.test(raw)?raw:raw+"Z");
   if(Number.isNaN(date.getTime()))return String(value||"");
   const seconds=Math.max(0,Math.floor((Date.now()-date.getTime())/1000));
   if(seconds<60)return "Just now";
   if(seconds<3600)return Math.floor(seconds/60)+"m ago";
   if(seconds<86400)return Math.floor(seconds/3600)+"h ago";
   if(seconds<604800)return Math.floor(seconds/86400)+"d ago";
   return date.toLocaleDateString(undefined,{month:"short",day:"numeric",year:date.getFullYear()!==new Date().getFullYear()?"numeric":undefined});
  }
  function draw(){
   filters.replaceChildren();
   options.forEach(([key,label])=>{
    const count=key==="all"?items.length:items.filter(n=>notificationCategory(n.type)===key).length;
    const b=el("button","notification-filter"+(activeNotificationFilter===key?" active":""),label);
    b.type="button";b.setAttribute("aria-pressed",String(activeNotificationFilter===key));
    if(count)b.append(el("span","notification-filter-count",String(count)));
    b.addEventListener("click",()=>{activeNotificationFilter=key;draw()});filters.append(b)
   });
   const shown=items.filter(n=>(activeNotificationFilter==="all"||notificationCategory(n.type)===activeNotificationFilter)&&(!unreadOnly||!n.read_at));
   list.replaceChildren();
   let lastGroup="";
   shown.forEach(n=>{
    const stamp=new Date(String(n.created_at||"").replace(" ","T")+(String(n.created_at||"").endsWith("Z")?"":"Z"));
    const dayGap=Number.isNaN(stamp.getTime())?99:Math.floor((new Date().setHours(0,0,0,0)-new Date(stamp.getFullYear(),stamp.getMonth(),stamp.getDate()).getTime())/86400000);
    const group=dayGap<=0?"TODAY":dayGap===1?"YESTERDAY":"EARLIER";
    if(group!==lastGroup){list.append(el("div","notification-date-heading",group));lastGroup=group}
    const row=el("button","notification-item"+(n.read_at?"":" notification-unread"));
    row.type="button";row.setAttribute("aria-label",(n.read_at?"":"Unread notification: ")+(n.actor_display_name||"TIKBOOK")+" "+(n.message||""));
    const icon=n.type==="announcement"?"✦":n.type==="like"?"♥":n.type==="comment"?"▤":n.type==="follow"?"＋":n.type==="follow_request"||n.type==="follow_approved"?"♧":n.type==="message"?"✉":n.type==="mention"?"@":n.type==="order"||n.type==="order_update"?"▣":"↗";
    const iconWrap=el("span","notification-icon notification-icon-"+n.type,icon);
    const copy=el("span","notification-copy"),actor=el("strong","","");
    actor.append(el("span","notification-actor",n.actor_display_name||"TIKBOOK"),document.createTextNode(" "+(n.message||"sent you an update")));
    const meta=el("span","notification-meta");meta.append(el("small","",relativeTime(n.created_at)));
    if(!n.read_at)meta.append(el("span","notification-new-label","NEW"));
    copy.append(actor,meta);row.append(iconWrap,copy);
    if(!n.read_at)row.append(el("span","notification-unread-dot",""));
    row.addEventListener("click",async()=>{
     row.disabled=true;
     try{
      await api("/api/notifications/read",{method:"POST",body:JSON.stringify({id:n.id})});
      const wasUnread=!n.read_at;n.read_at=n.read_at||new Date().toISOString();
      if(wasUnread){d.unreadCount=Math.max(0,(Number(d.unreadCount)||0)-1);updateNotificationBadges(d.unreadCount);unread.querySelector("strong").textContent=String(d.unreadCount)}
      if(n.type==="follow_request"){await renderFollowRequests();return}
      if(n.type==="message"){await renderView("inbox");return}
      if(n.type==="order"||n.type==="order_update"){await renderOrders(n.type==="order"?"seller":"buyer");return}
      if(n.post_id){const p=await api("/api/posts/"+encodeURIComponent(n.post_id));feed.replaceChildren(postCard(p.post));setPage(n.type==="mention"?"You were mentioned":"Post activity","Open the post connected to this notification.");return}
      draw()
     }catch(err){alert(err.message);row.disabled=false}
    });
    list.append(row)
   });
   empty.replaceChildren(el("span","notification-empty-icon",unreadOnly?"✓":"◉"),el("strong","",unreadOnly?"You're all caught up":"Nothing to show here"),el("small","",unreadOnly?"There are no unread notifications in this view.":"New likes, comments, follows and updates will appear here."));
   empty.hidden=shown.length>0;list.hidden=shown.length===0;
   mark.disabled=Number(d.unreadCount||0)===0;mark.textContent=Number(d.unreadCount||0)===0?"✓ All caught up":"✓ Mark all as read";
  }
  toolbar.append(filters,tools);wrap.append(hero,toolbar,list,empty);feed.append(wrap);draw()
 }catch(err){
  feed.replaceChildren(el("div","card empty-feed",err.message));
  const retry=el("button","primary-button","Try again");retry.addEventListener("click",renderNotifications);feed.append(retry)
 }
}
function openAlertSettings(){const d=el("dialog","post-dialog alert-settings-dialog"),head=el("div","dialog-head");head.append(el("h2","","Sound and vibration"));const close=el("button","close-dialog","×");close.onclick=()=>d.close();head.append(close);const form=el("div","alert-settings-content");const makeToggle=(key,label,detail,defaultOn)=>{const row=el("label","alert-toggle-row"),input=el("input","");input.type="checkbox";input.checked=localStorage.getItem(key)==null?defaultOn:localStorage.getItem(key)==="true";input.addEventListener("change",()=>localStorage.setItem(key,String(input.checked)));const copy=el("span","");copy.append(el("strong","",label),el("small","",detail));row.append(input,copy);form.append(row);return input};makeToggle("tikbook_sound_enabled","Notification sound","Play a short chime for new activity while TIKBOOK is open.",true);makeToggle("tikbook_vibration_enabled","Vibration","Vibrate on supported Android phones.",true);const test=el("button","primary-button","Test sound and vibration");test.onclick=()=>{playTikbookAlert();vibrateTikbook()};form.append(test);const permission=el("button","settings-action","Enable browser notifications");permission.onclick=async()=>{if(!("Notification" in window)){alert("This browser does not support notifications.");return}const p=await Notification.requestPermission();alert(p==="granted"?"Browser notifications enabled while permission and browser support allow them.":"Notification permission was not granted.")};form.append(permission,el("p","muted","Browser alerts require permission. Sound and vibration work only while the website is active; background push alerts need a separate push-notification service."));d.append(head,form);document.body.append(d);d.showModal();d.addEventListener("close",()=>d.remove(),{once:true})}
function playTikbookAlert(){if(localStorage.getItem("tikbook_sound_enabled")==="false")return;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const c=new AC(),o=c.createOscillator(),g=c.createGain();o.type="sine";o.frequency.setValueAtTime(880,c.currentTime);o.frequency.setValueAtTime(1174,c.currentTime+.09);g.gain.setValueAtTime(.0001,c.currentTime);g.gain.exponentialRampToValueAtTime(.12,c.currentTime+.02);g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+.22);o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.24);o.onended=()=>c.close()}catch{}}
function vibrateTikbook(){if(localStorage.getItem("tikbook_vibration_enabled")==="false")return;try{navigator.vibrate?.([45,35,45])}catch{}}
let notificationWatcher=null,seenNotificationIds=new Set(),notificationPrimed=false;async function checkNewNotifications(){if(!currentUser){updateNotificationBadges(0);updateMessageBadges(0);return}try{await refreshMessageBadges();const d=await api("/api/notifications"),items=d.notifications||[];updateNotificationBadges(d.unreadCount);if(!notificationPrimed){items.forEach(n=>seenNotificationIds.add(n.id));notificationPrimed=true;return}const fresh=items.filter(n=>!seenNotificationIds.has(n.id));fresh.forEach(n=>seenNotificationIds.add(n.id));const freshUnread=fresh.filter(n=>!n.read_at);if(freshUnread.length){playTikbookAlert();vibrateTikbook();if(document.hidden&&"Notification" in window&&Notification.permission==="granted"&&tikbookSwRegistration){const latest=freshUnread[0];tikbookSwRegistration.showNotification("TIKBOOK",{body:String(latest.actor_display_name||"Someone")+" "+String(latest.message||"sent you an update"),icon:"/favicon.ico",tag:"tikbook-activity-"+latest.id})}}}catch{}}
function startNotificationWatcher(){if(notificationWatcher)clearInterval(notificationWatcher);seenNotificationIds.clear();notificationPrimed=false;updateNotificationBadges(0);if(currentUser){checkNewNotifications();notificationWatcher=setInterval(checkNewNotifications,35000)}}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkNewNotifications()});
async function renderSecuritySessions(){
 if(!currentUser){showAuth();return}
 setPage("Account security","Review active sign-ins and protect your TIKBOOK account.");
 const wrap=el("div","settings-wrap"),back=el("button","settings-back","‹ Back to settings");
 back.onclick=()=>renderView("settings");wrap.append(back);
 const note=el("div","card settings-row");note.append(el("div","settings-info").append(el("strong","","Password safety"),el("small","","Use a unique password. Password reset and two-step verification are not enabled yet.")));wrap.append(note);
 const passwordCard=el("div","card settings-password-card"),passwordTitle=el("strong","","Change password"),passwordHint=el("small","","Confirm your current password, then choose a new password with at least 10 characters.");
 const passwordForm=document.createElement("form");passwordForm.className="settings-password-form";
 const makePasswordField=(label,name,autocomplete)=>{const l=document.createElement("label");l.textContent=label;const i=document.createElement("input");i.type="password";i.name=name;i.autocomplete=autocomplete;i.required=true;i.minLength=name==="currentPassword"?1:10;i.maxLength=128;i.placeholder=name==="currentPassword"?"Current password":"At least 10 characters";l.append(i);return l};
 passwordForm.append(makePasswordField("Current password","currentPassword","current-password"),makePasswordField("New password","newPassword","new-password"),makePasswordField("Confirm new password","confirmPassword","new-password"));
 const passwordMessage=el("p","auth-message",""),passwordSubmit=el("button","settings-action","Update password");passwordSubmit.type="submit";passwordForm.append(passwordMessage,passwordSubmit);passwordCard.append(passwordTitle,passwordHint,passwordForm);wrap.append(passwordCard);
 passwordForm.addEventListener("submit",async e=>{e.preventDefault();const values=Object.fromEntries(new FormData(passwordForm));passwordMessage.textContent="";if(values.newPassword!==values.confirmPassword){passwordMessage.textContent="The new passwords do not match.";return}passwordSubmit.disabled=true;passwordSubmit.textContent="Updating…";try{const result=await api("/api/auth/change-password",{method:"POST",body:JSON.stringify({currentPassword:values.currentPassword,newPassword:values.newPassword})});passwordMessage.textContent=result.message;passwordForm.reset()}catch(error){passwordMessage.textContent=error.message}finally{passwordSubmit.disabled=false;passwordSubmit.textContent="Update password"}});
 try{
  const d=await api("/api/auth/sessions");
  (d.sessions||[]).forEach(s=>{
   const card=el("div","card settings-row"),info=el("div","settings-info");
   const date=new Date(String(s.created_at).replace(" ","T")+"Z");
   info.append(el("strong","",s.is_current?"This device · Current session":"Signed-in session"),el("small","", "Signed in: "+(Number.isNaN(date.getTime())?s.created_at:date.toLocaleString())+" · Expires: "+new Date(s.expires_at).toLocaleDateString()));
   card.append(info);wrap.append(card);
  });
  const revoke=el("button","settings-logout","Sign out of all other devices");revoke.onclick=async()=>{if(!confirm("Sign out of every other TIKBOOK session?"))return;revoke.disabled=true;try{await api("/api/auth/sessions/revoke-others",{method:"POST",body:"{}"});await renderSecuritySessions()}catch(e){alert(e.message);revoke.disabled=false}};wrap.append(revoke);
  if(!(d.sessions||[]).length)wrap.append(el("div","card empty-feed","No active sessions found."));
 }catch(e){wrap.append(el("div","card empty-feed",e.message))}
 feed.replaceChildren(wrap);
}
async function renderSupportCenter(){
 if(!currentUser){showAuth();return}
 setPage("Help & support","Get help with your account, report a technical issue or contact the TIKBOOK team.");
 const wrap=el("div","support-center"),hero=el("section","support-hero card");
 hero.append(el("span","support-kicker","TIKBOOK CARE"),el("h2","","We're here to help"),el("p","","Send a private support request. Only you and the authorised support team can see its details."));wrap.append(hero);
 const form=el("form","support-form card"),heading=el("h3","","Create a support request"),subject=el("input","support-subject"),category=el("select","support-category"),message=el("textarea","support-message"),submit=el("button","primary-button","Send request"),hint=el("p","muted","Never include passwords, verification codes or payment card details.");
 subject.placeholder="Short subject";subject.maxLength=120;subject.required=true;subject.minLength=4;
 [["account","Account access"],["technical","Technical issue"],["safety","Safety and reporting"],["creator","Creator tools"],["other","Other"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;category.append(o)});category.required=true;
 message.placeholder="Describe what happened and what you need help with…";message.maxLength=3000;message.required=true;message.minLength=10;message.rows=5;
 form.append(heading,el("label","support-label","Subject"),subject,el("label","support-label","Category"),category,el("label","support-label","Details"),message,submit,hint);
 const listSection=el("section","support-ticket-section"),listHead=el("div","support-section-head");listHead.append(el("h3","","Your support requests"),el("span","muted","Private"));const list=el("div","support-ticket-list");listSection.append(listHead,list);wrap.append(form,listSection);
 async function loadTickets(){list.replaceChildren(el("p","muted","Loading your requests…"));try{const d=await api("/api/support/tickets");list.replaceChildren();if(!d.tickets.length){list.append(el("div","card support-empty","You haven't contacted support yet. Your requests and replies will appear here."));return}d.tickets.forEach(t=>{const c=el("article","support-ticket card"),h=el("div","support-ticket-head");h.append(el("strong","",t.subject),el("span","support-state "+t.status,t.status.replace("_"," ")));c.append(h,el("p","muted",t.category+" · "+new Date(t.created_at).toLocaleDateString()),el("p","",t.message));if(t.staff_reply){const r=el("div","support-reply-box");r.append(el("strong","","TIKBOOK Support"),el("p","",t.staff_reply));c.append(r)}list.append(c)})}catch(err){list.replaceChildren(el("p","muted",err.message))}}
 form.addEventListener("submit",async e=>{e.preventDefault();submit.disabled=true;submit.textContent="Sending…";try{await api("/api/support/tickets",{method:"POST",body:JSON.stringify({subject:subject.value,category:category.value,message:message.value})});form.reset();await loadTickets()}catch(err){hint.textContent=err.message}finally{submit.disabled=false;submit.textContent="Send request"}});
 if(currentUser.id==="d739dc27-0117-454f-9472-ff7eb1cf9458"){const admin=el("section","support-ticket-section"),ah=el("div","support-section-head");ah.append(el("h3","","Founder support inbox"),el("span","muted","Admin only"));const al=el("div","support-ticket-list");admin.append(ah,al);wrap.append(admin);async function loadAdmin(){al.replaceChildren(el("p","muted","Loading private inbox…"));try{const d=await api("/api/admin/support/tickets");al.replaceChildren();if(!d.tickets.length)al.append(el("p","muted","No support requests yet."));d.tickets.forEach(t=>{const c=el("article","support-ticket card"),h=el("div","support-ticket-head");h.append(el("strong","",t.subject),el("span","support-state "+t.status,t.status.replace("_"," ")));c.append(h,el("p","muted","@"+t.username+" · "+t.category),el("p","",t.message));const reply=el("textarea","support-reply");reply.rows=3;reply.maxLength=3000;reply.placeholder="Write a private reply…";reply.value=t.staff_reply||"";const select=el("select","support-status");[["open","Open"],["in_progress","In progress"],["resolved","Resolved"]].forEach(([v,l])=>{const o=el("option","",l);o.value=v;select.append(o)});select.value=t.status;const save=el("button","primary-button","Save response");save.onclick=async()=>{save.disabled=true;try{await api("/api/admin/support/tickets/"+t.id,{method:"PATCH",body:JSON.stringify({status:select.value,reply:reply.value})});await loadAdmin();await loadTickets()}catch(err){alert(err.message);save.disabled=false}};c.append(reply,select,save);al.append(c)})}catch(err){al.replaceChildren(el("p","muted",err.message))}}loadAdmin()}
 feed.replaceChildren(wrap);await loadTickets();
}
function renderSettings(){
 if(!currentUser){showAuth();return}
 setPage("Settings and privacy","Manage your TIKBOOK account and app preferences.");
 const wrap=el("div","settings-wrap"),back=el("button","settings-back","‹ Back to profile");
 back.addEventListener("click",()=>renderView("profile"));wrap.append(back);
 const section=(title,description,action,label="Open")=>{const row=el("div","card settings-row"),info=el("div","settings-info");info.append(el("strong","",title),el("small","",description));const b=el("button","settings-action",label);b.addEventListener("click",action);row.append(info,b);wrap.append(row)};
 section("Appearance","Switch between light and dark display. Your choice is saved on this device.",()=>{toggleTikbookTheme();renderSettings()},document.documentElement.dataset.theme==="light"?"Switch to dark":"Switch to light");
 section("Social database","Check the secure connection used for posts, likes, comments and follows",async()=>{const row=[...wrap.querySelectorAll(".settings-row")].find(x=>x.querySelector("strong")?.textContent==="Social database");const b=row?.querySelector(".settings-action");if(b){b.disabled=true;b.textContent="Checking…"}try{const result=await api("/api/social/supabase-status");showSettingsInfo("Social database connected",result.message||"TIKBOOK is connected to its social database.")}catch(err){showSettingsInfo("Social database check",err.message||"Connection could not be verified.")}finally{if(b){b.disabled=false;b.textContent="Check again"}}},"Check");
 section("Creator analytics","See views, likes, comments and shares",()=>renderView("analytics"),"View");
 section("Creator earnings","Check monetization status and future payout information",()=>renderView("monetization"),"Open");
 section("Edit profile","Change your display name, bio and profile photo",editProfile,"Edit");
 section("Saved posts","View posts you bookmarked",()=>renderView("bookmarks"));
 section("Sound library","Browse audio shared by creators",()=>renderView("sounds"));
 section("Following","View posts from accounts you follow",()=>renderView("following"));
 section("Notifications","View your current activity updates",()=>renderView("notifications"));
 section("Sound and vibration","Choose alert chimes, phone vibration and browser notifications",openAlertSettings,"Manage");
 section("Privacy","Choose who can see your TIKBOOK account",openPrivacySettings,"Manage");
  section("Blocked accounts","View and unblock accounts you have blocked",()=>renderView("blocked"),"Manage");
 section("Follow requests","Approve or reject requests from people who want to follow your private account",renderFollowRequests,"Review");
 section("Security","Review and sign out devices using your account",()=>renderSecuritySessions(),"Manage");
 section("Help & support","Send a private request and track team replies",()=>renderView("support"),"Get help");
 section("About TIKBOOK","Community and media-sharing guidance",()=>showSettingsInfo("About TIKBOOK","TIKBOOK is a creator community. Be respectful and only upload media you own or have permission to share."),"View");
 const logout=el("button","settings-logout","Log out");logout.addEventListener("click",authButton);wrap.append(logout);feed.replaceChildren(wrap);
}
async function openPrivacySettings(){if(!currentUser){showAuth();return}const d=el("dialog","post-dialog"),head=el("div","dialog-head");head.append(el("h2","","Account privacy"));const close=el("button","close-dialog","×");close.addEventListener("click",()=>d.close());head.append(close);const form=el("form","settings-privacy-form");form.method="dialog";form.append(el("p","muted","Choose who can view your profile and posts."));const select=el("select","market-input");[["public","Public — anyone can view"],["private","Private — followers can view"],["only_me","Only me — just you can view"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;select.append(o)});select.value=currentUser.accountVisibility||"public";const note=el("p","muted","Private accounts are visible to people who follow you. Only me hides your profile and posts from other users.");const status=el("p","auth-message","");const save=el("button","primary-button","Save privacy");save.type="submit";form.append(select,note,status,save);d.append(head,form);document.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal();form.addEventListener("submit",async e=>{e.preventDefault();save.disabled=true;try{const x=await api("/api/profile",{method:"PATCH",body:JSON.stringify({accountVisibility:select.value})});currentUser=x.user;status.textContent="Privacy settings saved.";await renderView(currentView);d.close()}catch(x){status.textContent=x.message;save.disabled=false}})}
async function renderFollowRequests(){if(!currentUser){showAuth();return}setPage("Follow requests","Choose who can follow your private account.");try{const d=await api("/api/follow-requests"),wrap=el("div","settings-wrap");if(!d.requests?.length)wrap.append(el("div","card empty-feed","You have no pending follow requests."));(d.requests||[]).forEach(r=>{const card=el("div","card settings-row"),info=el("div","settings-info");info.append(el("strong","",r.display_name),el("small","","@"+r.username));const actions=el("div","market-product-actions"),approve=el("button","primary-button","Approve"),reject=el("button","market-button","Reject");approve.onclick=async()=>{await api("/api/follow-requests/"+r.id,{method:"POST",body:JSON.stringify({action:"approve"})});renderFollowRequests()};reject.onclick=async()=>{await api("/api/follow-requests/"+r.id,{method:"POST",body:JSON.stringify({action:"reject"})});renderFollowRequests()};actions.append(approve,reject);card.append(info,actions);wrap.append(card)});feed.replaceChildren(wrap)}catch(e){feed.replaceChildren(el("div","card empty-feed",e.message))}}
function showSettingsInfo(title,message){
 const d=el("dialog","post-dialog"),head=el("div","dialog-head");head.append(el("h2","",title));
 const close=el("button","close-dialog","×");close.addEventListener("click",()=>d.close());head.append(close);
 d.append(head,el("p","settings-dialog-copy",message));document.body.append(d);
 d.addEventListener("close",()=>d.remove(),{once:true});d.showModal();
}
async function uploadProfileImage(file,status){
 if(!file||!String(file.type||"").startsWith("image/"))throw new Error("Choose an image file.");
 if(file.size>10*1024*1024)throw new Error("Cloudinary free storage accepts profile and cover images up to 10 MB. Choose a smaller image.");
 const token=getToken();if(!token)throw new Error("Your session has expired. Sign in again before uploading.");
 const data=new FormData();data.append("file",file,file.name||("tikbook-profile-"+Date.now()+".jpg"));data.append("folder","tikbook/profiles");
 status.textContent="Uploading image to Cloudinary…";
 return await new Promise((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open("POST",API_BASE+"/api/uploads/media");xhr.timeout=180000;xhr.setRequestHeader("authorization","Bearer "+token);xhr.upload.onprogress=e=>{if(e.lengthComputable)status.textContent="Uploading image to Cloudinary · "+Math.round(e.loaded/e.total*100)+"%"};xhr.onload=()=>{let body={};try{body=JSON.parse(xhr.responseText)}catch{}if(xhr.status>=200&&xhr.status<300&&body.ok&&body.mediaUrl)resolve(body.mediaUrl);else reject(new Error(body.error||("Image upload failed (HTTP "+xhr.status+"). Please retry.")))};xhr.onerror=()=>reject(new Error("Upload connection interrupted. Check your internet and try again."));xhr.ontimeout=()=>reject(new Error("Image upload timed out. Please retry."));xhr.send(data)});
}
async function editProfile(focusMode=""){
 if(!currentUser){showAuth();return}
 const old=document.getElementById("profile-edit-dialog");if(old)old.remove();
 const d=el("dialog","profile-edit-dialog");d.id="profile-edit-dialog";
 const head=el("div","profile-edit-head");head.append(el("div","profile-edit-logo","t"),el("div","","EDIT YOUR PROFILE"));
 const close=el("button","profile-edit-close","×");close.type="button";close.setAttribute("aria-label","Close profile editor");close.addEventListener("click",()=>d.close());head.append(close);
 const form=el("form","profile-edit-form");form.method="dialog";
 const preview=el("div","profile-edit-preview"),av=el("div","avatar avatar-me profile-edit-avatar");setAvatar(av,currentUser);preview.append(av,el("div","profile-edit-preview-copy",currentUser.displayName||currentUser.username));form.append(preview);
 const imageState={avatar:{file:null,image:null,ready:null,url:currentUser.avatarKey||"",zoom:1,x:50,y:50,fit:"fill",objectUrl:null},cover:{file:null,image:null,ready:null,url:currentUser.coverUrl||"",zoom:1,x:50,y:50,fit:"fill",objectUrl:null}};
 const cropCards=el("div","profile-image-edit-grid");
 function makeImageEditor(kind,title,description,shape){
  const state=imageState[kind],card=el("section","profile-image-editor profile-image-editor-"+kind),top=el("div","profile-image-editor-top"),copy=el("div","profile-image-editor-copy");
  copy.append(el("strong","",title),el("small","",description));
  const choose=el("button","profile-image-choose","＋ Add photo");choose.type="button";
  const file=el("input","profile-image-file");file.type="file";file.accept="image/jpeg,image/png,image/webp,image/gif,image/avif";file.hidden=true;
  choose.addEventListener("click",()=>file.click());top.append(copy,choose);
  const stage=el("div","profile-image-stage profile-image-stage-"+kind),img=el("img","profile-image-stage-img");img.alt=title+" preview";img.draggable=false;
  const plus=el("span","profile-image-plus","＋");plus.setAttribute("aria-hidden","true");stage.append(img,plus);
  const fitRow=el("div","profile-image-fit-row"),fitLabel=el("span","","Image fit"),fit=el("select","profile-image-fit");[["fill","Fill frame"],["fit","Fit entire image"]].forEach(([v,l])=>{const o=el("option","",l);o.value=v;fit.append(o)});fit.value="fill";fitRow.append(fitLabel,fit);
  const controls=el("div","profile-image-controls");
  const control=(label,min,max,value,step=1)=>{const wrap=el("label","profile-image-control"),line=el("span","",label),out=el("output","",String(value));const input=el("input","");input.type="range";input.min=min;input.max=max;input.step=step;input.value=value;input.addEventListener("input",()=>{out.textContent=label==="Zoom"?Number(input.value).toFixed(1)+"×":input.value+"%";state[label==="Zoom"?"zoom":label==="Horizontal position"?"x":"y"]=Number(input.value);updatePreview()});line.append(out);wrap.append(line,input);controls.append(wrap);return input};
  const zoom=control("Zoom",1,3,1,.05),horizontal=control("Horizontal position",0,100,50),vertical=control("Vertical position",0,100,50);
  fit.addEventListener("change",()=>{state.fit=fit.value;updatePreview()});
  function updatePreview(){if(!state.image)return;img.style.objectFit=state.fit==="fit"?"contain":"cover";img.style.objectPosition=state.x+"% "+state.y+"%";img.style.transform=state.fit==="fit"?"scale("+state.zoom+")":"scale("+state.zoom+")";stage.classList.toggle("is-empty",false)}
  file.addEventListener("change",()=>{const selected=file.files?.[0];if(!selected)return;if(!selected.type.startsWith("image/")){alert("Choose a photo file.");file.value="";return}if(selected.size>25*1024*1024){alert("Choose an image smaller than 25 MB.");file.value="";return}
   if(state.objectUrl)URL.revokeObjectURL(state.objectUrl);state.file=selected;state.image=null;state.objectUrl=URL.createObjectURL(selected);stage.classList.add("is-loading");state.ready=new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>{state.image=image;img.src=state.objectUrl;state.zoom=1;state.x=state.y=50;zoom.value=1;horizontal.value=vertical.value=50;zoom.dispatchEvent(new Event("input"));horizontal.dispatchEvent(new Event("input"));vertical.dispatchEvent(new Event("input"));updatePreview();stage.classList.remove("is-loading");resolve(image)};image.onerror=()=>{stage.classList.remove("is-loading");state.file=null;state.image=null;reject(new Error("This image could not be opened. Try a JPG or PNG photo."))};image.src=state.objectUrl});state.ready.catch(err=>{error.textContent=err.message});
   choose.textContent="＋ Change photo";
  });
  card.append(top,file,stage,fitRow,controls);cropCards.append(card);updatePreview();return card;
 }
 makeImageEditor("avatar","Profile photo","Square image · displayed in a circle","circle");
 makeImageEditor("cover","Profile background","Wide cover image · landscape layout","wide");
 form.append(cropCards);
 const field=(label,id,value,placeholder,multiline=false)=>{const wrap=el("label","profile-field"),cap=el("span","",label),input=el(multiline?"textarea":"input","profile-edit-input");input.id=id;input.value=value||"";input.placeholder=placeholder;if(multiline){input.maxLength=160;input.rows=3}else input.type="text";wrap.append(cap,input);form.append(wrap);return input};
 const name=field("DISPLAY NAME","edit-display-name",currentUser.displayName,"Your creator name"),bio=field("BIO","edit-bio",currentUser.bio,"What do you create?",true),category=field("CREATOR CATEGORY","edit-creator-category",currentUser.creatorCategory,"e.g. Musician, Comedian, Fashion");category.maxLength=40;
 const website=field("WEBSITE LINK","edit-website-url",currentUser.websiteUrl,"https://yourwebsite.com"),instagram=field("INSTAGRAM LINK","edit-instagram-url",currentUser.instagramUrl,"https://instagram.com/username"),tiktok=field("TIKTOK LINK","edit-tiktok-url",currentUser.tiktokUrl,"https://tiktok.com/@username"),youtube=field("YOUTUBE LINK","edit-youtube-url",currentUser.youtubeUrl,"https://youtube.com/@channel");
 const hint=el("p","profile-edit-hint","Choose a photo, adjust zoom and position, then save. Use Fill frame to crop to the layout or Fit entire image to keep the whole picture visible. Maximum 25 MB per image.");form.append(hint);
 const error=el("p","profile-edit-error","");form.append(error);
 const actions=el("div","profile-edit-actions"),cancel=el("button","profile-edit-cancel","Cancel");cancel.type="button";cancel.addEventListener("click",()=>d.close());const save=el("button","profile-edit-save","Save changes");save.type="submit";actions.append(cancel,save);form.append(actions);
 function makeCroppedBlob(state,width,height){return new Promise((resolve,reject)=>{try{const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;const ctx=canvas.getContext("2d");ctx.fillStyle="#171525";ctx.fillRect(0,0,width,height);const im=state.image;if(!im){reject(new Error("The selected image is not ready. Please choose it again."));return}const scale=(state.fit==="fit"?Math.min(width/im.width,height/im.height):Math.max(width/im.width,height/im.height))*state.zoom;const dw=im.width*scale,dh=im.height*scale;const dx=(width-dw)*(state.x/100),dy=(height-dh)*(state.y/100);ctx.drawImage(im,dx,dy,dw,dh);canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Could not prepare the selected image.")),"image/jpeg",.92)}catch(e){reject(e)}})}
 form.addEventListener("submit",async e=>{e.preventDefault();if(!name.value.trim()){error.textContent="Please enter a display name.";return}save.disabled=true;save.textContent="Saving…";error.textContent="";
  try{
   for(const [kind,state] of Object.entries(imageState)){if(state.file){error.textContent="Preparing "+(kind==="avatar"?"profile photo":"cover photo")+"…";if(state.ready)await state.ready;if(!state.image)throw new Error("Please select the image again and wait for its preview.");const blob=await makeCroppedBlob(state,kind==="avatar"?900:1800,kind==="avatar"?900:600);const file=new File([blob],"tikbook-"+kind+"-"+Date.now()+".jpg",{type:"image/jpeg"});state.url=await uploadProfileImage(file,error)}}
   error.textContent="Saving profile…";
   const x=await api("/api/profile",{method:"PATCH",body:JSON.stringify({displayName:name.value.trim(),bio:bio.value.trim(),avatarUrl:imageState.avatar.url,coverUrl:imageState.cover.url,creatorCategory:category.value.trim(),websiteUrl:website.value.trim(),instagramUrl:instagram.value.trim(),tiktokUrl:tiktok.value.trim(),youtubeUrl:youtube.value.trim()})});
   currentUser=x.user;updateUserUI();d.close();await renderProfile();
  }catch(x){error.textContent=x.message||"Could not save your profile.";save.disabled=false;save.textContent="Save changes"}
 });
 d.append(head,form);document.body.append(d);d.addEventListener("close",()=>{Object.values(imageState).forEach(s=>{if(s.objectUrl)URL.revokeObjectURL(s.objectUrl)});d.remove()},{once:true});d.showModal();
 if(focusMode==="avatar")d.querySelector(".profile-image-editor-avatar .profile-image-choose")?.click();
 if(focusMode==="cover")d.querySelector(".profile-image-editor-cover .profile-image-choose")?.click();
}

function setNavActive(view){document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===view))}


async function renderPromote(){
 setPage("TIKBOOK Promote","Prepare campaigns for TikTok, YouTube and Facebook.");
 const wrap=el("div","promote-wrap"),intro=el("div","promote-intro");
 intro.innerHTML="<h2>Grow your reach beyond TIKBOOK</h2><p>Create one campaign draft for a video, post or Marketplace product. You stay in control of budget and approval.</p>";
 const form=el("form","promote-form"),heading=el("h3","","Create an ad campaign");
 const title=el("input","promote-input");title.placeholder="Campaign name";title.required=true;title.maxLength=100;
 const type=el("select","promote-input");[["video","Video"],["post","Post"],["product","Marketplace product"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;type.append(o)});
 const url=el("input","promote-input");url.placeholder="Public HTTPS link to your video, post or product";url.type="url";url.required=true;
 const goal=el("select","promote-input");[["views","More video views"],["visits","More website visits"],["sales","More product sales"],["messages","More customer messages"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;goal.append(o)});
 const country=el("select","promote-input");[["NG","Nigeria"],["US","United States"],["GB","United Kingdom"],["CA","Canada"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;country.append(o)});
 const budget=el("input","promote-input");budget.type="number";budget.min="5";budget.max="100000";budget.step="1";budget.value="10";budget.required=true;
 const platforms=el("div","promote-platforms");const checks={};
 [["tiktok","TikTok"],["youtube","YouTube"],["facebook","Facebook"]].forEach(([v,t])=>{const lab=el("label","promote-check"),c=el("input");c.type="checkbox";c.value=v;c.checked=true;checks[v]=c;lab.append(c,document.createTextNode(" "+t));platforms.append(lab)});
 const field=(name,node)=>{const box=el("label","promote-field");box.append(el("span","",name),node);return box};
 const submit=el("button","primary-button","Save campaign draft");submit.type="submit";
 const note=el("p","promote-note","Drafts only for now. TIKBOOK will not charge you or launch ads until platform connections, permissions and payment setup are completed.");
 form.append(heading,field("Campaign name",title),field("What are you promoting?",type),field("Public content link (HTTPS)",url),field("Campaign goal",goal),field("Target country",country),field("Total budget (minimum 5)",budget),el("strong","","Platforms to prepare for"),platforms,submit,note);
 form.onsubmit=async e=>{e.preventDefault();if(!currentUser){showAuth();return}submit.disabled=true;submit.textContent="Saving…";try{const r=await api("/api/ads/campaigns",{method:"POST",body:JSON.stringify({title:title.value,assetType:type.value,assetUrl:url.value,objective:goal.value,country:country.value,budget:Number(budget.value),platforms:Object.keys(checks).filter(k=>checks[k].checked)})});note.textContent=r.message;await loadCampaigns(list)}catch(err){note.textContent=err.message}finally{submit.disabled=false;submit.textContent="Save campaign draft"}};
 const list=el("div","promote-campaigns");wrap.append(intro,form,list);feed.replaceChildren(wrap);await loadCampaigns(list);
}
async function loadCampaigns(target){
 target.replaceChildren(el("h3","","Your campaigns"));
 try{const r=await api("/api/ads/campaigns");if(!r.campaigns.length){target.append(el("p","muted","No campaign drafts yet."));return}
 r.campaigns.forEach(c=>{const card=el("article","promote-campaign"),h=el("strong","",c.title),meta=el("p","muted",c.asset_type+" · "+c.objective+" · "+c.country),budget=el("p","","Budget: "+(c.currency==="NGN"?"₦":"$")+(c.budget_minor/100).toLocaleString()),status=el("span","promote-status","DRAFT — NOT RUNNING");card.append(h,meta,budget,status,el("p","promote-note","Platforms: "+c.platforms.join(", ")));target.append(card)});
 }catch(e){target.append(el("p","muted",e.message))}
}
async function renderMarketplace(){setPage("TIKBOOK Marketplace","Discover shops, list products and manage orders.");feed.replaceChildren(el("p","muted","Loading Marketplace…"));try{const [d,s]=await Promise.all([api("/api/products"),api("/api/shops")]);const wrap=el("div","market-wrap"),bar=el("div","market-toolbar"),q=el("input","market-search"),country=el("select","market-country");q.placeholder="Search products…";[["","All countries"],["NG","Nigeria"],["US","United States"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;country.append(o)});const btn=el("button","market-button","Search");btn.onclick=async()=>{const x=await api("/api/products?q="+encodeURIComponent(q.value)+"&country="+country.value);draw(x.products||[])};const open=el("button","primary-button","Open a shop");open.onclick=openShopDialog;const mine=el("button","market-button","My shop");mine.onclick=renderMyShop;const sellerCentre=el("button","primary-button","Seller Centre");sellerCentre.onclick=renderSellerCentre;const orders=el("button","market-button","My orders");orders.onclick=()=>renderOrders("buyer");const sales=el("button","market-button","Seller orders");sales.onclick=()=>renderOrders("seller");bar.append(q,country,btn,open,mine,sellerCentre,orders,sales);const shops=el("div","market-shop-grid");(s.shops||[]).forEach(x=>{const b=el("button","market-shop-card");b.append(el("strong","",x.shop_name),el("small","",x.country==="NG"?"Nigeria · NGN":"United States · USD"),el("small","",x.product_count+" products"));b.onclick=()=>renderShop(x.slug);shops.append(b)});const grid=el("div","market-product-grid");function draw(items){grid.replaceChildren();if(!items.length)grid.append(el("div","card empty-feed","No products yet. Open a shop and add the first listing."));items.forEach(p=>grid.append(productCard(p)))}draw(d.products||[]);wrap.append(bar,el("h2","market-heading","Shops"),shops,el("h2","market-heading","Products"),grid);feed.replaceChildren(wrap)}catch(e){feed.replaceChildren(el("div","card empty-feed",e.message))}}
function money(minor,c){return new Intl.NumberFormat(undefined,{style:"currency",currency:c||"USD"}).format(Number(minor||0)/100)}
function productCard(p){const card=el("article","card market-product-card");if(p.media_url){const m=p.media_type==="video"?document.createElement("video"):document.createElement("img");m.src=p.media_url;m.className="market-product-media";if(m.tagName==="VIDEO"){m.controls=true;m.playsInline=true}else m.alt=p.title;card.append(m)}card.append(el("strong","market-product-title",p.title),el("strong","market-price",money(p.price_minor,p.currency)),el("small","market-product-shop",p.shop_name||"TIKBOOK seller"),el("p","market-product-desc",p.description||""));const actions=el("div","market-product-actions"),contact=el("button","market-button","Contact seller"),buy=el("button","primary-button","Order");contact.onclick=()=>{if(!currentUser){showAuth();return}if(!p.username){alert("Seller contact is unavailable for this listing.");return}renderConversation(p.username)};buy.onclick=async()=>{if(!currentUser){showAuth();return}const qty=Number(prompt("Quantity","1"));if(!Number.isInteger(qty)||qty<1)return;const address=prompt("Delivery address");if(!address)return;try{const x=await api("/api/orders",{method:"POST",body:JSON.stringify({productId:p.id,quantity:qty,shippingAddress:address})});alert("Order "+x.order.id.slice(0,8)+" created. No payment has been taken because secure checkout is not enabled yet.");renderOrders("buyer")}catch(e){alert(e.message)}};actions.append(contact,buy);card.append(actions);return card}
async function openShopDialog(){if(!currentUser){showAuth();return}const d=document.createElement("dialog");d.className="market-dialog";const f=el("form","market-form");f.method="dialog";f.append(el("h2","","Create your seller shop"));const name=el("input","market-input");name.placeholder="Business / shop name";name.required=true;const desc=el("textarea","market-input");desc.placeholder="What do you sell?";const country=el("select","market-input");[["NG","Nigeria"],["US","United States"]].forEach(([v,t])=>{const o=el("option","",t);o.value=v;country.append(o)});const email=el("input","market-input");email.placeholder="Contact email (optional)";const phone=el("input","market-input");phone.placeholder="Contact phone (optional)";const status=el("p","muted","");const submit=el("button","primary-button","Create shop");submit.type="submit";const cancel=el("button","market-button","Cancel");cancel.type="button";cancel.onclick=()=>d.close();f.append(name,desc,country,email,phone,status,submit,cancel);d.append(f);document.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal();f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await api("/api/shops",{method:"POST",body:JSON.stringify({shopName:name.value,description:desc.value,country:country.value,contactEmail:email.value,contactPhone:phone.value})});d.close();renderMyShop()}catch(x){status.textContent=x.message;submit.disabled=false}}}
async function renderSellerCentre(){
 if(!currentUser){showAuth();return}
 setPage("Seller Centre","Your TIKBOOK shop, products, orders and sales overview.");
 feed.replaceChildren(el("p","muted","Loading Seller Centre…"));
 try{
  const [mine,ordersData]=await Promise.all([api("/api/shops/me"),api("/api/orders?role=seller")]);
  if(!mine.shop){
   const empty=el("section","card market-shop-header");
   empty.append(el("h2","","Start selling on TIKBOOK"),el("p","muted","Create your shop first. Then you can list products and manage customer orders here."));
   const open=el("button","primary-button","Create my shop");open.onclick=openShopDialog;
   empty.append(open);feed.replaceChildren(empty);return;
  }
  const products=mine.products||[],orders=ordersData.orders||[];
  const active=products.filter(p=>Number(p.is_active)!==0);
  const lowStock=active.filter(p=>Number(p.stock)>0&&Number(p.stock)<=5).length;
  const paid=orders.filter(o=>o.payment_status==="paid");
  const totals={};paid.forEach(o=>{const c=o.currency||"NGN";totals[c]=(totals[c]||0)+Number(o.total_minor||0)});
  const wrap=el("div","market-wrap"),head=el("section","card market-shop-header");
  head.append(el("h2","",mine.shop.shop_name),el("p","muted",mine.shop.description||"Your TIKBOOK seller workspace"),el("small","",mine.shop.country+" · "+mine.shop.currency+" · /shop/"+mine.shop.slug));
  const actions=el("div","market-toolbar");
  const add=el("button","primary-button","Add product");add.onclick=openProductDialog;
  const manage=el("button","market-button","Manage products");manage.onclick=renderMyShop;
  const viewOrders=el("button","market-button","Seller orders");viewOrders.onclick=()=>renderOrders("seller");
  const marketplace=el("button","market-button","Marketplace");marketplace.onclick=()=>renderView("marketplace");
  actions.append(add,manage,viewOrders,marketplace);head.append(actions);wrap.append(head);
  const stats=el("div","referral-stats");
  const cards=[
   ["Active products",active.length,"Products currently listed in your shop"],
   ["Total orders",orders.length,"Orders placed by customers"],
   ["Paid orders",paid.length,"Orders confirmed as paid"],
   ["Low stock",lowStock,"Active products with 1–5 units remaining"]
  ];
  cards.forEach(([label,value,note])=>{const c=el("section","card referral-stat");c.append(el("small","",label),el("strong","",Number(value).toLocaleString()),el("span","",note));stats.append(c)});
  wrap.append(stats);
  const revenue=el("section","card");
  revenue.append(el("h3","","Confirmed payments"));
  const currencies=Object.keys(totals);
  if(!currencies.length)revenue.append(el("p","muted","No paid orders recorded yet. TIKBOOK checkout is not active, so new orders remain unpaid."));
  else currencies.forEach(c=>revenue.append(el("p","",c+" "+(totals[c]/100).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}))));
  wrap.append(revenue);
  const recent=el("section","card");recent.append(el("h3","","Recent orders"));
  orders.slice(0,5).forEach(o=>recent.append(el("p","",o.shop_name+" · "+money(o.total_minor,o.currency)+" · "+o.status+" · "+o.payment_status)));
  if(!orders.length)recent.append(el("p","muted","Your customer orders will appear here."));
  wrap.append(recent);feed.replaceChildren(wrap);
 }catch(e){feed.replaceChildren(el("div","card empty-feed",e.message))}
}
async function renderMyShop(){if(!currentUser){showAuth();return}setPage("My shop","Manage your seller profile and products.");try{const d=await api("/api/shops/me");if(!d.shop){feed.replaceChildren(el("div","card empty-feed","You have not opened a shop yet."));const b=el("button","primary-button","Open a shop");b.onclick=openShopDialog;feed.append(b);return}const wrap=el("div","market-wrap"),head=el("section","card market-shop-header");head.append(el("h2","",d.shop.shop_name),el("p","muted",d.shop.description),el("small","",d.shop.country+" · "+d.shop.currency+" · /shop/"+d.shop.slug));const add=el("button","primary-button","Add product");add.onclick=openProductDialog;head.append(add);const grid=el("div","market-product-grid");(d.products||[]).forEach(p=>grid.append(productCard({...p,shop_name:d.shop.shop_name})));if(!d.products?.length)grid.append(el("div","card empty-feed","Add your first product."));wrap.append(head,grid);feed.replaceChildren(wrap)}catch(e){feed.replaceChildren(el("div","card empty-feed",e.message))}}
async function openProductDialog(){const d=document.createElement("dialog");d.className="market-dialog";const f=el("form","market-form");f.method="dialog";f.append(el("h2","","List a product"));const title=el("input","market-input");title.placeholder="Product name";title.required=true;const desc=el("textarea","market-input");desc.placeholder="Product description";const category=el("input","market-input");category.placeholder="Category";const price=el("input","market-input");price.type="number";price.min=".01";price.step=".01";price.placeholder="Price";price.required=true;const stock=el("input","market-input");stock.type="number";stock.min="0";stock.step="1";stock.placeholder="Stock quantity";stock.required=true;const file=el("input","market-input");file.type="file";file.accept="image/*,video/*";const status=el("p","muted","Product photo or video optional · max 25 MB");const submit=el("button","primary-button","Publish product");submit.type="submit";const cancel=el("button","market-button","Cancel");cancel.type="button";cancel.onclick=()=>d.close();f.append(title,desc,category,price,stock,file,status,submit,cancel);d.append(f);document.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal();f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{let mediaUrl="",mediaType="";if(file.files?.[0]){status.textContent="Uploading…";const x=await uploadPostMedia(file.files[0]);mediaUrl=x.mediaUrl;mediaType=x.mediaType}await api("/api/products",{method:"POST",body:JSON.stringify({title:title.value,description:desc.value,category:category.value,price:Number(price.value),stock:Number(stock.value),mediaUrl,mediaType})});d.close();renderMyShop()}catch(x){status.textContent=x.message;submit.disabled=false}}}
async function renderShop(slug){setPage("Shop","Products from this TIKBOOK seller.");try{const d=await api("/api/shops/"+encodeURIComponent(slug)),grid=el("div","market-product-grid");(d.products||[]).forEach(p=>grid.append(productCard({...p,shop_name:d.shop.shop_name})));const head=el("section","card market-shop-header");head.append(el("h2","",d.shop.shop_name),el("p","muted",d.shop.description),el("small","",d.shop.country+" · @"+d.shop.username));feed.replaceChildren(head,grid)}catch(e){feed.replaceChildren(el("div","card empty-feed",e.message))}}
async function renderOrders(role){if(!currentUser){showAuth();return}setPage(role==="seller"?"Seller orders":"My orders","Order status and fulfillment.");try{const d=await api("/api/orders?role="+role),list=el("div","market-order-list");(d.orders||[]).forEach(o=>{const card=el("article","card market-order");card.append(el("strong","",o.shop_name+" · "+money(o.total_minor,o.currency)),el("small","","Order "+o.id.slice(0,8)+" · "+o.status+" · "+o.payment_status),el("p","", "Quantity "+o.quantity));if(role==="seller"&&o.payment_status==="paid"){const sel=el("select","market-input");["processing","shipped","delivered","cancelled"].forEach(v=>{const op=el("option","",v);op.value=v;sel.append(op)});const b=el("button","market-button","Update status");b.onclick=async()=>{try{await api("/api/orders/"+o.id+"/status",{method:"PATCH",body:JSON.stringify({status:sel.value})});renderOrders("seller")}catch(e){alert(e.message)}};card.append(sel,b)}list.append(card)});if(!d.orders?.length)list.append(el("div","card empty-feed","No orders yet."));feed.replaceChildren(list)}catch(e){feed.replaceChildren(el("div","card empty-feed",e.message))}}

async function renderReferrals(){
 if(!currentUser){showAuth();return}
 setPage("Invite friends","Grow TIKBOOK with your personal invitation link.");
 feed.replaceChildren(el("p","muted","Loading your referral results…"));
 try{
  const d=await api("/api/referrals/me"),counts=d.counts||{},wrap=el("div","referral-wrap");
  const linkCard=el("section","card referral-link-card");
  linkCard.append(el("span","referral-kicker","YOUR PERSONAL INVITE LINK"),el("h2","","Invite people to TIKBOOK"),el("p","muted","When someone opens your link and creates an account, the new member is credited to your invitation."));
  const link=el("input","referral-link-input");link.readOnly=true;link.value=d.link;link.setAttribute("aria-label","Your TIKBOOK referral link");
  const actions=el("div","referral-actions"),copy=el("button","primary-button","Copy invite link"),share=el("button","market-button","Share link");
  copy.type=share.type="button";copy.onclick=async()=>{try{await navigator.clipboard.writeText(d.link);copy.textContent="Copied!";}catch{link.select();document.execCommand("copy");copy.textContent="Copied!"}};
  share.onclick=async()=>{if(navigator.share){try{await navigator.share({title:"Join me on TIKBOOK",text:"Create, connect and share on TIKBOOK.",url:d.link})}catch{}}else{link.select();document.execCommand("copy");share.textContent="Link copied"}};
  actions.append(copy,share);linkCard.append(link,actions);wrap.append(linkCard);
  const grid=el("div","referral-stats");
  [["Link visits",counts.click||0,"Unique tracked browsers"],["Confirmed web-app installs",counts.install||0,"Browser install events where supported"],["New members",counts.signup||0,"Accounts attributed to your link"]].forEach(([label,value,note])=>{const c=el("section","card referral-stat");c.append(el("small","",label),el("strong","",Number(value).toLocaleString()),el("span","",note));grid.append(c)});
  wrap.append(grid);
  const install=el("section","card referral-install-card");install.append(el("h3","","Install TIKBOOK on your phone"),el("p","muted","Add TIKBOOK to your Home Screen for a quicker app-like experience."));
  const installButton=el("button","primary-button",deferredInstallPrompt?"Install TIKBOOK":"How to install");
  installButton.onclick=async()=>{if(deferredInstallPrompt){deferredInstallPrompt.prompt();try{await deferredInstallPrompt.userChoice}catch{}deferredInstallPrompt=null;installButton.textContent="Check your Home Screen"}else{showSettingsInfo("Install TIKBOOK","Android: open TIKBOOK in Chrome, tap the three-dot menu, then choose Install app or Add to Home screen. iPhone: open TIKBOOK in Safari, tap Share, then Add to Home Screen. A confirmed browser install is counted automatically where the browser supports it.")}};
  install.append(installButton,el("p","referral-disclaimer","Referral totals are deduplicated per browser for visits and install events. New-member attribution is recorded when registration completes. App-store installs outside this website cannot be independently verified here."));
  wrap.append(install);feed.replaceChildren(wrap);
 }catch(e){feed.replaceChildren(el("div","card empty-feed",e.message))}
}

async function loadSidebarSuggestions(){
 const panel=document.querySelector(".right-column .suggestions");if(!panel)return;
 const heading=panel.querySelector(".section-heading");panel.replaceChildren();
 if(heading)panel.append(heading);else{const h=el("div","section-heading");h.append(el("h2","","People to follow"));panel.append(h)}
 try{
  const data=await api("/api/suggestions");
  if(!data.creators?.length){panel.append(el("p","muted suggestion-empty",currentUser?"You're all caught up. Check Discover for more creators.":"Sign in to get creator recommendations."));return}
  data.creators.forEach(p=>{
   const item=el("div","suggestion"),avatar=el("div","avatar avatar-me suggestion-avatar");
   setAvatar(avatar,{displayName:p.display_name,avatarKey:p.avatar_key});
   const info=el("div","suggestion-info"),name=el("strong","",p.display_name+(p.is_verified?" ✓":"")),handle=el("small","","@"+p.username),followers=el("small","",Number(p.follower_count||0).toLocaleString()+" followers");
   info.append(name,handle,followers);
   const follow=el("button","follow-button","Follow");follow.type="button";
   follow.addEventListener("click",async()=>{if(!currentUser){showAuth();return}follow.disabled=true;try{await api("/api/users/"+encodeURIComponent(p.id)+"/follow",{method:"POST",body:"{}"});item.remove();if(!panel.querySelector(".suggestion"))panel.append(el("p","muted suggestion-empty","You're all caught up. Discover more creators anytime."))}catch(err){follow.disabled=false;follow.textContent="Retry";alert(err.message)}});
   const open=el("button","suggestion-open","");open.type="button";open.setAttribute("aria-label","View @"+p.username);open.addEventListener("click",()=>openCreator(p.username));
   item.append(avatar,info,follow);item.addEventListener("click",e=>{if(e.target!==follow)openCreator(p.username)});panel.append(item);
  });
 }catch(err){panel.append(el("p","muted suggestion-empty","Creator suggestions are temporarily unavailable."))}
}
async function renderView(view){currentView=view;document.body.classList.remove("immersive-home");const backButton=document.getElementById("global-back");if(backButton)backButton.hidden=view==="home";setNavActive(view);document.querySelector(".stories-section").style.display=["home","following"].includes(view)?"":"none";document.querySelector(".composer").style.display=["home","following"].includes(view)?"":"none";document.querySelector(".feed-heading").style.display=["home","following"].includes(view)?"":"none";document.querySelectorAll(".feed-tabs .tab").forEach(b=>b.classList.toggle("active",b.dataset.feed===(view==="following"?"following":"for-you")));if(view==="home"){setPage("Your TIKBOOK feed","A fresh mix of creators, conversations and videos.");await renderPosts("/api/feed?mode=for-you");await renderPublicAnnouncements()}else if(view==="following"){setPage("Following","Posts from creators you follow.");await renderPosts("/api/feed?mode=following")}else if(view==="discover")await renderDiscover();else if(view==="reels")await renderReels();else if(view==="profile")await renderProfile();else if(view==="studio")await renderTikbookStudio();else if(view==="bookmarks")await renderBookmarks();else if(view==="sounds")await renderSounds();else if(view==="notifications"){await renderNotifications()}else if(view==="inbox"){renderInbox()}else if(view==="settings"){renderSettings()}else if(view==="blocked"){await renderBlockedAccounts()}else if(view==="security"){await renderSecuritySessions()}else if(view==="analytics"){renderCreatorAnalytics()}else if(view==="creator-growth"){renderCreatorGrowth()}else if(view==="monetization"){renderCreatorMonetization()}else if(view==="creator-program-admin"){renderCreatorProgramAdmin()}else if(view==="creator-review"){renderCreatorReview()}else if(view==="founder"){renderFounderDashboard()}else if(view==="referrals"){renderReferrals()}else if(view==="marketplace"){await renderMarketplace()}else if(view==="promote"){await renderPromote()}else if(view==="verification"){await renderVerification()}else if(view==="verification-admin"){await renderVerificationAdmin()}else if(view==="moderation"){await renderModeration()}else if(view==="support"){await renderSupportCenter()}}
const viewHistory=[];
function prefetchView(view){
 const routes={home:["/api/feed?mode=for-you"],following:["/api/feed?mode=following"],discover:["/api/hashtags/trending","/api/discover?q="],reels:["/api/reels"],profile:currentUser?["/api/users/"+encodeURIComponent(currentUser.username)]:[],bookmarks:currentUser?["/api/bookmarks"]:[],sounds:["/api/sounds"],marketplace:["/api/products","/api/shops"]};
 (routes[view]||[]).forEach(path=>api(path).catch(()=>{}));
}
document.querySelectorAll("[data-view]").forEach(button=>{
 const warm=()=>prefetchView(button.dataset.view);
 button.addEventListener("pointerenter",warm,{passive:true});
 button.addEventListener("focus",warm);
 button.addEventListener("touchstart",warm,{passive:true,once:true});
});
function navigateView(view){if(view!==currentView)viewHistory.push(currentView);renderView(view)}
function goBackHome(){const openDialog=[...document.querySelectorAll("dialog[open]")].at(-1);if(openDialog){openDialog.close();if(openDialog.id==="post-dialog")clearSelectedMedia();return}const previous=viewHistory.pop();if(previous){renderView(previous);return}if(currentView==="creator"){renderView("profile");return}if(currentView==="hashtag"){renderView("discover");return}if(currentView!=="home")renderView("home")}document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>navigateView(b.dataset.view)));document.getElementById("quick-drawer-trigger")?.addEventListener("click",openQuickDrawer);document.getElementById("global-back")?.addEventListener("click",goBackHome);window.addEventListener("popstate",goBackHome);document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>navigateView(b.dataset.feed==="following"?"following":"home")));
document.getElementById("search").addEventListener("keydown",e=>{if(e.key==="Enter")renderView("discover")});document.querySelector(".icon-button")?.addEventListener("click",()=>renderView("inbox"));document.getElementById("top-settings")?.addEventListener("click",openProfileMenu);


const audienceSelect=document.getElementById("post-audience");audienceSelect?.addEventListener("change",()=>{const pill=document.querySelector(".composer-audience-pill select");if(pill&&pill!==audienceSelect)pill.value=audienceSelect.value});
document.getElementById("post-media-url")?.addEventListener("input",updateComposerPostType);document.getElementById("post-media-type")?.addEventListener("change",updateComposerPostType);
const removeMediaButton=document.getElementById("remove-post-media");if(removeMediaButton){removeMediaButton.hidden=true;removeMediaButton.addEventListener("click",clearSelectedMedia)}

// Inline caption autocomplete for #hashtags and @creators.
(function setupCaptionAutocomplete(){
 const input=document.getElementById("post-text"),panel=document.getElementById("caption-autocomplete");if(!input||!panel)return;
 let tags=[],creators=[],loaded=false,activeIndex=0,currentMatches=[];
 const load=async()=>{if(loaded)return;loaded=true;try{const [t,p]=await Promise.all([api("/api/hashtags/trending").catch(()=>({hashtags:[]})),api("/api/suggestions").catch(()=>({creators:[]}))]);tags=t.hashtags||[];creators=p.creators||[]}catch{}};
 function hide(){panel.hidden=true;panel.replaceChildren();currentMatches=[];activeIndex=0}
 function choose(item){const cursor=input.selectionStart,text=input.value,left=text.slice(0,cursor),right=text.slice(cursor),m=left.match(/([#@][\p{L}\p{N}_]*)$/u);if(!m)return;const token=m[1],insert=token[0]==="#"?"#"+item.tag:"@"+item.username;const start=cursor-token.length;input.setRangeText(insert+" ",start,cursor,"end");input.dispatchEvent(new Event("input",{bubbles:true}));input.focus();hide()}
 function paint(){const cursor=input.selectionStart,left=input.value.slice(0,cursor),m=left.match(/([#@]([\p{L}\p{N}_]*))$/u);if(!m){hide();return}const prefix=m[1][0],q=m[2].toLowerCase();let matches=prefix==="#"?tags.filter(x=>String(x.tag||"").toLowerCase().includes(q)).slice(0,6):creators.filter(x=>String(x.username||"").toLowerCase().includes(q)||String(x.display_name||"").toLowerCase().includes(q)).slice(0,6);currentMatches=matches.map(x=>({item:x,type:prefix}));panel.replaceChildren();if(!matches.length){const empty=el("div","caption-suggestion-empty",prefix==="#"?"No matching hashtags yet":"No matching creators");panel.append(empty);panel.hidden=false;return}matches.forEach((x,i)=>{const b=el("button","caption-suggestion",prefix==="#"?"#"+x.tag:"@"+x.username);b.type="button";b.setAttribute("role","option");b.setAttribute("aria-selected",String(i===activeIndex));if(prefix==="@")b.append(el("small","caption-suggestion-detail",x.display_name||"TIKBOOK creator"));else b.append(el("small","caption-suggestion-detail",Number(x.post_count||0).toLocaleString()+" posts"));b.addEventListener("mousedown",e=>e.preventDefault());b.addEventListener("click",()=>choose(x));panel.append(b)});panel.hidden=false}
 input.addEventListener("input",async()=>{await load();activeIndex=0;paint()});
 input.addEventListener("click",paint);input.addEventListener("keyup",e=>{if(["ArrowUp","ArrowDown"].includes(e.key))return;paint()});
 input.addEventListener("keydown",e=>{if(panel.hidden||!currentMatches.length)return;if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();activeIndex=(activeIndex+(e.key==="ArrowDown"?1:-1)+currentMatches.length)%currentMatches.length;panel.querySelectorAll(".caption-suggestion").forEach((b,i)=>b.setAttribute("aria-selected",String(i===activeIndex)))}else if(e.key==="Enter"&&currentMatches[activeIndex]){e.preventDefault();choose(currentMatches[activeIndex].item)}else if(e.key==="Escape")hide()});
 input.addEventListener("blur",()=>setTimeout(hide,180));dialog.addEventListener("close",hide);
})();

const mediaFileInput=document.getElementById("post-media-file");
mediaFileInput?.addEventListener("change",e=>{const file=e.target.files?.[0];if(!file)return;if(!currentUser){mediaFileInput.value="";showAuth();return}if(!detectMediaType(file)){alert("Choose a supported image or video file (MP4, MOV, WebM, JPG, PNG or WebP).");mediaFileInput.value="";return}if(file.size>25*1024*1024){alert("This file is over TIKBOOK’s 25 MB upload limit. Choose a smaller file or compress the video.");mediaFileInput.value="";return}if(detectMediaType(file)==="image"&&file.size>10*1024*1024){alert("This photo is over the current image-storage limit of 10 MB. Choose a smaller photo.");mediaFileInput.value="";return}selectedMediaFile=file;selectedMediaUpload=null;document.getElementById("post-media-url").value="";document.getElementById("post-media-type").value=detectMediaType(file)||"image";showSelectedMedia(file)});
document.getElementById("post-camera-file")?.addEventListener("change",e=>{const file=e.target.files?.[0];if(!file)return;if(!currentUser){e.target.value="";showAuth();return}if(detectMediaType(file)!=="video"){alert("Choose a recorded video.");e.target.value="";return}if(file.size>25*1024*1024){alert("This recording is over TIKBOOK’s 25 MB upload limit. Use the editor’s Data saver export or choose a shorter clip.");e.target.value="";return}selectedMediaFile=file;selectedMediaUpload=null;if(mediaFileInput)mediaFileInput.value="";document.getElementById("post-media-url").value="";document.getElementById("post-media-type").value="video";showSelectedMedia(file)});

document.getElementById("story-viewer-close")?.addEventListener("click",()=>document.getElementById("story-viewer").close());
refresh();
