
const $=id=>document.getElementById(id);
const sections=["login","lobby","room","game","finished"];
let socket=null,currentRoom=null,isAdmin=false,clock=null,seconds=20,answered=false,me=null;
function show(id){sections.forEach(s=>$(s).classList.toggle("hidden",s!==id));}
function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2600);}
async function api(url,body){const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error||"Falha na solicitação");return d;}
async function boot(){
 try{const r=await fetch("/api/me");const d=await r.json();if(d.user){me=d.user.username;isAdmin=d.user.admin;enterLobby();}}
 catch(e){}
 const c=await fetch("/api/question-counts").then(r=>r.json());$("narutoCount").textContent=c.naruto;$("onepieceCount").textContent=c.onepiece;
}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();$("loginError").textContent="";try{const d=await api("/api/login",{username:$("username").value.trim(),password:$("password").value});me=d.user.username;isAdmin=d.user.admin;enterLobby();}catch(err){$("loginError").textContent=err.message;}});
function enterLobby(){show("lobby");$("who").textContent=me;connect();}
function connect(){
 if(socket?.connected)return;
 socket=io();
 socket.on("connect",()=>$("connection").textContent="Conectado");
 socket.on("disconnect",()=>$("connection").textContent="Reconectando…");
 socket.on("room:update",updateRoom);
 socket.on("game:question",renderQuestion);
 socket.on("game:feedback",d=>{$("feedback").textContent=d.correct?`Correto! + pontos · Total: ${Math.round(d.score)}`:`Não foi dessa vez. Resposta: ${d.answer}`;});
 socket.on("game:progress",()=>{});
 socket.on("game:finished",renderFinished);
 socket.on("admin:live",d=>renderVip(d));
 socket.on("toast",toast);
}
function roomAction(event,data){return new Promise(resolve=>socket.emit(event,data,resolve));}
$("create").onclick=async()=>{const d=await roomAction("room:create",{name:$("roomName").value,theme:$("theme").value,difficulty:$("difficulty").value});if(!d?.ok)return toast(d?.error||"Não foi possível criar.");currentRoom=d.room.code;openRoom(d.room);};
$("join").onclick=async()=>{const d=await roomAction("room:join",{code:$("joinCode").value});if(!d?.ok)return toast(d?.error||"Erro");currentRoom=d.room.code;openRoom(d.room);};
$("random").onclick=async()=>{const d=await roomAction("room:random");if(!d?.ok)return toast(d?.error||"Erro");currentRoom=d.room.code;openRoom(d.room);};
function openRoom(r){show("room");updateRoom(r);}
function updateRoom(r){if(!r)return;currentRoom=r.code;$("roomTitle").textContent=r.name;$("roomCode").textContent=r.code;$("inviteCode").textContent=r.code;$("playerCount").textContent=`${r.players.length}/${r.maxPlayers}`;$("players").innerHTML=r.players.map(p=>`<div class="player"><span>${escapeHtml(p.username)}</span><b>${p.score} pts</b></div>`).join("");$("start").disabled=r.status!=="waiting"||r.players.length===0;$("start").textContent=r.status==="waiting"?"Iniciar partida":"Partida em andamento";}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("start").onclick=()=>socket.emit("game:start");
$("copy").onclick=async()=>{try{await navigator.clipboard.writeText(currentRoom);toast("Código copiado!");}catch(e){toast("Código: "+currentRoom);}};
$("leave").onclick=()=>{socket.disconnect();currentRoom=null;show("lobby");connect();};
$("logout").onclick=async()=>{socket?.disconnect();await fetch("/api/logout",{method:"POST"});me=null;isAdmin=false;show("login");};
function renderQuestion(q){show("game");answered=false;$("feedback").textContent="";$("gameTheme").textContent=currentRoom;$("progress").textContent=`Pergunta ${q.number}/${q.total}`;$("level").textContent=q.difficulty.toUpperCase();$("questionText").textContent=q.question;$("answers").innerHTML="";q.options.forEach(option=>{const b=document.createElement("button");b.className="answer";b.textContent=option;b.onclick=()=>{if(answered)return;answered=true;document.querySelectorAll(".answer").forEach(x=>x.disabled=true);socket.emit("game:answer",{answer:option});};$("answers").appendChild(b);});startClock(q.endsAt);}
function startClock(endsAt){clearInterval(clock);const tick=()=>{seconds=Math.max(0,Math.ceil((endsAt-Date.now())/1000));$("timer").textContent=seconds;if(seconds===0)clearInterval(clock);};tick();clock=setInterval(tick,250);}
function renderFinished(d){clearInterval(clock);show("finished");$("ranking").innerHTML=d.ranking.map((p,i)=>`<div class="scoreline ${i===0?"winner":""}"><span>${i+1}. ${escapeHtml(p.username)}</span><b>${p.score} pts</b></div>`).join("");}
$("backLobby").onclick=()=>{socket.disconnect();currentRoom=null;show("lobby");connect();};
$("vipButton").onclick=()=>$("vipPanel").classList.toggle("hidden");
$("closeVip").onclick=()=>$("vipPanel").classList.add("hidden");
function renderVip(d){$("vipContent").innerHTML=`<p><b>Pergunta atual:</b><br>${escapeHtml(d.question?.question||"—")}</p><p><b>Resposta correta:</b><br><span style="color:#ffda80">${escapeHtml(d.answer||"—")}</span></p>`;}
$("reveal").onclick=()=>socket.emit("admin:reveal");
$("next").onclick=()=>socket.emit("admin:next");
$("vipButton").classList.toggle("hidden",!isAdmin);
$("vipButton").ondblclick=()=>{};
(async()=>{const r=await fetch("/api/me").then(x=>x.json()).catch(()=>({}));if(r.user?.admin){isAdmin=true;$("vipButton").classList.remove("hidden");}})();

// Acesso VIP discreto: clique duas vezes no logotipo e informe a senha administrativa.
document.querySelector(".brand").addEventListener("dblclick",async()=>{
  const password=prompt("Senha de acesso VIP:");
  if(password===null)return;
  try{
    await api("/api/admin-login",{password});
    isAdmin=true;
    socket?.disconnect();
    connect();
    $("vipButton").classList.remove("hidden");
    toast("Acesso VIP autorizado.");
  }catch(err){toast(err.message);}
});

boot();
