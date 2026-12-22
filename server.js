
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const session = require("express-session");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || "troque-este-segredo-em-producao";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "VIP2026";
const USERS = { Jose: process.env.DEMO_PASSWORD || "Jose1234" };

const sessionMiddleware = session({
  secret: SESSION_SECRET, resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 8*60*60*1000 }
});
app.use(express.json());
app.use(sessionMiddleware);
app.use(express.static(path.join(__dirname, "public")));
io.engine.use(sessionMiddleware);

const questions = JSON.parse(fs.readFileSync(path.join(__dirname,"data","questions.json"),"utf8"));
const rooms = new Map();
const socketUsers = new Map();

function safeUser(req) { return req.session.user ? { username:req.session.user, admin:!!req.session.admin } : null; }
function roomCode(){ return crypto.randomBytes(3).toString("hex").toUpperCase(); }
function publicRoom(room){
  return {code:room.code, name:room.name, theme:room.theme, status:room.status,
    players:[...room.players.values()].map(p=>({username:p.username,score:p.score})),
    maxPlayers:room.maxPlayers, questionNumber:room.questionIndex+1,
    totalQuestions:room.selectedQuestions.length};
}
function emitRoom(room){ io.to(room.code).emit("room:update",publicRoom(room)); }
function currentQuestion(room){
  const q=room.selectedQuestions[room.questionIndex];
  if(!q) return null;
  return {id:q.id,difficulty:q.difficulty,question:q.question,options:q.options,
    number:room.questionIndex+1,total:room.selectedQuestions.length,endsAt:room.endsAt};
}
function emitQuestion(room){
  const q=currentQuestion(room);
  if(!q) return;
  io.to(room.code).emit("game:question",q);
  // Private answer is sent only to authenticated admins in the room.
  for(const [sid, player] of room.players){
    if(player.admin) io.to(sid).emit("admin:live", {question:q,answer:room.selectedQuestions[room.questionIndex].answer});
  }
}
function endGame(room){
  room.status="finished"; clearTimeout(room.timer);
  const ranking=[...room.players.values()].sort((a,b)=>b.score-a.score);
  io.to(room.code).emit("game:finished",{ranking:ranking.map(p=>({username:p.username,score:p.score}))});
  emitRoom(room);
}
function advance(room){
  clearTimeout(room.timer);
  room.questionIndex++;
  if(room.questionIndex>=room.selectedQuestions.length) return endGame(room);
  room.endsAt=Date.now()+20000;
  emitQuestion(room); emitRoom(room);
  room.timer=setTimeout(()=>advance(room),20000);
}
function startGame(room){
  if(room.status==="playing") return;
  const pool=(questions[room.theme]||[]).filter(q=>room.difficulty==="Todos"||q.difficulty===room.difficulty);
  if(!pool.length) return;
  room.selectedQuestions=[...pool].sort(()=>Math.random()-.5).slice(0,10);
  room.questionIndex=0; room.status="playing";
  for(const p of room.players.values()){p.score=0;p.answered=false;}
  room.endsAt=Date.now()+20000;
  emitQuestion(room); emitRoom(room);
  room.timer=setTimeout(()=>advance(room),20000);
}

app.post("/api/login",(req,res)=>{
  const {username,password}=req.body||{};
  if(!username||!password||USERS[username]!==password) return res.status(401).json({error:"Usuário ou senha incorretos."});
  req.session.user=username; req.session.admin=false;
  res.json({user:safeUser(req)});
});
app.post("/api/admin-login",(req,res)=>{
  const {password}=req.body||{};
  if(password!==ADMIN_PASSWORD) return res.status(401).json({error:"Senha VIP incorreta."});
  if(!req.session.user) return res.status(401).json({error:"Entre primeiro com seu usuário."});
  req.session.admin=true;
  res.json({user:safeUser(req)});
});
app.post("/api/logout",(req,res)=>{req.session.destroy(()=>res.json({ok:true}));});
app.get("/api/me",(req,res)=>res.json({user:safeUser(req)}));
app.get("/api/question-counts",(req,res)=>res.json({naruto:questions.naruto.length,onepiece:questions.onepiece.length}));

