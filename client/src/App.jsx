
import React,{useEffect,useMemo,useState} from 'react';

const API=import.meta.env.VITE_API_URL||'http://localhost:4000';
const MATCH='demo';
export default function App(){
 const [token,setToken]=useState(localStorage.getItem('token')||'');
 const [user,setUser]=useState(JSON.parse(localStorage.getItem('user')||'null'));
 const [mode,setMode]=useState('login'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState('');
 const [balls,setBalls]=useState([]),[score,setScore]=useState({runs:0,wickets:0,overs:'0.0',runRate:0});
 const [commentary,setCommentary]=useState('Waiting for the next delivery…');
 const [chat,setChat]=useState([]),[chatText,setChatText]=useState('');
 const [question,setQuestion]=useState('Who is the top scorer?'),[answer,setAnswer]=useState('');
 const [bucket,setBucket]=useState('6-10'),[leaderboard,setLeaderboard]=useState([]);
 const [tab,setTab]=useState('live'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const headers=useMemo(()=>token?{Authorization:`Bearer ${token}`,'Content-Type':'application/json'}:{'Content-Type':'application/json'},[token]);
 async function request(path,opts={}){const r=await fetch(API+path,{...opts,headers:{...headers,...opts.headers}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Request failed');return d;}
 async function refresh(){
  try{const d=await request(`/api/matches/${MATCH}/balls?since=0`);setBalls(d.balls);const sum=d.balls.reduce((a,b)=>({runs:a.runs+b.runs+b.extras,wickets:a.wickets+b.wickets,legal:a.legal+b.legal}),{runs:0,wickets:0,legal:0});setScore({runs:sum.runs,wickets:sum.wickets,overs:`${Math.floor(sum.legal/6)}.${sum.legal%6}`,runRate:sum.legal?Number((sum.runs/(sum.legal/6)).toFixed(2)):0});}
  catch(e){setError(e.message);}
 }
 useEffect(()=>{
  refresh();
  let ws, stopped=false, retry;
  const connect=()=>{
   const last=Number(localStorage.getItem('krikbuzz-last-seq')||0);
   const wsBase=API.replace(/^http/,'ws');
   ws=new WebSocket(`${wsBase}/ws?matchId=${MATCH}&since=${last}`);
   ws.onmessage=(event)=>{
    try{
     const msg=JSON.parse(event.data);
     if(msg.type==='ball'){
      setBalls(old=>old.some(x=>x.seq===msg.seq)?old:[...old,msg].sort((a,b)=>a.seq-b.seq));
      localStorage.setItem('krikbuzz-last-seq',String(Math.max(Number(localStorage.getItem('krikbuzz-last-seq')||0),msg.seq)));
     } else if(msg.type==='commentary') setCommentary(msg.commentary);
     else if(msg.type==='chat') setChat(old=>[...old,msg].slice(-40));
    }catch{}
   };
   ws.onclose=()=>{if(!stopped)retry=setTimeout(connect,1500);};
  };
  connect();
  return()=>{stopped=true;clearTimeout(retry);ws?.close();};
 },[]);
 useEffect(()=>{const n=balls.reduce((a,b)=>({runs:a.runs+b.runs+b.extras,wickets:a.wickets+b.wickets,legal:a.legal+b.legal}),{runs:0,wickets:0,legal:0});setScore({runs:n.runs,wickets:n.wickets,overs:`${Math.floor(n.legal/6)}.${n.legal%6}`,runRate:n.legal?Number((n.runs/(n.legal/6)).toFixed(2)):0});},[balls]);
 async function submitAuth(e){e.preventDefault();setBusy(true);setError('');try{const d=await request(`/api/auth/${mode}`,{method:'POST',body:JSON.stringify({email,password,name})});setToken(d.token);setUser(d.user);localStorage.setItem('token',d.token);localStorage.setItem('user',JSON.stringify(d.user));}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function sendChat(e){e.preventDefault();if(!chatText.trim())return;try{await request(`/api/matches/${MATCH}/chat`,{method:'POST',body:JSON.stringify({text:chatText})});setChatText('');}catch(e){setError(e.message);}}
 async function predict(){try{await request(`/api/matches/${MATCH}/predictions`,{method:'POST',body:JSON.stringify({innings:(balls.at(-1)?.innings||1),over:(()=>{const inn=balls.at(-1)?.innings||1;const n=balls.filter(b=>b.innings===inn&&b.legal).length;return Math.floor(n/6)+(n%6===0?0:1)})(),bucket})});setError('Prediction saved!');}catch(e){setError(e.message);}}
 async function ask(){try{const d=await request(`/api/matches/${MATCH}/ask`,{method:'POST',body:JSON.stringify({question})});setAnswer(d.answer);}catch(e){setError(e.message);}}
 async function loadBoard(){try{const d=await request(`/api/matches/${MATCH}/leaderboard`);setLeaderboard(d.leaderboard);}catch(e){setError(e.message);}}
 async function enablePush(){
  const vapid=import.meta.env.VITE_VAPID_PUBLIC_KEY;
  if(!vapid){setError('Add VITE_VAPID_PUBLIC_KEY and server VAPID keys before enabling push alerts.');return;}
  if(!('serviceWorker' in navigator)||!('PushManager' in window)){setError('Push notifications are not supported in this browser.');return;}
  try{
   const permission=await Notification.requestPermission();
   if(permission!=='granted')throw new Error('Notification permission denied.');
   const registration=await navigator.serviceWorker.ready;
   const key=Uint8Array.from(atob(vapid.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
   const subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
   await request(`/api/matches/${MATCH}/push/subscribe`,{method:'POST',body:JSON.stringify({subscription})});
   setError('Wicket notifications enabled.');
  }catch(e){setError(e.message);}
 }
 function logout(){localStorage.clear();setToken('');setUser(null);}
 const last=balls.slice(-8).reverse();
 return <main className="shell">
  <header className="top"><div className="brand"><span className="logo">K</span><div><b>krikbuzz<span>LIVE</span></b><small>THE MATCH NEVER STOPS</small></div></div><div className="topright"><span className="live"><i/> LIVE DEMO</span>{user?<button className="ghost" onClick={logout}>{user.name} · Logout</button>:<button className="ghost" onClick={()=>setTab('account')}>Sign in</button>}</div></header>
  <section className="hero"><div><p className="eyebrow">INTERNATIONAL FRIENDLY · DEMO MATCH</p><h1>India <em>vs</em> Australia</h1><p className="sub">A live match centre built for every fan.</p></div><div className="matchstate">1st INNINGS <b>● LIVE</b></div></section>
  <section className="scorecard"><div className="scoremain"><div className="flag">🇮🇳</div><div><small>INDIA</small><div className="score">{score.runs}<span>/{score.wickets}</span></div><p>{score.overs} Overs</p></div></div><div className="scoremeta"><div><small>RUN RATE</small><b>{score.runRate}</b></div><div><small>LAST 8 BALLS</small><b className="balls">{last.map(b=><i key={b.seq} className={b.wickets?'w':b.runs===4||b.runs===6?'boundary':''}>{b.wickets?'W':b.runs}</i>)}</b></div></div><div className="flag aus">🇦🇺</div></section>
  <nav className="tabs">{['live','predict','ask','leaderboard','account'].map(t=><button className={tab===t?'active':''} onClick={()=>{setTab(t);if(t==='leaderboard')loadBoard();}}>{t==='ask'?'Ask the match':t[0].toUpperCase()+t.slice(1)}</button>)}</nav>
  {error&&<div className="notice" role="status">{error}<button onClick={()=>setError('')}>×</button></div>}
  {tab==='live'&&<div className="columns"><section className="panel"><div className="panelhead"><div><small>LIVE COMMENTARY</small><h2>Ball by ball</h2></div><span className="pulse">UPDATING</span></div><div className="ai-comment"><span>✦ AI COMMENTARY</span><p>{commentary}</p></div><div className="feed">{balls.slice(-24).reverse().map(b=><article className="delivery" key={b.seq}><b>{b.over_number}.{b.ball_in_over}</b><span><strong>{b.batter}</strong> · {b.bowler}</span><i className={b.wickets?'w':b.runs===4||b.runs===6?'boundary':''}>{b.wickets?'W':b.runs}</i><small>{b.commentary||'Commentary generating…'}</small></article>)}</div></section><aside className="panel"><div className="panelhead"><div><small>FAN ZONE</small><h2>Live chat</h2></div><button className="ghost" onClick={enablePush} disabled={!user}>Wicket alerts</button></div><div className="chatlist">{chat.map((m,i)=><p key={m.id||i}><b>{m.name}</b><span>{m.text}</span></p>)}{!chat.length&&<p className="muted">Be the first to start the conversation.</p>}</div><form className="chatform" onSubmit={sendChat}><input value={chatText} onChange={e=>setChatText(e.target.value)} placeholder={user?'Say something…':'Sign in to chat'} disabled={!user}/><button disabled={!user}>Send</button></form><p className="hint">Community rules apply. Abusive messages are blocked.</p></aside></div>}
  {tab==='predict'&&<section className="panel single"><small>MAKE YOUR CALL</small><h2>How many runs in the next over?</h2><p className="muted">One prediction per fan per over. Locks when the over begins.</p><div className="choices">{['0-5','6-10','11+'].map(v=><button className={bucket===v?'chosen':''} onClick={()=>setBucket(v)}>{v} runs</button>)}</div><button className="primary" onClick={predict} disabled={!user}>Submit prediction</button>{!user&&<p className="hint">Sign in to submit a prediction.</p>}</section>}
  {tab==='ask'&&<section className="panel single"><small>AI MATCH ASSISTANT</small><h2>Ask the match</h2><p className="muted">Answers are calculated from stored match data, not guessed.</p><div className="askrow"><input value={question} onChange={e=>setQuestion(e.target.value)} onKeyDown={e=>e.key==='Enter'&&ask()}/><button className="primary" onClick={ask}>Ask</button></div>{answer&&<div className="answer"><b>✦ MATCH ANSWER</b><p>{answer}</p></div>}</section>}
  {tab==='leaderboard'&&<section className="panel single"><small>FAN LEADERBOARD</small><h2>Top predictors</h2><button className="ghost" onClick={loadBoard}>Refresh</button>{leaderboard.map((u,i)=><div className="rank"><b>#{i+1}</b><span>{u.name}</span><strong>{u.points} pts</strong></div>)}{!leaderboard.length&&<p className="muted">No scored predictions yet.</p>}</section>}
  {tab==='account'&&<section className="panel single authpanel"><small>YOUR KRikBUZZ ACCOUNT</small><h2>{user?'You are signed in':'Join the fan zone'}</h2>{user?<p>Welcome, {user.name}. Your role is {user.role}.</p>:<form onSubmit={submitAuth}><div className="choices"><button type="button" className={mode==='login'?'chosen':''} onClick={()=>setMode('login')}>Login</button><button type="button" className={mode==='signup'?'chosen':''} onClick={()=>setMode('signup')}>Sign up</button></div>{mode==='signup'&&<input placeholder="Your name" value={name} onChange={e=>setName(e.target.value)} required/>}<input type="email" placeholder="Email address" value={email} onChange={e=>setEmail(e.target.value)} required/><input type="password" placeholder="Password (8+ characters)" value={password} onChange={e=>setPassword(e.target.value)} required/><button className="primary" disabled={busy}>{busy?'Please wait…':mode==='login'?'Login':'Create account'}</button></form>}</section>}
  <footer><span>KRikBUZZ LIVE</span><span>Built for fans. Powered by live data + AI.</span><span>Demo match · data is simulated</span></footer>
 </main>
}
