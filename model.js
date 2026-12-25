'use strict';
const Bench=(()=>{
  const scale={f:1e-15,p:1e-12,n:1e-9,u:1e-6,'µ':1e-6,'μ':1e-6,m:1e-3,k:1e3,K:1e3,M:1e6,G:1e9};
  const literal=/^((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([fpnuµμmkKMG]?)/;
  function value(token){
    const hit=token.match(literal);
    if(!hit||hit[0]!==token)throw Error('无法识别的数值 '+token);
    return Number(hit[1])*(scale[hit[2]]||1);
  }
  function parse(netlist,port,mode){
    if(typeof netlist!=='string'||netlist.length>8000||typeof port!=='string'||port==='0'||!['voltage','resistance','tau'].includes(mode))throw Error('检查目标节点、模式与网表长度。');
    const parts=[],nodes=new Set(['0']),names=new Set();
    for(const [idx,raw] of netlist.split(/\r?\n/).entries()){
      const row=raw.split('#')[0].trim();
      if(!row)continue;
      const [id,a,b,v,...rest]=row.split(/\s+/);
      if(!/^[RVC][A-Za-z0-9_]{0,10}$/.test(id)||!a||!b||!v||rest.length||a===b||
        ![a,b].every(n=>/^[A-Za-z0-9_]{1,10}$/.test(n))||names.has(id))throw Error('网表第 '+(idx+1)+' 行格式、端点或编号有误。');
      const kind=id[0],amount=value(v);
      const [low,high]=kind==='R'?[1e-3,1e9]:kind==='C'?[1e-15,10]:[1e-6,1e3];
      if(amount<low||amount>high)throw Error(id+' 范围 '+low+' 到 '+high+'（SI）。');
      if(kind==='V'&&b!=='0')throw Error('电压源负端应接节点 0。');
      if(kind==='C'&&!(a===port&&b==='0'||b===port&&a==='0'))throw Error('电容应连接测量端与 0。');
      names.add(id);nodes.add(a);nodes.add(b);
      parts.push({kind,id,a,b,amount,low,high});
    }
    const sources=parts.filter(p=>p.kind==='V'),caps=parts.filter(p=>p.kind==='C');
    if(!nodes.has(port)||nodes.size>18||parts.length>22||!parts.some(p=>p.kind==='R'))throw Error('需要有效端口和电阻，最多 18 个节点、22 个元件。');
    if(mode==='voltage'&&sources.length!==1||mode==='resistance'&&sources.length||sources.length>1)
      throw Error('电压模式需要一个独立电压源，等效电阻模式请移除电源，时间常数模式至多一个。');
    if(mode==='tau'?caps.length!==1:caps.length)throw Error('仅时间常数模式支持一颗对地电容。');
    if(sources[0]?.a===port)throw Error('测量节点请与电压源正端分开。');
    return {parts,nodes:[...nodes],source:sources[0],cap:caps[0],port,mode};
  }

  // Recursive descent over an arithmetic grammar. No JS evaluation or property access.
  function compile(text,ids){
    if(typeof text!=='string'||text.length>400||!text.trim())throw Error('请填写 1–400 字符的公式。');
    let pos=0;
    function skip(){while(/\s/.test(text[pos]||''))pos++}
    function eat(op){
      skip();
      if(text[pos]!==op)return false;
      pos++;return true;
    }
    function atom(){
      skip();
      if(eat('(')){
        const x=sum();if(!eat(')'))throw Error('公式缺少右括号。');
        return x;
      }
      const rest=text.slice(pos),numeric=rest.match(literal);
      if(numeric){
        const n=value(numeric[0]);pos+=numeric[0].length;
        if(!Number.isFinite(n))throw Error('常数过大。');
        return ()=>n;
      }
      const id=rest.match(/^[A-Za-z_][A-Za-z_0-9]*/)?.[0];
      if(!id||!ids.includes(id))throw Error('公式第 '+(pos+1)+' 个字符附近有未知量或多余运算符。');
      pos+=id.length;
      return values=>values[id];
    }
    function binary(a,b,op){
      return values=>{
        const x=a(values),y=b(values);
        if(op==='/'&&y===0)throw Error('公式除以零。');
        const z=op==='+'?x+y:op==='-'?x-y:op==='*'?x*y:op==='/'?x/y:x**y;
        if(!Number.isFinite(z))throw Error('公式产生非有限值。');
        return z;
      };
    }
    function unary(){
      if(eat('+'))return unary();
      if(eat('-')){const fn=unary();return v=>-fn(v)}
      const a=atom();
      return eat('^')?binary(a,unary(),'^'):a;
    }
    function product(){
      let fn=unary();
      while(true){
        if(eat('*'))fn=binary(fn,unary(),'*');
        else if(eat('/'))fn=binary(fn,unary(),'/');
        else return fn;
      }
    }
    function sum(){
      let fn=product();
      while(true){
        if(eat('+'))fn=binary(fn,product(),'+');
        else if(eat('-'))fn=binary(fn,product(),'-');
        else return fn;
      }
    }
    const formula=sum();skip();
    if(pos!==text.length)throw Error('公式第 '+(pos+1)+' 个字符后无法解析，请显式写乘号。');
    return formula;
  }

  // Passive networks admit a cancellation-free form of Gaussian elimination.
  // Keep conductances to fixed nodes separate from inter-node conductances.
  // For a star at k with total d, eliminating k adds g_ik * g_kj / d to
  // each remaining link and transfers the same fraction of its shunt and RHS.
  // No diagonal is formed by subtracting two nearly equal large coefficients.
  function solve(links,shunt,rhs){
    const n=rhs.length,pivots=[];
    for(let k=0;k<n;k++){
      let total=shunt[k];
      for(let j=k+1;j<n;j++)total+=links[k][j];
      if(!(total>0&&Number.isFinite(total)))throw Error('存在悬浮节点或无效电导，请检查接地和连接。');
      pivots.push(total);
      for(let i=k+1;i<n;i++){
        const fraction=links[k][i]/total;
        if(!fraction)continue;
        shunt[i]+=fraction*shunt[k];
        rhs[i]+=fraction*rhs[k];
        for(let j=i+1;j<n;j++)links[i][j]+=fraction*links[k][j];
      }
    }
    const x=Array(n);
    for(let i=n-1;i>=0;i--){
      let sum=rhs[i];
      for(let j=i+1;j<n;j++)sum+=links[i][j]*x[j];
      x[i]=sum/pivots[i];
      if(!Number.isFinite(x[i]))throw Error('节点解超出数值范围。');
    }
    return x;
  }

  // Reconstruct currents from the original branches. At a very large common
  // voltage, subtracting close node values can itself lose precision.
  function verifyKCL(net,values,free,volts){
    let residual=0,currentPrecisionLimited=false;
    for(const node of free){
      let balance=net.mode!=='voltage'&&node===net.port?-1:0;
      let magnitude=Math.abs(balance),voltageScale=0;
      for(const p of net.parts){
        if(p.kind!=='R'||(p.a!==node&&p.b!==node))continue;
        const a=volts.get(node),b=volts.get(p.a===node?p.b:p.a);
        const current=(a-b)/values[p.id];
        balance+=current;
        magnitude+=Math.abs(current);
        voltageScale+=(Math.abs(a)+Math.abs(b))/values[p.id];
      }
      const err=Math.abs(balance);
      const base=1e-8*(magnitude+1e-12);
      if(!Number.isFinite(err)||err>base+16*Number.EPSILON*voltageScale)throw Error('节点电流残差过大，未作公式判断。');
      if(err>base)currentPrecisionLimited=true;
      residual=Math.max(residual,err);
    }
    return {residual,currentPrecisionLimited};
  }

  function reference(net,values){
    const fixed=new Map([['0',0]]);
    if(net.source)fixed.set(net.source.a,net.mode==='tau'?0:values[net.source.id]);
    const free=net.nodes.filter(n=>!fixed.has(n));
    const links=free.map(()=>free.map(()=>0)),shunt=free.map(()=>0),rhs=free.map(()=>0);
    if(net.mode!=='voltage')rhs[free.indexOf(net.port)]=1;
    for(const p of net.parts){
      if(p.kind!=='R')continue;
      const g=1/values[p.id];
      const i=free.indexOf(p.a),j=free.indexOf(p.b);
      if(i>=0&&j>=0)links[Math.min(i,j)][Math.max(i,j)]+=g;
      else if(i>=0||j>=0){
        const k=Math.max(i,j);
        shunt[k]+=g;
        rhs[k]+=fixed.get(i<0?p.a:p.b)*g;
      }
    }
    const x=solve(links,shunt,rhs);
    free.forEach((n,i)=>fixed.set(n,x[i]));
    const port=fixed.get(net.port);
    return {answer:net.cap?port*values[net.cap.id]:port,nodes:Object.fromEntries(fixed),
      ...verifyKCL(net,values,free,fixed)};
  }
  function prepare(doc){
    if(!Number.isFinite(doc.tol)||doc.tol<0||doc.tol>50)throw Error('容差取 0–50%。');
    if(!Number.isFinite(doc.min)||!Number.isFinite(doc.max)||doc.min<.01||doc.max>100||doc.min>doc.max)
      throw Error('扰动范围应在 0.01% 到 100% 之间，起点不大于终点。');
    const net=parse(doc.netlist,doc.port,doc.mode);
    const formula=compile(doc.formula,net.parts.map(p=>p.id));
    const nominal=Object.fromEntries(net.parts.map(p=>[p.id,p.amount]));
    function compare(deltas={}){
      const v={...nominal};
      for(const [id,percent] of Object.entries(deltas)){
        const part=net.parts.find(p=>p.id===id);
        if(!part||!Number.isFinite(percent))throw Error('未知的扰动。');
        const trial=part.amount*(1+percent/100);
        if(trial<part.low||trial>part.high)throw Error(id+' 变化后超出合法取值范围。');
        v[id]=trial;
      }
      const r=reference(net,v);
      const prediction=formula(v),difference=Math.abs(prediction-r.answer);
      const tolerance=(doc.tol/100+1e-10)*Math.abs(r.answer)+1e-18;
      return {...r,prediction,difference,tolerance,mismatch:difference>tolerance,deltas,values:v};
    }
    const baseline=compare();
    return {net,compare,baseline};
  }
  function search(doc,bench=prepare(doc),preferred=''){
    const {net,compare,baseline}=bench;
    if(baseline.mismatch)return {witness:baseline,attempts:0,skipped:0,steps:[]};
    const steps=[...new Set([doc.min,.01,.02,.05,.1,.2,.5,1,2,5,10,20,50,100,doc.max])].filter(p=>p>=doc.min&&p<=doc.max).sort((a,b)=>a-b);
    const list=net.parts.slice().sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred));
    let attempts=0,skipped=0;
    const failures=[];
    for(const amount of steps)for(const p of list)for(const sign of [1,-1]){
      const deltas={[p.id]:sign*amount};
      try{
        const trial=compare(deltas);attempts++;
        if(trial.mismatch)return {witness:trial,attempts,skipped,steps,failures};
      }catch(e){
        skipped++;
        if(failures.length<10)failures.push({deltas,message:e.message});
      }
    }
    return {witness:null,attempts,skipped,steps,failures};
  }
  return {parse,compile,reference,prepare,search};
})();
if(typeof module!=='undefined')module.exports=Bench;
