'use strict';
const examples={
  divider:{
  "mode": "voltage",
  "netlist": "Vin in 0 3\nR1 in out 1k\nR2 out 0 1k",
  "port": "out",
  "formula": "Vin * R1 / (R1 + R2)",
  "tol": 0.1,
  "min": 1,
  "max": 100
},
  parallel:{
  "mode": "resistance",
  "netlist": "R1 out 0 1k\nR2 out 0 2k",
  "port": "out",
  "formula": "1 / (1 / R2 + 1 / R1)",
  "min": 1,
  "max": 100,
  "tol": 0.1
},
  bridge:{
  "mode": "voltage",
  "netlist": "Vin in 0 6\nR1 in out 1k\nR2 out 0 1k\nR3 in b 1k\nR4 b 0 1k\nR5 out b 470",
  "port": "out",
  "formula": "Vin * R2 / (R1 + R2)",
  "min": 1,
  "max": 100,
  "tol": 0.1
},
  rc:{
  "mode": "tau",
  "netlist": "Vin in 0 3\nR1 in out 1k\nR2 out 0 1k\nC1 out 0 100n",
  "port": "out",
  "formula": "R1 * C1 / 2",
  "min": 1,
  "max": 100,
  "tol": 0.1
}
};
const units={voltage:'V',resistance:'Ω',tau:'s'};
const keys=['mode','netlist','port','formula','min','max','tol'];
let doc,bench,focus,current,scan,pending,dirty=false;
const unit=()=>units[doc.mode];
function signed(n){return (n>0?'+':'')+fmt(n)+'%'}
function describe(changes){
  return Object.entries(changes).map(([id,d])=>id+' '+signed(d)).join(' · ')||'标称值';
}
function stale(value){
  dirty=value;
  by('dirty').textContent=value?'输入已修改，下方仍为上一次验算。请重算。':'';
  for(const id of ['part','slider','restore','one','twice','double','save','snapshot','search'])by(id).disabled=value;
  if(value)by('quiz').hidden=true;
}
function readForm(){
  return Object.fromEntries(keys.map(k=>[k,by(k).type==='number'?num(k):by(k).value.trim()]));
}
function open(data,restore=false){
  const next=Bench.prepare(data);
  const chosen=next.net.parts.find(p=>p.id===data.focus)?.id||next.net.parts.find(p=>p.id==='R2')?.id||next.net.parts[0].id;
  const point=restore&&data.trial?next.compare(data.trial):next.baseline;
  doc=Object.fromEntries(keys.map(k=>[k,data[k]]));
  for(const key of keys)by(key).value=doc[key];
  bench=next;focus=chosen;scan=null;
  by('part').innerHTML=options(bench.net.parts.map(p=>[p.id,p.id]),focus);
  stale(false);present(point);
}
function present(point,message=''){
  pending=null;by('quiz').hidden=true;
  current=point;
  const net=bench.net;
  const other=Object.keys(current.deltas).some(id=>id!==focus);
  const value=other?null:(current.deltas[focus]||0);
  by('delta').textContent=describe(current.deltas);
  by('slider').value=value??0;
  by('caption').textContent=doc.port+' 对 0 · '+describe(current.deltas);
  by('view').innerHTML=topology(net,current.values,focus);
  for(const key of ['prediction','answer','difference'])by(key).textContent=fmt(current[key])+' '+unit();
  const result=current.mismatch?'两条计算路径已分开。':'当前数值吻合，尚不能推出公式恒等。';
  by('result').className='notice'+(current.mismatch?'':' ok');
  by('result').textContent=(message?message+'　':'')+result;
  by('explain').textContent=({
    voltage:'固定电源电位，对其余节点列电流守恒方程。',
    resistance:'向测量端注入 1 A 测试电流。节点电压除以 1 A 得到等效电阻。',
    tau:'移除电容，将独立电压源置零，向端口注入 1 A。测得等效电阻后乘以电容。'
  })[doc.mode]+' 最大节点电流残差 '+fmt(point.residual)+' A。'+
    (point.currentPrecisionLimited?'相邻电压相减存在舍入损失，请勿将支路电流当作高精度测量。':'');
  by('nodes').innerHTML='<table><thead><tr><th>节点</th><th>标称解 · V</th><th>当前解 · V</th></tr></thead><tbody>'+
    net.nodes.map(n=>'<tr><td>'+esc(n)+'</td><td>'+fmt(bench.baseline.nodes[n])+'</td><td>'+fmt(point.nodes[n])+'</td></tr>').join('')+'</tbody></table>';
  by('scan').textContent=scan?'本次搜索 · '+scan.attempts+' 次合法试算，跳过 '+scan.skipped+' 次。'+
    (scan.witness?'候选为 '+describe(scan.witness.deltas)+'。':'没有找到反例。')+
    (scan.failures?.[0]?'首个跳过原因 · '+scan.failures[0].message:''):'尚未搜索。';
  by('plot').innerHTML=responsePlot(bench,focus,value);
}
function choose(id){
  if(dirty)throw Error('请先重算新输入。');
  focus=by('part').value=id;present(bench.baseline);
}
function change(delta){
  if(dirty)throw Error('请先重算新输入。');
  present(bench.compare(delta));
}
by('examples').onclick=guard(e=>{
  const which=e.target.dataset.demo;
  if(which)open(examples[which])
});
for(const key of keys)by(key).oninput=()=>stale(true);
by('run').onclick=guard(()=>open(readForm()));
by('view').onclick=guard(e=>{const hit=e.target.closest('[data-hit]');if(hit)choose(hit.dataset.hit)});
by('part').onchange=guard(e=>choose(e.target.value));
by('slider').oninput=guard(e=>{
  try{change({[focus]:+e.target.value})}catch(err){e.target.value=current.deltas[focus]||0;throw err}
});
by('one').onclick=guard(()=>change({[focus]:1}));
by('twice').onclick=guard(()=>change({[focus]:100}));
by('double').onclick=guard(()=>change(Object.fromEntries(bench.net.parts.filter(p=>p.kind==='R').map(p=>[p.id,100]))));
by('restore').onclick=guard(()=>{if(dirty)throw Error('请先重算新输入。');present(bench.baseline)});
by('search').onclick=guard(()=>{
  scan=Bench.search(doc,bench,focus);
  if(!scan.witness)return present(bench.baseline,'搜索范围内未找到单项反例。');
  if(!scan.attempts)return present(bench.baseline,'标称值已经不符，无需继续扰动。');
  const id=Object.keys(scan.witness.deltas)[0];
  focus=by('part').value=id;
  present(bench.baseline);
  pending=scan.witness;
  by('prompt').textContent='最小入选扰动为 '+describe(pending.deltas)+'。你预计节点解相对标称解如何变化？';
  by('quiz').hidden=false;
  by('nodes').textContent='揭晓后展示节点电压。';
  by('plot').textContent='揭晓后展示两条曲线。';
  by('result').textContent='先预测方向，再检查两条计算路径。';
});
by('quiz').onclick=guard(e=>{
  const guess=e.target.dataset.guess;
  if(!pending||!guess)return;
  if(dirty)throw Error('请先重算新输入。');
  const diff=pending.answer-bench.baseline.answer;
  const actual=Math.abs(diff)<=Math.abs(bench.baseline.answer)*1e-10+1e-18?0:Math.sign(diff);
  const motion=actual===1?'上升':actual===-1?'下降':'不变';
  const note=guess==='show'?'':+guess===actual?'猜对了。':'方向与预测不同。';
  present(pending,note+'节点解'+motion+'，原值 '+fmt(bench.baseline.answer)+' '+unit()+'。');
});
by('save').onclick=()=>jsonFile('counterexample',{...doc,focus,trial:current.deltas,
  report:{baseline:bench.baseline,current,search:scan,unit:unit(),scope:'Discrete one-at-a-time scan, no proof of identity'}});
by('snapshot').onclick=()=>save('topology.svg',by('view').firstElementChild.outerHTML);
loadFile(text=>open(JSON.parse(text),true));
open(examples.divider);
