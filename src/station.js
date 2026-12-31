// Local station simulation. Times are absolute minutes from the first day.
export const STORAGE_KEY='ev-station-v2';
export const priorities={emergency:0,high:1,normal:2,low:3};
export const minutes=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};
export const clock=t=>String(Math.floor((t%1440)/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
export const initial=()=>({now:1080,cars:[],guns:[null,null],history:[],defaults:{leaving:'07:00',energy:12,kw:7.2,urgency:'normal'}});
export function readStation(){
  try {const s=JSON.parse(localStorage.getItem(STORAGE_KEY));return s && Array.isArray(s.cars)&&Array.isArray(s.guns)&&Number.isFinite(s.now)?s:initial()}
  catch{return initial()}
}
export function assign(s) {
  const guns=s.guns.map(id=>s.cars.some(c=>c.id===id)?id:null);
  const waiting=s.cars.filter(c=>c.arrival<=s.now&&!guns.includes(c.id)).sort((a,b)=>
    priorities[a.urgency]-priorities[b.urgency] || slack(a,s.now)-slack(b,s.now) ||
    a.departure-b.departure || a.arrival-b.arrival || a.id.localeCompare(b.id));
  for(let i=0;i<2;i++) if(!guns[i]&&waiting.length) guns[i]=waiting.shift().id;
  return {...s,guns};
}
export const slack=(c,now)=>c.departure-now-60*c.remaining/c.kw;
export function waiting(s) {
  return s.cars.filter(c=>c.arrival<=s.now&&!s.guns.includes(c.id)).sort((a,b)=>
    priorities[a.urgency]-priorities[b.urgency] || slack(a,s.now)-slack(b,s.now) ||
    a.departure-b.departure || a.arrival-b.arrival);
}
export function register(s,form) {
  const id=form.id.trim().toUpperCase(),energy=Number(form.energy),kw=Number(form.kw);
  if(!id||!Number.isFinite(energy)||!Number.isFinite(kw)||energy<=0||kw<=0||!form.leaving) throw Error('Enter a vehicle number, energy, charger limit and departure time.');
  if(s.cars.some(c=>c.id===id)) throw Error('This vehicle is already registered.');
  if(s.cars.length>=60) throw Error('The station supports up to 60 active vehicles.');
  let departure=Math.floor(s.now/1440)*1440+minutes(form.leaving);
  if(departure<=s.now) departure+=1440;
  const car={id,arrival:s.now,departure,energy,remaining:energy,kw,urgency:form.urgency in priorities?form.urgency:'normal'};
  return assign({...s,cars:[...s.cars,car],defaults:{leaving:form.leaving,energy,kw,urgency:car.urgency}});
}
export function update(s,id,form) {
  const c=s.cars.find(v=>v.id===id);
  if(!c) throw Error('Vehicle is no longer active.');
  const energy=Number(form.energy),kw=Number(form.kw),delivered=c.energy-c.remaining;
  if(!Number.isFinite(energy)||!Number.isFinite(kw)||energy<=delivered||kw<=0||!form.leaving)
    throw Error('Energy must exceed the amount already delivered, and charger limit must be positive.');
  let departure=Math.floor(s.now/1440)*1440+minutes(form.leaving);
  if(departure<=s.now)departure+=1440;
  return assign({...s,cars:s.cars.map(v=>v.id===id?{...v,energy,remaining:energy-delivered,kw,departure,urgency:form.urgency}:v),
    defaults:{leaving:form.leaving,energy,kw,urgency:form.urgency}});
}
function finish(s,id,status) {
  const c=s.cars.find(v=>v.id===id);if(!c)return s;
  return assign({...s,cars:s.cars.filter(v=>v.id!==id),guns:s.guns.map(v=>v===id?null:v),
    history:[{...c,status,finished:s.now},...s.history].slice(0,100)});
}
export const complete=(s,id)=>finish(s,id,'Completed by operator');
export function advance(s,delta=30) {
  const end=s.now+delta;let next=assign(s);
  while(next.now<end) {
    for(const c of [...next.cars]) if(c.departure<=next.now) next=finish(next,c.id,c.remaining<1e-7?'Completed':'Departed with energy remaining');
    const active=next.cars.filter(c=>next.guns.includes(c.id));
    const step=Math.min(end-next.now,...next.cars.map(c=>Math.max(0,c.departure-next.now)),
      ...active.map(c=>c.remaining/c.kw*60));
    if(step<=1e-8) break;
    const ids=new Set(active.map(c=>c.id));
    next={...next,now:next.now+step,cars:next.cars.map(c=>ids.has(c.id)?{...c,remaining:Math.max(0,c.remaining-c.kw*step/60)}:c)};
    for(const c of [...next.cars]) if(c.remaining<1e-7||c.departure<=next.now+1e-7)
      next=finish(next,c.id,c.remaining<1e-7?'Completed':'Departed with energy remaining');
  }
  return {...next,now:end};
}

// Continuous charging comparisons over the remaining windows, with no site cap.
// The optimal peak is found by a max-flow feasibility search.
export function analytics(s) {
  const cars=s.cars.filter(c=>c.remaining>1e-7&&c.departure>s.now);
  if(!cars.length)return null;
  const dt=.5, horizon=Math.max(1,Math.ceil(Math.max(...cars.map(c=>c.departure-s.now))/30));
  const windows=cars.map(c=>({a:Math.max(0,Math.floor((c.arrival-s.now)/30)),
    d:Math.min(horizon,Math.ceil((c.departure-s.now)/30)),e:c.remaining,kw:c.kw}));
  function fill(load,w) {
    let lo=0,hi=Math.max(0,...load)+w.kw;
    for(let k=0;k<45;k++){const mid=(lo+hi)/2;let e=0;
      for(let t=w.a;t<w.d;t++)e+=Math.min(w.kw,Math.max(0,mid-load[t]))*dt;
      if(e<w.e)lo=mid;else hi=mid;
    }
    return Array.from({length:horizon},(_,t)=>t>=w.a&&t<w.d?Math.min(w.kw,Math.max(0,(lo+hi)/2-load[t])):0);
  }
  const immediate=Array(horizon).fill(0),uniform=Array(horizon).fill(0),water=Array(horizon).fill(0);
  if(windows.some(w=>w.d<=w.a||w.e>(w.d-w.a)*w.kw*dt+1e-6))
    return {error:'A vehicle cannot receive its remaining energy before departure at its charger limit.'};
  for(const w of windows) {
    let e=w.e;
    for(let t=w.a;t<w.d;t++){const power=Math.min(w.kw,e/dt);immediate[t]+=power;e-=power*dt;uniform[t]+=w.e/((w.d-w.a)*dt)}
  }
  for(const w of [...windows].sort((a,b)=>a.d-b.d||b.e-a.e)) {
    const p=fill(water,w);p.forEach((v,t)=>water[t]+=v);
  }
  function flow(z) {
    const n=windows.length, sink=1+n+horizon, graph=Array.from({length:sink+1},()=>[]);
    function edge(a,b,c){const f={to:b,cap:c,rev:graph[b].length},r={to:a,cap:0,rev:graph[a].length};graph[a].push(f);graph[b].push(r);return f}
    const links=[];
    windows.forEach((w,i)=>{edge(0,1+i,w.e);for(let t=w.a;t<w.d;t++)links.push([t,edge(1+i,1+n+t,w.kw*dt)])});
    for(let t=0;t<horizon;t++)edge(1+n+t,sink,z*dt);
    let total=0;
    while(true){
      const level=Array(sink+1).fill(-1),q=[0];level[0]=0;
      for(let j=0;j<q.length;j++)for(const e of graph[q[j]])if(e.cap>1e-9&&level[e.to]<0){level[e.to]=level[q[j]]+1;q.push(e.to)}
      if(level[sink]<0)break;
      const ptr=Array(sink+1).fill(0);
      function dfs(v,f){if(v===sink)return f;
        for(;ptr[v]<graph[v].length;ptr[v]++){const e=graph[v][ptr[v]];if(e.cap<=1e-9||level[e.to]!==level[v]+1)continue;
          const x=dfs(e.to,Math.min(f,e.cap));if(x>1e-9){e.cap-=x;graph[e.to][e.rev].cap+=x;return x}}
        return 0}
      let x;while((x=dfs(0,Infinity))>1e-9)total+=x;
    }
    const load=Array(horizon).fill(0);
    links.forEach(([t,e])=>load[t]+=graph[e.to][e.rev].cap/dt);
    return {total,load};
  }
  const demand=windows.reduce((a,w)=>a+w.e,0);
  let lo=0,hi=Math.max(...water);
  for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(flow(mid).total>=demand-1e-8)hi=mid;else lo=mid}
  const optimum=flow(hi+1e-7).load;
  const series=[['immediate',immediate],['uniform',uniform],['water',water],['optimal',optimum]];
  const baseline=Math.max(...immediate);
  return {demand,metrics:series.map(([name,load])=>({name,peak:Math.max(...load),
    reduction:100*(1-Math.max(...load)/baseline),energy:load.reduce((a,b)=>a+b,0)*dt})),
    chart:immediate.map((_,t)=>({label:clock(s.now+t*30),...Object.fromEntries(series.map(([k,v])=>[k,v[t]]))}))};
}
