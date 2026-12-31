import React,{useEffect,useMemo,useState} from 'react';
import {Area,AreaChart,CartesianGrid,Legend,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {STORAGE_KEY,initial,readStation,register,update,advance,complete,waiting,slack,clock,minutes,analytics} from './station.js';

export default function Station() {
  const [station,setStation]=useState(readStation);
  const [form,setForm]=useState(()=>({id:'',...station.defaults}));
  const [view,setView]=useState('pos'),[notice,setNotice]=useState(''),[editing,setEditing]=useState(null);
  useEffect(()=>{try{localStorage.setItem(STORAGE_KEY,JSON.stringify(station))}catch{setNotice('Browser storage is unavailable. Changes will last for this visit.')}},[station]);
  const results=useMemo(()=>view==='analytics'?analytics(station):null,[station,view]);
  const queue=waiting(station);
  function submit(e) {
    e.preventDefault();
    try {setStation(editing?update(station,editing,form):register(station,form));setForm({...form,id:''});
      setNotice(form.id.toUpperCase()+(editing?' updated.':' registered.')+' Queue updated.');setEditing(null)}
    catch(err){setNotice(err.message)}
  }
  function step() {setStation(s=>advance(s));setNotice('Station advanced by 30 minutes. Charging and queue updated.')}
  function setClock(value) {
    if(!value)return;
    setStation(s=>{let target=Math.floor(s.now/1440)*1440+minutes(value);
      if(target<s.now-1e-7)target+=1440;
      return advance(s,target-s.now)});
    setNotice('Station clock updated. Charging advanced to the selected time.');
  }
  function sample() {
    setStation(s=>{
      let next=s;
      for(const [id,energy,kw,urgency,leaving] of [
        ['EV-101',18,7.2,'normal','07:00'],['EV-102',12,7.2,'high','06:00'],
        ['EV-103',16,11,'normal','08:00'],['EV-104',9,3.3,'low','09:00']]) {
        if(!next.cars.some(c=>c.id===id))next=register(next,{id,energy,kw,urgency,leaving});
      }
      return next;
    });setNotice('Sample vehicles added.');
  }
  function finish(id){setStation(s=>complete(s,id));setNotice(id+' removed from the active station.')}
  function edit(c){setEditing(c.id);setForm({id:c.id,energy:c.energy,kw:c.kw,urgency:c.urgency,leaving:clock(c.departure)});setView('pos');
    setNotice('Editing '+c.id+'.')}
  const field=(key,value)=>setForm(f=>({...f,[key]:value}));
  const emergency=queue.filter(c=>c.urgency==='emergency');
  return <section className="station-view">
    <div className="station-heading"><div><div className="label">Station simulation</div><h2>Two-gun dispatch</h2>
      <p>Enter vehicles to manage the queue. Your station and recent history are saved in this browser.</p></div>
      <div className="station-clock">{clock(station.now)} <small>Day {Math.floor(station.now/1440)+1}</small></div></div>
    <div className="study-nav"><button className={'btn '+(view==='pos'?'primary':'')} onClick={()=>setView('pos')}>Station POS</button>
      <button className={'btn '+(view==='analytics'?'primary':'')} onClick={()=>setView('analytics')}>Current scheduling analytics</button></div>
    {notice&&<p role="status" className="notice">{notice}</p>}
    {view==='pos'&&<>
      <div className="metric-grid">{[['Charging guns',station.guns.filter(Boolean).length+' / 2'],['Waiting',queue.length],
        ['Emergency waiting',emergency.length],['At risk',queue.filter(c=>slack(c,station.now)<0).length]].map(([label,value])=>
        <div className="card kpi" key={label}><div className="label">{label}</div><div className="val">{value}</div></div>)}</div>
      <div className="station-grid"><div className="stack">
        <section className="card"><h2>Register arriving vehicle</h2><form onSubmit={submit}>
          <div className="form-field"><label>Vehicle number<input required readOnly={!!editing} placeholder="Enter vehicle number" value={form.id} onChange={e=>field('id',e.target.value)}/></label></div>
          <div className="form-row"><div className="form-field"><label>Leaving at<input required type="time" value={form.leaving} onChange={e=>field('leaving',e.target.value)}/></label></div>
          <div className="form-field"><label>Urgency<select value={form.urgency} onChange={e=>field('urgency',e.target.value)}>
            {['emergency','high','normal','low'].map(x=><option key={x}>{x}</option>)}</select></label></div></div>
          <div className="form-row"><div className="form-field"><label>Energy needed (kWh)<input required type="number" min="0.1" step="any" value={form.energy} onChange={e=>field('energy',e.target.value)}/></label></div>
          <div className="form-field"><label>Charger limit (kW)<input required type="number" min="0.1" step="any" value={form.kw} onChange={e=>field('kw',e.target.value)}/></label></div></div>
          <button className="btn primary" type="submit">{editing?'Save changes':'Register vehicle'}</button>
          {editing&&<button className="btn" type="button" onClick={()=>{setEditing(null);setForm({id:'',...station.defaults})}}>Cancel edit</button>}</form></section>
        <section className="card"><h2>Station control</h2><div className="form-field"><label>Station time
          <input type="time" value={clock(station.now)} onChange={e=>setClock(e.target.value)}/></label></div>
          <div className="study-nav"><button className="btn" onClick={step}>Advance 30 minutes</button>
            <button className="btn" onClick={sample}>Add sample vehicles</button></div></section>
      </div><div className="stack">
        {emergency.length>0&&<div className="alert">Emergency waiting · {emergency[0].id}
          <div className="study-nav">{station.guns.map((id,i)=>id&&<button className="btn warning" key={i} onClick={()=>{
            setStation(s=>({...s,guns:s.guns.map((v,j)=>j===i?emergency[0].id:v)}));
            setNotice('Emergency vehicle assigned. Previous vehicle returned to the queue.');
          }}>Replace Gun {i+1}</button>)}</div></div>}
        <section><h2>Charging guns</h2><div className="guns">{station.guns.map((id,i)=>{
          const c=station.cars.find(v=>v.id===id);
          return <article className="card gun-card" key={i}><div className="gun-top"><b>Gun {i+1}</b>
            <span className={'status '+(c?'on':'off')}>{c?'Charging':'Free'}</span></div>
            {c?<><p className="vehicle-id">{c.id}</p><p>{c.remaining.toFixed(2)} kWh remaining</p>
              <p>{c.kw} kW · leaves {clock(c.departure)} · {c.urgency}</p>
              <div className="study-nav"><button className="btn" onClick={()=>edit(c)}>Edit</button>
              <button className="btn" onClick={()=>finish(c.id)}>End session</button></div></>:<p>Waiting for a vehicle</p>}</article>
        })}</div></section>
        <section className="card"><h2>Waiting queue</h2><p>Priority follows urgency, then charging slack and departure.</p>
          {queue.length?<div className="table-wrap"><table><thead><tr><th>Rank</th><th>Vehicle</th><th>Urgency</th><th>Leaves</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>{queue.map((c,i)=><tr key={c.id}><td>{i+1}</td><td>{c.id}</td><td>{c.urgency}</td><td>{clock(c.departure)}</td><td>{slack(c,station.now)<0?'At risk':'Waiting'}</td><td><button className="btn small" onClick={()=>edit(c)}>Edit</button></td></tr>)}</tbody></table></div>:<p>No vehicles waiting.</p>}</section>
        <section className="card"><h2>Recent sessions</h2>{station.history.length?station.history.map((c,i)=>
          <div key={i}><p>{c.id} · {c.status} · {c.remaining.toFixed(2)} kWh remaining · {clock(c.finished)}</p>
            <button className="btn small" onClick={()=>{setForm({id:c.id,energy:c.energy,kw:c.kw,urgency:c.urgency,leaving:station.defaults.leaving});
              setNotice('Previous vehicle details loaded into the registration form.')}}>Reuse details</button></div>):<p>No completed sessions yet.</p>}</section>
      </div></div>
    </>}
    {view==='analytics'&&<section className="card"><h2>Current vehicle scheduling</h2>
      <p>Uses the remaining energy and time of the vehicles currently registered. Planning assumes independent chargers without a two-gun capacity limit.</p>
      {!results?<p>Register a vehicle to calculate schedules.</p>:results.error?<p role="alert">{results.error}</p>:<>
        <div className="table-wrap"><table><thead><tr><th>Method</th><th>Peak kW</th><th>Reduction %</th><th>Energy kWh</th></tr></thead>
          <tbody>{results.metrics.map(m=><tr key={m.name}><td>{m.name}</td><td>{m.peak.toFixed(2)}</td><td>{m.reduction.toFixed(2)}</td><td>{m.energy.toFixed(2)}</td></tr>)}</tbody></table></div>
        <div className="card chart-card"><h2>Load curves for current vehicles</h2><div className="chartbox">
          <ResponsiveContainer width="100%" height="100%"><AreaChart data={results.chart}>
            <CartesianGrid stroke="#374151" vertical={false}/><XAxis dataKey="label" interval={Math.max(1,Math.floor(results.chart.length/8))}/><YAxis unit=" kW"/><Tooltip/><Legend/>
            {[['immediate','#f87171'],['uniform','#60a5fa'],['water','#4ade80'],['optimal','#fbbf24']].map(([key,color])=>
              <Area key={key} dataKey={key} type="linear" stroke={color} fill="none" isAnimationActive={false}/>)}
          </AreaChart></ResponsiveContainer></div></div>
      </>}
    </section>}
    <button className="btn" onClick={()=>{if(window.confirm('Clear active vehicles and recent session history?')){
      setStation(initial());setEditing(null);setForm({id:'',...initial().defaults});setNotice('Station cleared.')}}}>Clear station</button>
  </section>;
}
