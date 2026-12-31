import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Area, AreaChart, Bar, BarChart, Line, LineChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import './styles.css';

const root = import.meta.env.BASE_URL + 'study/';
const methods = ['immediate','observed','uniform','online','offline','lp'];
const names = {immediate:'Immediate',observed:'Observed, reconstructed',uniform:'Uniform spreading',
  online:'Online water-filling',offline:'Offline water-filling',lp:'Exact LP'};
const colors = ['#f87171','#a78bfa','#60a5fa','#2dd4bf','#4ade80','#fbbf24'];
const fmt = v => typeof v === 'number' ? v.toFixed(2) : '—';
const query = new URLSearchParams(window.location.search);
const shot = query.get('shot');
if(shot) document.body.classList.add('capture');
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
const initialTab = ['continuous','discrete','resource','comparison','demo'].includes(query.get('view')) ? query.get('view') : 'continuous';
const demoCars = [{name:'EV-101',energy:18},{name:'EV-102',energy:12},{name:'EV-103',energy:16},{name:'EV-104',energy:9}];

function Plot({title, data, series, bars=false}) {
  if(shot && shot!==slug(title)) return null;
  const Chart=bars?BarChart:LineChart;
  return <div className="card chart-card"><h2>{title}</h2><div className="chartbox">
    <ResponsiveContainer width="100%" height="100%"><Chart data={data} margin={{top:12,right:24,bottom:12,left:8}}>
      <CartesianGrid stroke="#374151" vertical={false}/><XAxis dataKey="label"/><YAxis/><Tooltip/><Legend/>
      {series.map(([key,label],i)=>bars?<Bar key={key} dataKey={key} name={label} fill={colors[i%colors.length]} isAnimationActive={false}/>:
        <Line key={key} type="linear" dataKey={key} name={label} stroke={colors[i%colors.length]} dot={false} isAnimationActive={false}/>)}
    </Chart></ResponsiveContainer></div></div>;
}

function Demo() {
  const [queue,setQueue]=useState(query.has('sample')?demoCars.slice(2):[]),[name,setName]=useState(''),[energy,setEnergy]=useState(12);
  const [guns,setGuns]=useState(query.has('sample')?demoCars.slice(0,2):[null,null]);
  function assign(q,g) {
    const next=[...g]; const waiting=[...q];
    for(let i=0;i<2;i++) if(!next[i] && waiting.length) next[i]=waiting.shift();
    setGuns(next);setQueue(waiting);
  }
  function add(e) {
    e.preventDefault(); if(!name.trim() || energy<=0) return;
    assign([...queue,{name:name.trim(),energy:Number(energy)}],guns);setName('');
  }
  function complete(i) {const next=[...guns];next[i]=null;assign(queue,next);}
  return <section className="card"><h2>Two-gun station · Demo</h2>
    <p>Interactive queue demonstration. These entries are separate from the research results.</p>
    <form onSubmit={add} className="form-row"><input required placeholder="Vehicle name" value={name} onChange={e=>setName(e.target.value)}/>
      <input type="number" min="1" value={energy} onChange={e=>setEnergy(e.target.value)}/><button className="btn primary">Add vehicle</button></form>
    <div className="guns">{guns.map((g,i)=><article className="card" key={i}><h3>Gun {i+1}</h3>
      {g?<><p>{g.name} · {g.energy} kWh</p><button className="btn" onClick={()=>complete(i)}>Complete</button></>:<p>Free</p>}</article>)}</div>
    <h3>Waiting queue</h3>{queue.length?queue.map((g,i)=><p key={i}>{g.name} · {g.energy} kWh</p>):<p>Empty</p>}
  </section>;
}

