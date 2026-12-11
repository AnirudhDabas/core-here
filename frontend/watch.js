'use strict';
const get = id => document.getElementById(id);
const units = {heart_rate:'beats per minute', respiratory_rate:'breaths per minute'};
const example = {heart_rate:[78,78,82,86,83,81,76,77,75], respiratory_rate:[17,16,16,18,17,16]};
const time = stamp => new Date(stamp).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});
let kind='heart_rate', session=null, sample=false, readings=[], timer, waiting=false;
function statusText(title,detail){get('status').textContent=title;get('message').textContent=detail;}
function plot() {
  const rows=sample ? example[kind].map((value,i)=>({value,taken_at:Date.UTC(2026,0,1,12,i)})) : readings.filter(r=>r.kind===kind);
  const last=rows.at(-1), svg=get('series');
  get('source').textContent=sample?'Illustrative watch readings':session?'Sharing session':'No device connected';
  get('measurement').textContent=last?String(Number(last.value.toFixed(1))):'—';
  get('unit').textContent=units[kind];
  document.querySelectorAll('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===kind)));
  svg.replaceChildren();
  function shape(name,attrs,label){
    const node=document.createElementNS('http://www.w3.org/2000/svg',name);
    Object.entries(attrs).forEach(([key,val])=>node.setAttribute(key,val));
    if(label!==undefined)node.textContent=label;
    svg.append(node);
    return node;
  }
  const times=rows.map(r=>new Date(r.taken_at).getTime()), values=rows.map(r=>r.value);
  const floor=Math.max(0,Math.floor(Math.min(...values)-2)), ceil=Math.ceil(Math.max(...values)+2);
  for(let i=0;i<3;i++){
    const y=15+i*52;
    shape('line',{x1:35,x2:580,y1:y,y2:y,stroke:'#547265','stroke-dasharray':'3 5'});
    if(last)shape('text',{x:2,y:y+4,fill:'#d1e0cf','font-size':14},Math.round(ceil-(ceil-floor)*i/2));
  }
  if(last){
    const points=rows.map((r,i)=>[40+(times[i]-times[0])/Math.max(1,times.at(-1)-times[0])*535,119-(r.value-floor)/(ceil-floor)*104]);
    shape('polyline',{points:points.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#dfefab','stroke-width':2});
    points.forEach(([cx,cy],i)=>{
      const dot=shape('circle',{cx,cy,r:4,fill:'#ecf6bb'});
      const title=document.createElementNS('http://www.w3.org/2000/svg','title');
      title.textContent=values[i]+' '+units[kind]+' · '+time(times[i]);dot.append(title);
    });
  }
  const detail=last?rows.length+' readings · '+time(times[0])+' – '+time(times.at(-1)):'No samples for this measurement';
  get('range').textContent=detail;svg.setAttribute('aria-label',detail+(last?' · Latest '+last.value+' '+units[kind]:''));
}
function controls(){
  get('preview').hidden=get('pair').hidden=!!session;
  get('stop').hidden=get('pairInfo').hidden=!session;
  get('preview').disabled=get('pair').disabled=get('stop').disabled=waiting;
  get('preview').textContent=sample?'Close sample preview':'Preview sample readings';
}
function clearSession(){
  clearTimeout(timer);session=null;sample=false;readings=[];get('pairing').value='';
  get('pairing').type='password';get('copy').textContent='Copy link';controls();plot();
}
function options(method,token){return {method,cache:'no-store',headers:token?{Authorization:'Bearer '+token}:{},signal:AbortSignal.timeout(10000)};}
async function poll(active){
  if(session!==active)return;
  try{
    const response=await fetch(active.path,options('GET',active.reader));
    if(session!==active)return;
    if(response.status===404){clearSession();statusText('Sharing session ended','The link expired or sharing was stopped.');return;}
    if(!response.ok)throw Error();
    const data=await response.json();
    if(session!==active||waiting)return;
    readings=data.readings;plot();
    if(!data.received_at)statusText('Waiting for the iPhone','Paste the private link into Dil Watch on the iPhone and allow access in Apple Health.');
    else if(Date.now()-Date.parse(data.received_at)>45000)statusText('Updates paused','Last contact at '+time(data.received_at)+'.');
    else statusText(readings.length?'Receiving Watch readings':'Companion connected',readings.length?'Last contact at '+time(data.received_at)+'. The graph uses measurement times.':'No readable new Watch samples have arrived.');
  }catch{if(session===active)statusText('Connection interrupted','Displayed readings are from the last successful check. Retrying.');}
  finally{if(session===active&&!waiting)timer=setTimeout(()=>poll(active),3000);}
}
get('pair').onclick=async()=>{
  if(waiting||session)return;
  waiting=true;controls();
  try{
    const response=await fetch('/watch-api/sessions',options('POST'));if(!response.ok)throw Error();
    const info=await response.json(), path='/watch-api/sessions/'+info.id;
    session={path,reader:info.reader};sample=false;readings=[];plot();
    get('pairing').value=new URL(path,location.origin).href+'#'+info.writer;
    const reachable=location.protocol==='https:'&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname);
    get('pairHelp').textContent='Expires at '+time(info.expires_at)+'. '+(reachable?'Share the link only with the participating iPhone.':'Device pairing requires a reachable HTTPS address. This local preview can exercise the relay.');
    void poll(session);
  }catch{statusText('Could not start sharing','The sharing service is unavailable. Try again.');}
  finally{waiting=false;controls();}
};
get('stop').onclick=async()=>{
  if(waiting||!session)return;
  const active=session;waiting=true;controls();clearTimeout(timer);
  try{
    const response=await fetch(active.path,options('DELETE',active.reader));
    if(!response.ok&&response.status!==404)throw Error();
    clearSession();statusText('Sharing ended','Readings have been cleared from this viewer.');
  }catch{statusText('Could not confirm disconnection','Stop sharing in the iPhone companion or retry here.');}
  finally{waiting=false;controls();}
};
get('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(get('pairing').value);get('copy').textContent='Copied';}
  catch{get('pairing').type='text';get('pairing').select();get('copy').textContent='Select and copy';}
};
get('preview').onclick=()=>{
  sample=!sample;
  statusText(sample?'Illustrative watch readings':'Choose a reading source',sample?'Sample session · No device is connected. Switch measurements to explore the display.':'Start a sharing session or preview sample readings.');
  controls();plot();
};
document.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;plot();});
plot();controls();
