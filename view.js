'use strict';
// Horizontal wires denote named nodes. Branches cross other rows without
// connecting unless there is a filled terminal dot.
function topology(net,values,focus){
  const order=[net.source?.a,...net.nodes.filter(n=>n!=='0'&&n!==net.source?.a),'0'].filter(Boolean);
  const gap=136,w=Math.max(480,net.parts.length*gap+114),h=order.length*96+4;
  const Y=n=>48+order.indexOf(n)*96;
  let svg='<svg xmlns="http://www.w3.org/2000/svg" font-family="Consolas,monospace" viewBox="0 0 '+w+' '+h+'" style="min-width:'+w+'px"><rect fill="#142d36" width="'+w+'" height="'+h+'"/>';
  for(const n of order){
    const y=Y(n),color=n===net.port?'#93ebe0':'#91afbc';
    svg+='<text x="17" y="'+(y-9)+'" font-size="16" fill="'+color+'">'+esc(n)+'</text><path d="M17 '+y+'H'+(w-20)+'" stroke="'+color+'" stroke-width="2"/>';
    if(n===net.port)svg+='<circle cx="'+(w-20)+'" cy="'+y+'" r="6" fill="#ffb97c"/><text x="'+(w-18)+'" y="'+(y-11)+'" text-anchor="end" fill="#ffb97c" font-size="14">PORT</text>';
  }
  for(const [i,p] of net.parts.entries()){
    const a=Y(p.a),b=Y(p.b),top=Math.min(a,b),bottom=Math.max(a,b),x=78+i*gap;
    const c=p.id===focus?'#ffd178':'#c7f4e9';
    const formatted=fmt(values[p.id]);
    const label=(formatted.length>8?values[p.id].toExponential(2):formatted)+(p.kind==='R'?' Ω':p.kind==='C'?' F':' V');
    svg+='<g pointer-events="bounding-box" data-hit="'+p.id+'" transform="translate('+x+' '+(top+48)+')"><title>'+p.id+' · '+label+'</title>';
    svg+='<rect x="-22" y="-38" width="135" height="76" rx="9" fill="'+(p.id===focus?'#274551':'#142d36')+'"/>';
    svg+='<path d="M0 -48V-20M0 20V'+(bottom-top-48)+'" stroke="'+c+'" stroke-width="2"/>';
    for(const y of [-48,bottom-top-48])svg+='<circle cy="'+y+'" r="4" fill="'+c+'"/>';
    if(p.kind==='R')svg+='<rect x="-8" y="-20" width="16" height="40" rx="2" stroke-width="2" stroke="'+c+'" fill="none"/>';
    if(p.kind==='C')svg+='<path d="M0 -20V-5M-15 -5H15M-15 5H15M0 5V20" stroke="'+c+'" fill="none" stroke-width="3"/>';
    if(p.kind==='V')svg+='<circle r="20" stroke="'+c+'" fill="none" stroke-width="2"/><path d="M-6 -8H6M0 -14V-2M-6 8H6" stroke="'+c+'" stroke-width="2"/>';
    svg+='<text x="26" y="-5" fill="'+c+'" font-size="15">'+p.id+'</text><text x="26" y="16" fill="white" font-size="13">'+label+'</text></g>';
  }
  return svg+'</svg>';
}
function responsePlot(bench,part,delta){
  const samples=[];
  for(let x=-90;x<=100;x+=2){
    try{
      const r=bench.compare({[part]:x});
      samples.push({x,ref:r.answer,calc:r.prediction});
    }catch{samples.push(null)}
  }
  const ys=samples.flatMap(p=>p?[p.ref,p.calc]:[]);
  let lo=Math.min(...ys),hi=Math.max(...ys);
  if(hi-lo<=1e-12*Math.max(Math.abs(hi),Math.abs(lo))){
    const offset=Math.abs(hi)*.1||1;hi+=offset;lo-=offset;
  }
  if(!Number.isFinite(hi-lo)||hi===lo)return '<p>当前表达式超出绘图范围。</p>';
  const X=x=>91+(x+90)*2.9,Y=y=>155-130*((y-lo)/(hi-lo));
  let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 675 187" font-size="13" font-family="Consolas,monospace">';
  for(let i=0;i<=2;i++){
    const n=lo+(hi-lo)*i/2;
    svg+='<path d="M89 '+Y(n)+'H648" stroke="#ccd6d4"/><text x="79" y="'+(Y(n)+4)+'" text-anchor="end" fill="#435c60">'+Number(n.toPrecision(4))+'</text>';
  }
  for(const v of [-90,-50,0,50,100])svg+='<text x="'+X(v)+'" y="178" text-anchor="middle" fill="#435c60">'+v+'%</text>';
  for(const key of ['ref','calc']){
    let path='',move=true;
    for(const q of samples){
      if(q===null){move=true;continue}
      path+=(move?'M':'L')+X(q.x)+' '+Y(q[key]);move=false;
    }
    svg+='<path d="'+path+'" stroke-width="3" fill="none" '+(key==='ref'?'stroke="#106d62"':'stroke="#b74928" stroke-dasharray="7 6"')+'/>';
  }
  if(delta!==null&&delta>=-90&&delta<=100)svg+='<path d="M'+X(delta)+' 20V155" stroke="#243738" stroke-width="1.6"/>';
  return svg+'</svg>';
}
