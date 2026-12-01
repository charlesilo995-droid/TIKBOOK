const dialog = document.getElementById("post-dialog");
const form = document.getElementById("post-form");
const postText = document.getElementById("post-text");
const feed = document.getElementById("feed");
function openComposer(){dialog.showModal();postText.focus()}
["hero-create","side-create","composer-open","composer-send","mobile-create"].forEach(id=>document.getElementById(id)?.addEventListener("click",openComposer));
form.addEventListener("submit",event=>{
  event.preventDefault();
  const value=postText.value.trim();
  if(!value)return;
  const article=document.createElement("article");
  article.className="post card";
  const head=document.createElement("div");head.className="post-head";
  const avatar=document.createElement("div");avatar.className="avatar avatar-me";avatar.textContent="C";
  const author=document.createElement("div");author.className="post-author";
  const name=document.createElement("strong");name.textContent="Guest creator";
  const handle=document.createElement("small");handle.textContent="@yourhandle · just now";
  author.append(name,handle);head.append(avatar,author);
  const copy=document.createElement("p");copy.className="post-copy";copy.textContent=value;
  const stats=document.createElement("div");stats.className="post-stats";stats.textContent="Be the first to react";
  const actions=document.createElement("div");actions.className="post-actions";
  [["♡ Like","like-button"],["▢ Comment","comment-button"],["↗ Share","share-button"]].forEach(([label,cls])=>{const b=document.createElement("button");b.className=cls;b.textContent=label;actions.append(b)});
  article.append(head,copy,stats,actions);feed.prepend(article);postText.value="";dialog.close();wirePost(article);
});
function wirePost(root){
 root.querySelector(".like-button")?.addEventListener("click",e=>{const b=e.currentTarget;b.classList.toggle("liked");b.innerHTML=b.classList.contains("liked")?"♥ <span>Liked</span>":"♡ <span>Like</span>"});
 root.querySelector(".comment-button")?.addEventListener("click",()=>alert("Comments will be connected when the TIKBOOK backend is ready."));
 root.querySelector(".share-button")?.addEventListener("click",()=>{if(navigator.share)navigator.share({title:"TIKBOOK",text:"Join the conversation on TIKBOOK"}).catch(()=>{});else alert("Sharing will be enabled in the next build step.")});
}
document.querySelectorAll(".post").forEach(wirePost);
document.querySelectorAll(".follow-button").forEach(b=>b.addEventListener("click",()=>{const active=b.classList.toggle("following");b.textContent=active?"Following":"Follow"}));
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{const view=b.dataset.view;document.querySelectorAll("[data-view]").forEach(x=>x.classList.toggle("active",x.dataset.view===view));const labels={home:["Good to see you.","Discover ideas, creators and stories worth sharing."],discover:["Discover creators.","Find people and ideas that inspire you."],following:["Your community.","Catch up with the creators you follow."],notifications:["Notifications.","Your updates will appear here."],profile:["Your profile.","Your creator identity starts here."]};document.getElementById("page-title").textContent=labels[view][0];document.getElementById("page-subtitle").textContent=labels[view][1]}));
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));b.classList.add("active");document.getElementById("feed-heading").textContent=b.dataset.feed==="latest"?"Latest posts":"For you"}));
document.getElementById("search").addEventListener("keydown",e=>{if(e.key==="Enter"&&e.currentTarget.value.trim())alert("Search will be connected to creators and posts in the backend build.")});
