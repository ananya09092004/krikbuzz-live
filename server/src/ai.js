
const key=()=>process.env.GEMINI_API_KEY;
async function generate(prompt,maxOutputTokens=160){
 if(!key()) return null;
 try{
  const model=process.env.GEMINI_MODEL||'gemini-2.0-flash';
  const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key()}`,{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:0.15,maxOutputTokens}})
  });
  if(!r.ok)return null;
  const d=await r.json();
  return d.candidates?.[0]?.content?.parts?.map(x=>x.text).join('').trim()||null;
 }catch{return null;}
}
export async function ballCommentary(b){
 const facts={batter:b.batter,bowler:b.bowler,runs:b.runs,wickets:b.wickets,extras:b.extras,over:`${b.over_number}.${b.ball_in_over}`};
 return await generate(`Write one short lively cricket commentary sentence using ONLY these facts. Do not add any other events, players or statistics: ${JSON.stringify(facts)}`)
 || `${b.batter} faces ${b.bowler}: ${b.runs} run(s)${b.wickets?', wicket!':'.'}`;
}
export async function moderate(text){
 if(/\b(idiot|stupid|moron|bastard|asshole|fuck|shit)\b/i.test(text))return false;
 const result=await generate(`Classify the chat message. Reply only SAFE or BLOCK. Block threats, hate, targeted harassment and sexual abuse. Message: ${text}`,20);
 return !result||!/\bBLOCK\b/i.test(result);
}
export async function groundedAnswer(question,balls){
 if(!balls.length)return 'There are no stored deliveries yet, so I cannot answer from match data.';
 const q=question.toLowerCase();
 const runs=balls.reduce((n,b)=>n+b.runs+b.extras,0);
 const wickets=balls.reduce((n,b)=>n+b.wickets,0);
 const legal=balls.reduce((n,b)=>n+b.legal,0);
 const facts={runs,wickets,overs:`${Math.floor(legal/6)}.${legal%6}`,runRate:legal?Number((runs/(legal/6)).toFixed(2)):0};
 if(/top scorer|most runs|highest scorer/.test(q)){
  const totals={};balls.forEach(b=>totals[b.batter]=(totals[b.batter]||0)+b.runs);
  const top=Object.entries(totals).sort((a,b)=>b[1]-a[1])[0];
  return top?`${top[0]} is the top scorer in stored match data with ${top[1]} runs.`:'No batter runs are recorded yet.';
 }
 if(/score|total runs|how many runs/.test(q))return `The stored score is ${runs}/${wickets} in ${facts.overs} overs.`;
 if(/wicket/.test(q))return `${wickets} wicket(s) have fallen in stored match data.`;
 if(/run rate/.test(q))return `The run rate from stored deliveries is ${facts.runRate}.`;
 if(/overs/.test(q))return `${facts.overs} overs have been completed (legal balls only).`;
 const text=await generate(`Answer only if supported by this stored match data. Do not infer or invent statistics. If unsupported, say you cannot answer. Data: ${JSON.stringify(facts)}. Question: ${question}`);
 return text||'I cannot answer that from the currently stored match data. Ask about score, wickets, overs, run rate or top scorer.';
}
export async function inningsSummary(balls){
 const facts={
  runs:balls.reduce((n,b)=>n+b.runs+b.extras,0),
  wickets:balls.reduce((n,b)=>n+b.wickets,0),
  deliveries:balls.length,
  boundaries:balls.filter(b=>b.runs===4||b.runs===6).length
 };
 const text=await generate(`Create exactly 3 short innings highlights using ONLY these facts. Do not invent players or events. Facts: ${JSON.stringify(facts)}`,120);
 return {facts,highlights:text?text.split(/\n+/).filter(Boolean).slice(0,3):[
  `The innings total is ${facts.runs}/${facts.wickets}.`,
  `${facts.deliveries} deliveries were recorded.`,
  `${facts.boundaries} deliveries scored a boundary.`
 ]};
}
