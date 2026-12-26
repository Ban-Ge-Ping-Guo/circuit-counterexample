

'use strict'
const $=id=>document.getElementById(id),cases={
 divider:['01　分压器','两个电阻相等，能看出分子写反了吗？','Vin * R2 / (R1 + R2)','上臂是 R1，下臂是 R2。输出取自 R2 两端，所以分子应用 R2。试把 R2 加倍。'],
 bridge:['02　惠斯通电桥','电桥失衡时，横向支路还能忽略吗？','', '两边分压相等时，R5 中没有电流。改变一条桥臂后，左边输出还会受右边影响。'],
 parallel:['03　并联网络','两只电阻并联，等效阻值比谁小？','R1 + R2','两条支路共用端电压。等效电导是两条支路的电导之和，可以试试串联公式。'],
 rc:['04　单电容','下臂改变后，充电还需要同样久吗？','R1 * R2 / (R1 + R2) * C1','算时间常数时将独立电压源置零。电容看见的是 R1 与 R2 并联后的等效电阻。']
}
let type='divider',sel='R2',doc,bench,deltas={},trial,base,searchReport=null,drag
const units={R:'Ω',V:'V',C:'F',voltage:'V',resistance:'Ω',tau:'s'}
function print(v,sig=5){
 if(!Number.isFinite(v))return '—'
 const [k,s]=[[1e9,'G'],[1e6,'M'],[1e3,'k'],[1,''],[.001,'m'],[1e-6,'u'],[1e-9,'n'],[1e-12,'p'],[1e-15,'f']].find(([k])=>v!==0&&Math.abs(v)>=k)||[1,'']
 return +((v/k).toPrecision(sig))+s
}
const svgText=(x,y,v,cls='',a='middle')=>`<text class="${cls}" x="${x}" y="${y}" text-anchor="${a}">${v}</text>`
const path=d=>`<path d="${d}"/>`,pin=(x,y)=>`<circle class="joint" cx="${x}" cy="${y}" r="4.6"/>`
function draw(){
 const v=trial.values
 function part(id,x,y,dir=1){
  const selected=sel===id,kind=id[0]
  const text=print(v[id])+units[kind]
  const symbol=kind==='R'?path('M0 -71V-41l-10 5 20 10 -20 10 20 10 -20 10 20 10 -20 10 20 10 -10 6 V71'):kind==='C'?path('M0 -71 V-7 M-25 -7 H25 M-25 7 H25 M0 7 V71'):
  '<circle r="29"/>'+path('M0 -71V-29 M0 29V71 M-6 -12H6 M0 -18V-6 M-6 12H6')
  return `<g class="part ${selected?'active':''}" data-id="${id}" role="button" tabindex="0" aria-label="${id} ${text}" transform="translate(${x} ${y})">
  ${dir===0?'<rect class="bg" x="-69" y="-57" width="138" height="114" rx="7"/><g transform="rotate(90)">'+symbol+'</g>'+svgText(0,-26,id)+svgText(0,39,text):
  `<rect class="bg" x="${dir===1?-34:-125}" y="-57" width="159" height="114" rx="7"/>`+symbol+svgText(dir*74,-6,id)+svgText(dir*74,19,text)}
  </g>`
 }
 const ground=x=>path(`M${x} 346v23 m-19 0h38 m-31 8h24 m-17 8h10`)+pin(x,346)
 const tap=(x,y,label)=>pin(x,y)+svgText(x-10,y-14,label,'sample','end')
 const value=print(trial.answer)+units[doc.mode]
 let result=''
 if(type==='parallel'){
  result=path('M180 62H464 M180 346H464 M180 62V133 M464 62V133 M180 275V346 M464 275V346 M322 62 V23')+part('R1',180,204,-1)+part('R2',464,204)+ground(322)+tap(322,62,'OUT')+svgText(329,196,'R eq')+svgText(329,224,value,'sample')
 }else{
  const split=type==='bridge'||type==='rc',x=split?239:346,right=split?531:346
  result=path(`M101 133V62 H${type==='rc'?x:right} M101 275 V346 H${right}`)+part('Vin',101,204,-1)+part('R1',x,133)+part('R2',x,275)+ground(x)+tap(x,204,'OUT')
  if(type==='bridge'){
   result+=part('R3',531,133)+part('R4',531,275)+part('R5',385,204,0)+path('M239 204H314 M456 204H531')+pin(531,204)+pin(x,62)
   result+=svgText(221,235,value,'sample','end')+svgText(546,210,print(trial.nodes.b)+'V','sample','start')
  }else if(type==='rc'){
   result+=path('M239 204H531')+part('C1',531,275)+svgText(433,183,'τ = '+value,'sample')
   
  }else{
   result+=path('M346 204 H566')+svgText(558,190,value,'sample','end')+pin(566,204)
   if(doc.formula===examples.divider.formula)result+=svgText(558,232,'公式 '+print(trial.prediction)+'V','live','end')
  }
 }
 $('sch').innerHTML=result
 $('number').value=print(v[sel],10);$('unit').textContent=units[sel[0]];$('sel').textContent=sel
 $('badge').textContent=Object.keys(deltas).filter(k=>Math.abs(deltas[k])>1e-9).map(k=>k+' '+(deltas[k]>0?'+':'')+Number(deltas[k].toFixed(3))+'%').join('　')||'原始电路'
 $('sweepLabel').textContent='只改变 '+sel
 const label=doc.mode==='voltage'?'节点电压':doc.mode==='tau'?'等效 RC 计算':'等效电阻'
 $('measure').textContent=label
 for(const [id,n] of [['actual',trial.answer],['prediction',trial.prediction]])$(id).querySelector('strong').innerHTML=print(n)+' <small>'+units[doc.mode]+'</small>'
 $('delta').textContent='绝对差值 '+print(trial.difference<1e-15?0:trial.difference)+units[doc.mode]+'　 ·　 容差 '+doc.tol+'%'
 $('verdict').classList.toggle('bad',trial.mismatch)
 $('verdict').firstElementChild.textContent=trial.mismatch?'两条计算路径不一致，找到反例':'这一点吻合，还不能证明公式成立'
 $('verdict').lastElementChild.textContent=cases[type][3]
 $('fix').hidden=!cases[type][2]
 $('fix').textContent=doc.formula===cases[type][2]?'恢复原公式':type==='parallel'?'试用串联公式':'代入正确公式'
 plot()
}
function plot(){
 const cv=$('plot'),w=cv.clientWidth,h=cv.clientHeight
 if(w<5)return
 cv.width=w*2;cv.height=h*2
 const g=cv.getContext('2d');g.scale(2,2)
 const points=Array.from({length:96},(_,i)=>{try{return bench.compare({...deltas,[sel]:i*2-90})}catch{return null}})
 const values=points.filter(Boolean).flatMap(p=>[p.answer,p.prediction])
 const lo=Math.min(...values),hi=Math.max(...values),x=i=>14+(w-28)*i/95
 g.textAlign='center';g.font='12px Consolas';g.fillStyle='#4d5959'
 for(const [i,label] of [[3,'−90%'],[45,'0'],[91,'+100%']])g.fillText(label,x(i),h-4)
 g.strokeStyle='#a1aaa6';g.lineWidth=1;g.beginPath();g.moveTo(x(45),6);g.lineTo(x(45),h-24);g.stroke()
 for(const [key,color] of [['answer','#0859ae'],['prediction','#bb3e1d']]){
  g.strokeStyle=color;g.lineWidth=2;g.setLineDash(key==='prediction'?[5,3]:[]);g.beginPath()
  points.forEach((p,i)=>{if(!p)return;const y=8+(h-36)*(hi===lo?.5:(hi-p[key])/(hi-lo));g.lineTo(x(i),y)})
  g.stroke()
 }
 const here=((deltas[sel]||0)+90)/2
 if(here>=0&&here<=95){g.setLineDash([]);g.strokeStyle='#272c2f';g.beginPath();g.moveTo(x(here),2);g.lineTo(x(here),h-21);g.stroke()}
}


