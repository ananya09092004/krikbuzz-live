
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import http from 'node:http';
import { WebSocketServer } from 'ws';
import bcrypt from 'bcryptjs';
import { db, seedAdmin } from './db.js';
import { auth, adminOnly, hashPassword, issueToken, publicUser } from './auth.js';
import { getScore, insertBall, addCommentary, scoreOver } from './match.js';
import { moderate, groundedAnswer, inningsSummary } from './ai.js';

const app=express();
app.use(cors({origin:true,credentials:true}));
app.use(express.json({limit:'1mb'}));
const server=http.createServer(app);
const wss=new WebSocketServer({noServer:true});
const PORT=process.env.PORT||4000;
seedAdmin(hashPassword('KrikbuzzAdmin123!'));

const rooms=new Map();
function broadcast(matchId,payload){
 const set=rooms.get(matchId); if(!set)return;
 for(const ws of set){
  if(ws.readyState!==1)continue;
  if(ws._replaying)ws._buffer.push(payload);
  else ws.send(JSON.stringify(payload));
 }
}
server.on('upgrade',(req,socket,head)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname!=='/ws'){socket.destroy();return;}
 wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
});
wss.on('connection',(ws,req)=>{
 const url=new URL(req.url,'http://localhost');
 const matchId=url.searchParams.get('matchId')||'demo';
 const since=Math.max(0,Number(url.searchParams.get('since'))||0);
 if(!rooms.has(matchId))rooms.set(matchId,new Set());
 const room=rooms.get(matchId);room.add(ws);
 ws._replaying=true;ws._buffer=[];
 const replay=db.prepare('SELECT * FROM balls WHERE match_id=? AND seq>? ORDER BY seq').all(matchId,since);
 replay.forEach(ball=>ws.send(JSON.stringify({type:'ball',...ball})));
 const high=replay.at(-1)?.seq||since;
 ws._replaying=false;
 ws._buffer.filter(b=>b.seq>high).sort((a,b)=>a.seq-b.seq).forEach(b=>ws.send(JSON.stringify(b)));
 ws.on('close',()=>{room.delete(ws);if(!room.size)rooms.delete(matchId);});
});

async function finishInnings(matchId,innings){
 const balls=db.prepare('SELECT * FROM balls WHERE match_id=? AND innings=? ORDER BY seq').all(matchId,innings);
 const summary=await inningsSummary(balls);
 db.prepare('INSERT OR REPLACE INTO innings_summaries(match_id,innings,summary_json) VALUES(?,?,?)')
  .run(matchId,innings,JSON.stringify(summary));
 broadcast(matchId,{type:'innings_summary',innings,summary});
}
async function createBall(matchId='demo'){
 const ball=insertBall(matchId);
 broadcast(matchId,{type:'ball',...ball});
 addCommentary(ball).then(commentary=>broadcast(matchId,{type:'commentary',seq:ball.seq,commentary})).catch(()=>{});
 const legal=db.prepare('SELECT COALESCE(SUM(legal),0) n FROM balls WHERE match_id=? AND innings=1').get(matchId).n;
 if(legal>0&&legal%6===0){
  const over=legal/6-1;
  scoreOver(matchId,1,over);
  if(legal===120)await finishInnings(matchId,1);
 }
 return ball;
}
let timer=null;
function startSimulator(){if(!timer)timer=setInterval(()=>createBall('demo').catch(console.error),3000);}
function stopSimulator(){if(timer){clearInterval(timer);timer=null;}}