function App() {
  const [tab,setTab]=useState(initialTab),[summary,setSummary]=useState(null),[days,setDays]=useState(null);
  const [discrete,setDiscrete]=useState(null),[resource,setResource]=useState(null),[comparison,setComparison]=useState(null);
  const [resourceCurves,setResourceCurves]=useState(null),[penalty,setPenalty]=useState(null);
  const [setting,setSetting]=useState('7kw_15min'),[day,setDay]=useState(''),[error,setError]=useState('');
  const [subset,setSubset]=useState('all');
  const [visible,setVisible]=useState(methods);
  useEffect(()=>{
    fetch(root+'continuous_summary.json').then(r=>{if(!r.ok)throw Error('Study files unavailable');return r.json()}).then(setSummary).catch(e=>setError(e.message));
    fetch(root+'discrete_summary.json').then(r=>r.ok?r.json():null).then(setDiscrete).catch(()=>{});
    fetch(root+'resource_summary.json').then(r=>r.ok?r.json():null).then(setResource).catch(()=>{});
    fetch(root+'comparison.json').then(r=>r.ok?r.json():null).then(setComparison).catch(()=>{});
    fetch(root+'resource_curves.json').then(r=>r.ok?r.json():null).then(setResourceCurves).catch(()=>{});
    fetch(root+'penalty_summary.json').then(r=>r.ok?r.json():null).then(setPenalty).catch(()=>{});
  },[]);
  useEffect(()=>{
    let active=true;setDays(null);
    fetch(root+setting+'_days.json').then(r=>{if(!r.ok)throw Error('Daily data unavailable');return r.json()})
      .then(x=>{if(active){setDays(x.days);setDay(x.days.find(d=>d.weekday)?.date||x.days[0]?.date)}})
      .catch(e=>active&&setError(e.message));return ()=>{active=false};
  },[setting]);
  const selected=days?.find(d=>d.date===day);
  const chart=selected?selected.methods.immediate.load_kw.map((_,i)=>({time:
    String(Math.floor(i*Number(setting.split('_')[1].replace('min',''))/60)).padStart(2,'0')+':'+
    String(i*Number(setting.split('_')[1].replace('min',''))%60).padStart(2,'0'),
    ...Object.fromEntries(methods.map(m=>[m,selected.methods[m].load_kw[i]]))})): [];
  const stats=summary?.settings[setting]?.stats;
  function table(rows,columns) {return <div className="table-wrap"><table><thead><tr>{columns.map(c=><th key={c[0]}>{c[1]}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={i}>{columns.map(c=><td key={c[0]}>{typeof r[c[0]]==='number'?fmt(r[c[0]]):String(r[c[0]]??'—')}</td>)}</tr>)}</tbody></table></div>}
  return <main className="study-app"><header><div className="label">EV charging research</div>
    <h1>Feasibility-first study</h1><p>Results loaded from saved study files.</p></header>
    <nav className="study-nav">{[['continuous','ACN sessions'],['discrete','Quantum benchmark'],['resource','225-home simulation'],['comparison','Paper comparison'],['demo','Two-gun demo']].map(([id,label])=>
      <button key={id} className={'btn '+(tab===id?'primary':'')} onClick={()=>setTab(id)}>{label}</button>)}</nav>
    {error&&<p role="alert">{error}</p>}
    {tab==='continuous'&&<section>
      <div className="card"><h2>Real ACN sessions</h2><div className="form-row">
      <label>Setting <select value={setting} onChange={e=>setSetting(e.target.value)}>{Object.keys(summary?.settings||{}).map(k=><option key={k}>{k}</option>)}</select></label>
      <label>Arrival day <select value={day} onChange={e=>setDay(e.target.value)}>{days?.map(d=><option key={d.date}>{d.date}</option>)}</select></label></div>
      {selected&&<p>{selected.sessions} sessions · maximum energy error {Math.max(...methods.map(m=>selected.methods[m].max_energy_error_kwh)).toExponential(2)} kWh</p>}</div>
      {stats&&<div className="card"><h2>Policy summary</h2><select value={subset} onChange={e=>setSubset(e.target.value)}>
        <option value="all">All days</option><option value="weekdays">Weekdays</option></select>
        {table(methods.map(m=>({method:names[m],...stats[subset][m]})),[
        ['method','Policy'],['peak_kw','Mean peak kW'],['reduction_pct','Reduction %'],['gap_to_lp_pct','Gap to LP %'],['served','Sessions served']])}</div>}
      {stats&&<Plot bars title="ACN peak reduction (%)" data={methods.map(m=>({label:names[m],reduction:stats.all[m].reduction_pct}))} series={[['reduction','Reduction %']]}/>}
      {(!shot||shot==='daily-load-curves')&&<div className="card chart-card"><h2>Daily load curves</h2><div className="study-nav">{methods.map(m=><button key={m} className="btn" aria-pressed={visible.includes(m)}
        onClick={()=>setVisible(v=>v.includes(m)?v.filter(x=>x!==m):[...v,m])}>{names[m]} {visible.includes(m)?'✓':''}</button>)}</div>
      <div className="chartbox"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chart}>
        <CartesianGrid stroke="#374151" vertical={false}/><XAxis dataKey="time" interval={Math.max(1,Math.floor(chart.length/8))}/><YAxis unit=" kW"/><Tooltip/><Legend/>
        {methods.map((m,i)=>visible.includes(m)&&<Area key={m} type="linear" dataKey={m} name={names[m]} stroke={colors[i]} fill="none" isAnimationActive={false}/>)}
      </AreaChart></ResponsiveContainer></div></div>}
    </section>}
    {tab==='discrete'&&<section className="card"><h2>State-vector benchmark</h2>
      {discrete&&<>
        <Plot title="Optimal sample probability · penalty QAOA" data={Object.entries(discrete.summary).map(([n,r])=>({label:n,p1:r.penalty['1'].popt,p2:r.penalty['2'].popt,p3:r.penalty['3'].popt,uniform:r.uniform_bits_popt}))}
          series={[['p1','p=1'],['p2','p=2'],['p3','p=3'],['uniform','Uniform bits']]}/>
        <Plot title="Optimal sample probability · XY mixer" data={Object.entries(discrete.summary).map(([n,r])=>({label:n,p1:r.xy['1'].popt,p3:r.xy['3'].popt,p5:r.xy['5'].popt,uniform:r.uniform_feasible_popt}))}
          series={[['p1','p=1'],['p3','p=3'],['p5','p=5'],['uniform','Uniform feasible']]}/>
        <Plot title="Instances solved · classical and quantum" data={Object.entries(discrete.summary).map(([n,r])=>({label:n,feasible:100*r.random_feasible_success,greedy:100*r.greedy_success,sa:100*r.annealing_success,qaoa:100*r.penalty['3'].success}))}
          series={[['feasible','Random feasible'],['greedy','Greedy'],['sa','Annealing'],['qaoa','QAOA p=3']]}/>
      </>}
      {penalty&&<Plot title="Penalty weight sensitivity · p=3" data={Object.entries(penalty.summary).map(([k,r])=>({label:k,popt:r['3'].popt,pfeas:r['3'].pfeas}))}
        series={[['popt','P optimum'],['pfeas','P feasible']]}/>}
      {discrete?Object.entries(discrete.summary).map(([n,r])=><article key={n}>
      <h3>{n} qubits</h3><p>Median feasible schedules {r.feasible_median}</p>
      {table(['penalty','xy'].flatMap(m=>Object.entries(r[m]).map(([depth,v])=>({method:m,depth,...v}))),
        [['method','Mixer'],['depth','Depth'],['popt','P optimum'],['pfeas','P feasible'],['success','Success']])}</article>):<p>Results pending.</p>}</section>}
    {tab==='resource'&&<section className="card"><h2>225-home synthetic resource study</h2>
      {resource&&<>
        <Plot bars title="Grid import peak reduction (%)" data={Object.entries(resource.summary.primary).filter(([m])=>m!=='immediate').map(([m,v])=>({label:m,reduction:v.reduction_pct.mean}))} series={[['reduction','Reduction %']]}/>
        <Plot title="Battery capacity sensitivity (%)" data={[0,1200,2400,3600,4800].map(k=>({label:String(k),reduction:resource.summary['pv1050_b'+k+'_eta1'].battery.reduction_pct.mean}))} series={[['reduction','Reduction %']]}/>
        <Plot title="Conversion efficiency sensitivity (%)" data={[1,0.95,0.9].map(k=>({label:String(k),reduction:resource.summary['pv1050_b3600_eta'+k].battery.reduction_pct.mean}))} series={[['reduction','Reduction %']]}/>
        <Plot title="PV capacity sensitivity (%)" data={[0,530,1050].map(k=>({label:String(k),reduction:resource.summary['pv'+k+'_b3600_eta1'].battery.reduction_pct.mean}))} series={[['reduction','Reduction %']]}/>
      </>}
      {resourceCurves&&<Plot title="Mean grid import load · 30 seeds (kW)" data={resourceCurves} series={[['immediate','Immediate'],['water','Water-filling'],['v2g','V2G'],['battery','V2G + battery']]}/>}
      {resource?Object.entries(resource.summary).map(([s,ms])=><article key={s}><h3>{s}</h3>
      {table(Object.entries(ms).map(([method,v])=>({method,peak:v.peak_kw.mean,reduction:v.reduction_pct.mean})),[['method','Method'],['peak','Peak kW'],['reduction','Reduction %']])}</article>):<p>Results pending.</p>}</section>}
    {tab==='comparison'&&<section className="card"><h2>Paper versus new results</h2>
      {comparison&&<Plot bars title="Weekday peak reduction · paper and new (%)" data={comparison.rows.filter(r=>r.result.startsWith('T3 ')&&r.result.endsWith('reduction weekdays')).map(r=>({label:r.result.split(' ')[1],paper:r.paper,new:r.new}))} series={[['paper','Paper'],['new','New']]}/>}
      {comparison?table(comparison.rows,
      [['result','Result'],['paper','Paper'],['new','New'],['difference','Difference'],['unit','Unit']]):<p>Comparison pending.</p>}</section>}
    {tab==='demo'&&<Demo/>}
  </main>;
}
createRoot(document.getElementById('root')).render(<App/>);