function syncDoc(clear=false){
 try{
  const d={...examples[type],min:Number($('min').value),tol:Number($('tol').value),formula:$('formula').value.trim()}
  if(!$('min').value||!$('tol').value)throw Error('请填写容差和最小扰动。')
  const b=Bench.prepare(d),r=b.compare(clear?{}:deltas)
  bench=b;doc=d;base=b.baseline.values;trial=r;deltas=r.deltas
  $('error').textContent='';searchReport=null
  $('message').textContent='搜索从原始电路出发，每次只改一项，在指定下限至 100% 之间逐档比较。'
  draw();return true
 }catch(e){$('error').textContent=e.message+' 已保留上次有效电路。';return false}
}
function change(ds){
 try{
  const r=bench.compare(ds)
  deltas=ds;trial=r;searchReport=null;$('message').textContent='扫线固定其余元件，横轴为相对原值的变化。搜索会从原始电路重新开始。'
  $('error').textContent='';draw()
 }catch(e){$('error').textContent=e.message}
}
function init(key){
 type=key;sel='R2'
 $('case').textContent=cases[type][0];$('title').textContent=cases[type][1]
 $('formula').value=examples[type].formula;$('min').value=1;$('tol').value=.1
 for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.dataset.type===type)
 syncDoc(true)
}
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>init(b.dataset.type)
$('reset').onclick=()=>init(type)
$('nominal').onclick=()=>change({})
$('calc').onclick=()=>syncDoc()
for(const k of ['formula','tol','min']){
 $(k).onchange=()=>syncDoc()
 $(k).onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
}
$('fix').onclick=()=>{$('formula').value=doc.formula===cases[type][2]?examples[type].formula:cases[type][2];syncDoc()}
const alter=amount=>change({...deltas,[sel]:(amount/base[sel]-1)*100})
$('half').onclick=()=>alter(trial.values[sel]/2)
$('twice').onclick=()=>alter(trial.values[sel]*2)
$('group').onclick=()=>change({...deltas,...Object.fromEntries(Object.keys(base).filter(k=>k[0]==='R').map(k=>[k,100*(2*trial.values[k]/base[k]-1)]))})
$('number').onchange=e=>{
 const v=e.target.value.trim()
 try{
  const net=doc.netlist.split('\n').map(r=>r.startsWith(sel+' ')?r.replace(/\S+$/,v):r).join('\n')
  if(!/^[0-9eE.+\-fpnuµμmkKMG]+$/.test(v))throw Error('请输入如 2k 或 220n 的数值。')
  const item=Bench.parse(net,doc.port,doc.mode).parts.find(p=>p.id===sel)
  alter(item.amount)
 }catch(err){$('error').textContent=err.message}
}
$('number').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
$('sch').onpointerdown=e=>{
 const g=e.target.closest('[data-id]');if(!g)return
 sel=g.dataset.id;drag=[e.clientX,trial.values[sel]];$('sch').setPointerCapture(e.pointerId)
 draw()
}
$('sch').onpointermove=e=>{if(drag)alter(drag[1]*Math.pow(2,(e.clientX-drag[0])/110))}
$('sch').onlostpointercapture=()=>drag=null
$('sch').onkeydown=e=>{
 const g=e.target.closest('[data-id]');if(!g)return
 if(['ArrowLeft','ArrowRight','Enter',' '].includes(e.key)){
  e.preventDefault();sel=g.dataset.id
  if(e.key.startsWith('Arrow'))alter(trial.values[sel]*(e.key==='ArrowLeft'?.95:1.05))
  else draw()
  $('sch').querySelector('[data-id='+sel+']').focus()
 }
}
function graphInput(e){
 const r=$('plot').getBoundingClientRect()
 const u=Math.min(1,Math.max(0,(e.clientX-r.left-14)/(r.width-28)))
 change({...deltas,[sel]:Math.round(-90+u*190)})
}
$('plot').onpointerdown=e=>{$('plot').setPointerCapture(e.pointerId);graphInput(e)}
$('plot').onpointermove=e=>{if($('plot').hasPointerCapture(e.pointerId))graphInput(e)}
$('search').onclick=()=>{
 if(!syncDoc(true))return
 const r=Bench.search(doc,bench,sel)
 if(r.witness){
  const id=Object.keys(r.witness.deltas)[0]
  if(id)sel=id
  change(r.witness.deltas)
  $('message').textContent=id?`试算 ${r.attempts} 次。在搜索档位中，${id} 改变 ${r.witness.deltas[id]}% 已超出容差。`:'原始电路已不吻合，无需改变元件。'
 }else $('message').textContent=`检查了 ${r.attempts} 组，跳过 ${r.skipped} 组。所选档位内未发现单项反例。`
 searchReport=r
}
$('report').onclick=()=>{
 const a=document.createElement('a')
 a.download='电路反例-'+type+'.json'
 a.href=URL.createObjectURL(new Blob([JSON.stringify({input:doc,selected:sel,deltas,trial,search:searchReport},null,2)],{type:'application/json'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
window.addEventListener('resize',plot)
init(type)

