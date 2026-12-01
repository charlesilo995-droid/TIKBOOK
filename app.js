const API_BASE = "https://tikbook-api.charlesilo995.workers.dev";
const TOKEN_KEY = "tikbook_session_token";
const dialog = document.getElementById("post-dialog");
const form = document.getElementById("post-form");
const postText = document.getElementById("post-text");
const feed = document.getElementById("feed");
const authDialog = document.getElementById("auth-dialog");
const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
let currentUser = null;

function getToken(){ try{return localStorage.getItem(TOKEN_KEY)}catch{return null} }
function setToken(token){ try{localStorage.setItem(TOKEN_KEY,token)}catch{} }
function clearToken(){ try{localStorage.removeItem(TOKEN_KEY)}catch{} }
async function api(path, options={}){
  const headers={"content-type":"application/json",...(options.headers||{})};
  const token=getToken(); if(token) headers.authorization="Bearer "+token;
  const response=await fetch(API_BASE+path,{...options,headers});
  const data=await response.json().catch(()=>({ok:false,error:"The server returned an unreadable response"}));
  if(!response.ok||!data.ok) throw new Error(data.error||"Something went wrong. Please try again.");
  return data;
}
function showAuth(mode="login"){
  authDialog.showModal();
  setAuthMode(mode);
}
function setAuthMode(mode){
  const registering=mode==="register";
  loginForm.hidden=registering; registerForm.hidden=!registering;
  document.querySelectorAll(".auth-tab").forEach(tab=>tab.classList.toggle("active",tab.dataset.authMode===mode));
  document.getElementById("auth-title").textContent=registering?"Create your TIKBOOK account":"Welcome back";
  document.getElementById("login-message").textContent="";
  document.getElementById("register-message").textContent="";
}
function updateUserUI(){
  const name=currentUser?.displayName||"Guest creator";
  const handle=currentUser?"@"+currentUser.username:"@guest";
  const initial=currentUser?.displayName?.trim()?.charAt(0)?.toUpperCase()||"G";
  document.getElementById("side-name").textContent=name;
  document.getElementById("side-handle").textContent=handle;
  document.getElementById("side-avatar").textContent=initial;
  document.getElementById("top-avatar").textContent=initial;
  document.querySelector(".composer .avatar").textContent=initial;
  document.querySelector(".composer-prompt").textContent=currentUser?"What would you like to share, "+name.split(" ")[0]+"?":"Sign in to share something with the community.";
  document.getElementById("top-auth").textContent=currentUser?"Log out":"Sign in";
  document.getElementById("side-auth").textContent=currentUser?"Log out":"Sign in";
  if(currentUser){
    document.getElementById("page-title").textContent="Welcome, "+name.split(" ")[0]+".";
    document.getElementById("page-subtitle").textContent="Your TIKBOOK creator account is ready.";
  }
}
async function loadCurrentUser(){
  if(!getToken()){updateUserUI();return}
  try{const data=await api("/api/auth/me");currentUser=data.user}
  catch{clearToken();currentUser=null}
  updateUserUI();
}
function showAuthMessage(id,message){document.getElementById(id).textContent=message}
function setSubmitting(formElement,active,label){
  const button=formElement.querySelector("button[type=submit]");
  button.disabled=active;button.textContent=active?"Please wait…":label;
}
loginForm.addEventListener("submit",async event=>{
  event.preventDefault();const values=Object.fromEntries(new FormData(loginForm).entries());
  showAuthMessage("login-message","");setSubmitting(loginForm,true,"Sign in");
  try{
    const data=await api("/api/auth/login",{method:"POST",body:JSON.stringify(values)});
    setToken(data.token);currentUser=data.user;updateUserUI();authDialog.close();loginForm.reset();
  }catch(error){showAuthMessage("login-message",error.message)}
  finally{setSubmitting(loginForm,false,"Sign in")}
});
registerForm.addEventListener("submit",async event=>{
  event.preventDefault();const values=Object.fromEntries(new FormData(registerForm).entries());
  showAuthMessage("register-message","");setSubmitting(registerForm,true,"Create my account");
  try{
    const data=await api("/api/auth/register",{method:"POST",body:JSON.stringify(values)});
    setToken(data.token);currentUser=data.user;updateUserUI();authDialog.close();registerForm.reset();
  }catch(error){showAuthMessage("register-message",error.message)}
  finally{setSubmitting(registerForm,false,"Create my account")}
});
document.querySelectorAll("[data-auth-mode]").forEach(button=>button.addEventListener("click",()=>setAuthMode(button.dataset.authMode)));
document.getElementById("auth-close").addEventListener("click",()=>authDialog.close());
async function handleAuthButton(){
  if(!currentUser){showAuth("login");return}
  try{await api("/api/auth/logout",{method:"POST",body:"{}"})}catch{}
  clearToken();currentUser=null;updateUserUI();
}
document.getElementById("top-auth").addEventListener("click",handleAuthButton);
document.getElementById("side-auth").addEventListener("click",handleAuthButton);