io.on("connection",(socket)=>{
  const user=socket.request.session.user;
  if(!user){socket.disconnect(true);return;}
  socketUsers.set(socket.id,user);
  socket.on("room:create",(data,cb)=>{
    const code=roomCode();
    const theme=["naruto","onepiece"].includes(data?.theme)?data.theme:"naruto";
    const room={code,name:String(data?.name||"Sala de "+user).slice(0,32),theme,
      difficulty:["Todos","Fácil","Médio","Difícil","Apenas fãs"].includes(data?.difficulty)?data.difficulty:"Todos",
      maxPlayers:8,status:"waiting",players:new Map(),questionIndex:0,selectedQuestions:[],timer:null,endsAt:null};
    room.players.set(socket.id,{username:user,score:0,admin:!!socket.request.session.admin,answered:false});
    rooms.set(code,room); socket.join(code); socket.data.room=code;
    if(cb) cb({ok:true,room:publicRoom(room)});
    emitRoom(room);
  });
  socket.on("room:join",(data,cb)=>{
    const code=String(data?.code||"").toUpperCase().trim();
    const room=rooms.get(code);
    if(!room) return cb&&cb({ok:false,error:"Sala não encontrada."});
    if(room.status!=="waiting") return cb&&cb({ok:false,error:"A partida já começou."});
    if(room.players.size>=room.maxPlayers) return cb&&cb({ok:false,error:"Sala cheia."});
    room.players.set(socket.id,{username:user,score:0,admin:!!socket.request.session.admin,answered:false});
    socket.join(code);socket.data.room=code;
    cb&&cb({ok:true,room:publicRoom(room)});emitRoom(room);
  });
  socket.on("room:random",(cb)=>{
    const room=[...rooms.values()].find(r=>r.status==="waiting"&&r.players.size<r.maxPlayers);
    if(!room) return cb&&cb({ok:false,error:"Não há salas abertas. Crie uma!"});
    room.players.set(socket.id,{username:user,score:0,admin:!!socket.request.session.admin,answered:false});
    socket.join(room.code);socket.data.room=room.code;
    cb&&cb({ok:true,room:publicRoom(room)});emitRoom(room);
  });
  socket.on("game:start",()=>{
    const room=rooms.get(socket.data.room);
    if(!room||room.status!=="waiting") return;
    const host=[...room.players.values()][0];
    if(host.username!==user) return socket.emit("toast","Somente quem criou a sala pode iniciar.");
    startGame(room);
  });
  socket.on("game:answer",(data)=>{
    const room=rooms.get(socket.data.room);
    if(!room||room.status!=="playing")return;
    const player=room.players.get(socket.id);
    if(!player||player.answered)return;
    player.answered=true;
    const q=room.selectedQuestions[room.questionIndex];
    const correct=data?.answer===q.answer;
    if(correct) player.score+=Math.max(100,1000-Math.max(0,20000-(room.endsAt-Date.now()))/25);
    socket.emit("game:feedback",{correct,answer:q.answer,score:player.score});
    io.to(room.code).emit("game:progress",{username:user,answered:true});
    if([...room.players.values()].every(p=>p.answered)) advance(room);
  });
  socket.on("admin:reveal",()=>{
    const room=rooms.get(socket.data.room), player=room?.players.get(socket.id);
    if(!room||!player?.admin||room.status!=="playing")return;
    io.to(socket.id).emit("admin:live",{question:currentQuestion(room),answer:room.selectedQuestions[room.questionIndex].answer});
  });
  socket.on("admin:next",()=>{
    const room=rooms.get(socket.data.room), player=room?.players.get(socket.id);
    if(room&&player?.admin&&room.status==="playing") advance(room);
  });
  socket.on("disconnect",()=>{
    const code=socket.data.room, room=rooms.get(code);
    if(room){room.players.delete(socket.id);if(!room.players.size){clearTimeout(room.timer);rooms.delete(code);}else emitRoom(room);}
    socketUsers.delete(socket.id);
  });
});

server.listen(PORT,()=>console.log(`Quiz multiplayer em http://localhost:${PORT}`));
