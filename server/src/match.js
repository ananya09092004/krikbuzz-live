
import { db } from './db.js';
import { ballCommentary } from './ai.js';

const batters = ['Rohit Sharma','Virat Kohli','Shubman Gill','Suryakumar Yadav','KL Rahul'];
const bowlers = ['Pat Cummins','Mitchell Starc','Josh Hazlewood','Adam Zampa'];
const outcomes = [0,1,1,2,0,4,1,0,6,1,0,2,3,0,1,4,0,1,0,2];


export function getScore(matchId='demo') {
 const all=db.prepare('SELECT * FROM balls WHERE match_id=? ORDER BY seq').all(matchId);
 const innings=all.length?Math.max(...all.map(b=>b.innings)):1;
 const rows=all.filter(b=>b.innings===innings);
 let runs=0,wickets=0,legal=0;
 for(const b of rows){runs+=b.runs+b.extras;wickets+=b.wickets;if(b.legal)legal++;}
 const overs=`${Math.floor(legal/6)}.${legal%6}`;
 return {runs,wickets,overs,legalBalls:legal,innings,runRate:legal?Number((runs/(legal/6)).toFixed(2)):0,balls:rows};
}
export function insertBall(matchId='demo') {
 const last=db.prepare('SELECT * FROM balls WHERE match_id=? ORDER BY seq DESC LIMIT 1').get(matchId);
 const seq=(last?.seq||0)+1;
 let innings=last?.innings||1;
 let legalCount=db.prepare('SELECT COALESCE(SUM(legal),0) n FROM balls WHERE match_id=? AND innings=?').get(matchId,innings).n;
 if(legalCount>=120){innings+=1;legalCount=0;}
 const over_number=Math.floor(legalCount/6);
 const ball_in_over=(legalCount%6)+1;
 const runs=outcomes[Math.floor(Math.random()*outcomes.length)];
 const wickets=Math.random()<0.035?1:0;
 const ball={match_id:matchId,seq,innings,over_number,ball_in_over,batter:batters[Math.floor(Math.random()*batters.length)],bowler:bowlers[Math.floor(Math.random()*bowlers.length)],runs,extras:0,wickets,legal:1};
 const result=db.prepare(`INSERT INTO balls(match_id,seq,innings,over_number,ball_in_over,batter,bowler,runs,extras,wickets,legal)
 VALUES(@match_id,@seq,@innings,@over_number,@ball_in_over,@batter,@bowler,@runs,@extras,@wickets,@legal)`).run(ball);
 ball.id=result.lastInsertRowid;
 return ball;
}
export async function addCommentary(ball) {
 const commentary = await ballCommentary(ball);
 db.prepare('UPDATE balls SET commentary=? WHERE id=?').run(commentary,ball.id);
 return commentary;
}
export function startSimulator(io) {
 let busy=false;
 setInterval(async ()=>{
  if (busy) return; busy=true;
  try {
   const ball=insertBall('demo');
   io.to('match:demo').emit('ball',{type:'ball',...ball});
   addCommentary(ball).then(commentary=>io.to('match:demo').emit('commentary',{seq:ball.seq,commentary})).catch(()=>{});
   const legalCount=db.prepare('SELECT COALESCE(SUM(legal),0) n FROM balls WHERE match_id=?').get('demo').n;
   if (legalCount>0 && legalCount%6===0) scoreOver('demo',1,Math.floor(legalCount/6)-1);
  } catch(e) { console.error('simulator error',e); }
  finally { busy=false; }
 },3000);
}
export function scoreOver(matchId,innings,over) {
 const balls=db.prepare('SELECT runs,extras FROM balls WHERE match_id=? AND innings=? AND over_number=?').all(matchId,innings,over);
 if (!balls.length) return;
 const total=balls.reduce((s,b)=>s+b.runs+b.extras,0);
 const bucket=total<=5?'0-5':total<=10?'6-10':'11+';
 const preds=db.prepare('SELECT * FROM predictions WHERE match_id=? AND innings=? AND over_number=?').all(matchId,innings,over);
 const pointsFor=p=>p.bucket===bucket?10:(Math.abs(['0-5','6-10','11+'].indexOf(p.bucket)-['0-5','6-10','11+'].indexOf(bucket))===1?3:0);
 const update=db.prepare('UPDATE predictions SET points=? WHERE id=?');
 const tx=db.transaction(()=>preds.forEach(p=>update.run(pointsFor(p),p.id)));
 tx();
}