function openComposer(){
  if(!currentUser){showAuth("login");return}
  dialog.showModal();postText.focus();
}
["hero-create","side-create","composer-open","composer-send","mobile-create"].forEach(id=>document.getElementById(id)?.addEventListener("click",openComposer));
form.addEventListener("submit",event=>{
  event.preventDefault();if(!currentUser){dialog.close();showAuth("login");return}
  const value=postText.value.trim();if(!value)return;
  const article=document.createElement("article");article.className="post card";
  const head=document.createElement("div");head.className="post-head";
  const avatar=document.createElement("div");avatar.className="avatar avatar-me";avatar.textContent=currentUser.displayName.charAt(0).toUpperCase();
  const author=document.createElement("div");author.className="post-author";
  const name=document.createElement("strong");name.textContent=currentUser.displayName;
  const handle=document.createElement("small");handle.textContent="@"+currentUser.username+" · just now";
  author.append(name,handle);head.append(avatar,author);
  const copy=document.createElement("p");copy.className="post-copy";copy.textContent=value;
  const stats=document.createElement("div");stats.className="post-stats";stats.textContent="Be the first to react";
  const actions=document.createElement("div");actions.className="post-actions";
  [["♡ Like","like-button"],["▢ Comment","comment-button"],["↗ Share","share-button"]].forEach(([label,cls])=>{const b=document.createElement("button");b.className=cls;b.textContent=label;actions.append(b)});
  article.append(head,copy,stats,actions);feed.prepend(article);postText.value="";dialog.close();wirePost(article);
});
function wirePost(root){
 root.querySelector(".like-button")?.addEventListener("click",e=>{const b=e.currentTarget;b.classList.toggle("liked");b.innerHTML=b.classList.contains("liked")?"♥ <span>Liked</span>":"♡ <span>Like</span>"});
 root.querySelector(".comment-button")?.addEventListener("click",()=>alert("Comments are coming in a later TIKBOOK update."));
 root.querySelector(".share-button")?.addEventListener("click",()=>{if(navigator.share)navigator.share({title:"TIKBOOK",text:"Join the conversation on TIKBOOK"}).catch(()=>{});else alert("Sharing will be enabled in a later update.")});
}
document.querySelectorAll(".post").forEach(wirePost);
document.querySelectorAll(".follow-button").forEach(button=>button.addEventListener("click",()=>{if(!currentUser){showAuth("login");return}const active=button.classList.toggle("following");button.textContent=active?"Following":"Follow"}));
document.querySelectorAll("[data-view]").forEach(button=>button.addEventListener("click",()=>{
 const view=button.dataset.view;document.querySelectorAll("[data-view]").forEach(item=>item.classList.toggle("active",item.dataset.view===view));
 const labels={home:["Good to see you.","Discover ideas, creators and stories worth sharing."],discover:["Discover creators.","Find people and ideas that inspire you."],following:["Your community.","Catch up with the creators you follow."],notifications:["Notifications.","Your updates will appear here."],profile:currentUser?["Your profile.", "Signed in as @"+currentUser.username+". Profile editing is coming next."]:["Your profile.","Sign in to access your creator profile."]};
 document.getElementById("page-title").textContent=labels[view][0];document.getElementById("page-subtitle").textContent=labels[view][1];
 if(view==="profile"&&!currentUser)showAuth("login");
}));
document.querySelectorAll(".tab").forEach(button=>button.addEventListener("click",()=>{document.querySelectorAll(".tab").forEach(item=>item.classList.remove("active"));button.classList.add("active");document.getElementById("feed-heading").textContent=button.dataset.feed==="latest"?"Latest posts":"For you"}));
document.getElementById("search").addEventListener("keydown",event=>{if(event.key==="Enter"&&event.currentTarget.value.trim())alert("Creator and post search will be added in a later TIKBOOK update.")});
loadCurrentUser();