app.get('/api/health',(_,res)=>res.json({status:'ok'}));
app.post('/api/auth/signup',(req,res)=>{
 const {email,password,name}=req.body||{};
 if(!email||!password||!name||String(password).length<8)return res.status(400).json({error:'Valid email, name and password (8+ chars) required'});
 try{
  const r=db.prepare('INSERT INTO users(email,password_hash,name,role) VALUES(?,?,?,?)')
   .run(String(email).toLowerCase(),hashPassword(password),name,'fan');
  const user=publicUser(r.lastInsertRowid);res.json({token:issueToken(user),user});
 }catch{return res.status(409).json({error:'Email already registered'});}
});
app.post('/api/auth/login',(req,res)=>{
 const {email,password}=req.body||{};
 const u=db.prepare('SELECT * FROM users WHERE email=?').get(String(email||'').toLowerCase());
 if(!u||!bcrypt.compareSync(password||'',u.password_hash))return res.status(401).json({error:'Invalid email or password'});
 const user=publicUser(u.id);res.json({token:issueToken(user),user});
});
app.get('/api/matches',(_,res)=>{
 const matches=db.prepare('SELECT * FROM matches').all().map(m=>{
  const s=getScore(m.id);return {...m,score:{runs:s.runs,wickets:s.wickets,overs:s.overs,runRate:s.runRate}};
 });
 res.json({matches});
});
app.get('/api/matches/:id/balls',(req,res)=>{
 const since=Math.max(0,Number(req.query.since)||0);
 res.json({balls:db.prepare('SELECT * FROM balls WHERE match_id=? AND seq>? ORDER BY seq').all(req.params.id,since)});
});
app.post('/api/matches/:id/predictions',auth,(req,res)=>{
 const {innings=1,over,bucket}=req.body||{};
 if(!Number.isInteger(Number(over))||Number(over)<0||!['0-5','6-10','11+'].includes(bucket))return res.status(400).json({error:'Invalid over or bucket'});
 const current=db.prepare('SELECT COALESCE(MAX(over_number),-1) n FROM balls WHERE match_id=? AND innings=?').get(req.params.id,innings).n;
 if(Number(over)<=current)return res.status(409).json({error:'Predictions lock when the over starts'});
 try{
  db.prepare('INSERT INTO predictions(match_id,user_id,innings,over_number,bucket) VALUES(?,?,?,?,?)')
   .run(req.params.id,req.user.id,innings,Number(over),bucket);
  res.json({ok:true,message:'Prediction saved'});
 }catch{return res.status(409).json({error:'One prediction per fan per over'});}
});
app.get('/api/matches/:id/leaderboard',(req,res)=>{
 const leaderboard=db.prepare(`SELECT u.name,SUM(p.points) points,COUNT(*) predictions
 FROM predictions p JOIN users u ON u.id=p.user_id WHERE p.match_id=?
 GROUP BY p.user_id ORDER BY points DESC,predictions DESC LIMIT 50`).all(req.params.id);
 res.json({leaderboard});
});
app.get('/api/matches/:id/chat',(req,res)=>{
 const messages=db.prepare('SELECT id,name,text,created_at FROM chat WHERE match_id=? ORDER BY id DESC LIMIT 50').all(req.params.id).reverse();
 res.json({messages});
});
const rate=new Map();
app.post('/api/matches/:id/chat',auth,async(req,res)=>{
 const text=String(req.body?.text||'').trim();
 if(!text||text.length>300)return res.status(400).json({error:'Message must be 1–300 characters'});
 const key=`${req.user.id}:${req.params.id}`,now=Date.now(),recent=(rate.get(key)||[]).filter(t=>now-t<10000);
 if(recent.length>=5)return res.status(429).json({error:'Rate limit: maximum 5 messages per 10 seconds'});
 recent.push(now);rate.set(key,recent);
 if(!(await moderate(text)))return res.status(422).json({error:'Message blocked by AI moderation'});
 const user=publicUser(req.user.id);
 const r=db.prepare('INSERT INTO chat(match_id,user_id,name,text) VALUES(?,?,?,?)').run(req.params.id,user.id,user.name,text);
 const message={id:r.lastInsertRowid,name:user.name,text,created_at:new Date().toISOString()};
 broadcast(req.params.id,{type:'chat',...message});res.json({message});
});
app.post('/api/matches/:id/ask',async(req,res)=>{
 const question=String(req.body?.question||'').trim();
 if(!question)return res.status(400).json({error:'Question required'});
 const balls=db.prepare('SELECT * FROM balls WHERE match_id=? ORDER BY seq').all(req.params.id);
 res.json({answer:await groundedAnswer(question,balls)});
});
app.post('/api/matches/:id/simulate',auth,adminOnly,async(req,res)=>{
 const action=req.body?.action||'step';
 if(action==='stop'){stopSimulator();return res.json({ok:true,simulator:'stopped'});}
 if(action==='start'){startSimulator();return res.json({ok:true,simulator:'running'});}
 const ball=await createBall(req.params.id);res.json({ok:true,ball});
});
app.get('/api/matches/:id/summary',(req,res)=>{
 const summaries=db.prepare('SELECT summary_json FROM innings_summaries WHERE match_id=? ORDER BY innings').all(req.params.id);
 res.json({summaries:summaries.map(x=>JSON.parse(x.summary_json))});
});
app.post('/api/matches/:id/push/subscribe',auth,(req,res)=>{
 const sub=req.body?.subscription;
 if(!sub)return res.status(400).json({error:'Subscription required'});
 db.prepare('INSERT OR IGNORE INTO push_subscriptions(user_id,subscription_json) VALUES(?,?)').run(req.user.id,JSON.stringify(sub));
 res.json({ok:true});
});
startSimulator();
server.listen(PORT,()=>console.log(`Krikbuzz API listening on ${PORT}`));
