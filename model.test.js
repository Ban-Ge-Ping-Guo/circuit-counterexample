'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('./model');
const divider=require('./example.json');
const bridge=require('./bridge.json');
const rc=require('./rc.json');
const parallel=require('./parallel.json');
const near=(a,b)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*1e-10+1e-16,a+' vs '+b);
test('swapped arms agree at baseline and separate on changing one resistor',()=>{
  const b=M.prepare(divider);
  near(b.baseline.answer,1.5);near(b.baseline.prediction,1.5);
  const sample=b.compare({R2:100});
  near(sample.answer,2);near(sample.prediction,1);
  near(b.compare({R1:100,R2:100}).answer,1.5);
  const s=M.search(divider,b,'R2');
  assert.deepEqual(s.witness.deltas,{R2:1});
});
test('correct dividers and symmetric parallel expressions survive a full scan',()=>{
  assert.equal(M.search({...divider,formula:'R2 * Vin / (R2+R1)'}).witness,null);
  near(M.prepare(parallel).baseline.answer,2000/3);
  assert.equal(M.search(parallel).witness,null);
});
test('time constant is C times driving point resistance, with source suppressed',()=>{
  const b=M.prepare(rc);
  near(b.baseline.answer,50e-6);
  near(b.compare({R2:100}).answer,100e-9*2000/3);
  assert.equal(M.search({...rc,formula:'R1 * R2 * C1 / (R1 + R2)'}).witness,null);
});
test('modified bridge agrees with two simultaneous KCL equations',()=>{
  const b=M.prepare(bridge);near(b.baseline.answer,3);
  const r=b.compare({R3:50}),a=r.nodes.out,c=r.nodes.b;
  near((6-a)/1000,a/1000+(a-c)/470);
  near((6-c)/1500,c/1000+(c-a)/470);
  assert.ok(r.mismatch);
});
test('SI parsing, operator precedence and division domain',()=>{
  const calc=text=>M.compile(text,[] )({});
  near(calc('2^3^2'),512);near(calc('-2^2'),-4);near(calc('2^-2'),.25);
  near(calc('1M * 1u + 1m + 2e-3'),1.003);
  for(const bad of ['1/0','constructor','(1+2','2(3)','1;2','Math.PI','2**2','1e999'])
    assert.throws(()=>calc(bad));
});
test('baseline unit error is already a counterexample',()=>{
  const s=M.search({...rc,formula:'R1 * C1 * 1000 / 2'});
  assert.equal(s.attempts,0);assert.ok(s.witness.mismatch);
});
test('skipped points remain visible, nominal values unmodified',()=>{
  const doc={...parallel,min:100,max:100};
  const s=M.search(doc);
  assert.equal(s.attempts,2);assert.equal(s.skipped,2);assert.equal(s.witness,null);
  near(M.prepare(doc).baseline.values.R1,1000);
});
test('singular nets and unsupported configurations fail closed',()=>{
  for(const netlist of [
    'Vin in 0 3\nR1 out x 1k',
    'Vin in 0 3\nR1 out in 0',
    'Vin in 0 3\nR1 out in 1k\nR1 out 0 1k',
    'Vin in 0 3\nR1 out 0 1k\nC1 out 0 1n',
    'Vin in 0 3\nR1 out 0 1k\nD1 out 0 1'
  ])assert.throws(()=>M.prepare({...divider,netlist,formula:'1'}));
  assert.throws(()=>M.prepare({...divider,min:2,max:1}));
  assert.throws(()=>M.prepare({...divider,port:'0'}));
});
test('independent formula can miss a two-component interaction',()=>{
  const doc={...divider,formula:'Vin*R2/(R1+R2) + (R1/1k - 1)*(R2/1k - 1)'};
  const b=M.prepare(doc);
  assert.equal(M.search(doc,b).witness,null);
  assert.ok(b.compare({R1:100,R2:100}).mismatch);
});

test('a low series resistance beside a very weak shunt does not produce a false witness',()=>{
  for(const netlist of [
    'R1 out n 1m\nR2 n 0 500M',
    'R2 n 0 500M\nR1 out n 1m',
    'R1 n out 1m\nR2 0 n 500M',
    'R1 out n 1m\nR2 n 0 1G'
  ]){
    const doc={...parallel,netlist,formula:'R1 + R2',tol:.001};
    const b=M.prepare(doc);
    near(b.baseline.answer,b.baseline.prediction);
    assert.equal(M.search(doc,b).witness,null);
    // An actual formula error must still be detected.
    assert.ok(M.prepare({...doc,formula:'R1 + .99 * R2'}).baseline.mismatch);
  }
});
test('weak drive through a large series resistor retains the correct tiny transfer',()=>{
  const doc={...divider,netlist:'Vin in 0 1\nR1 in a 1G\nR2 a out 1m\nR3 out 0 1m',
    formula:'Vin*R3/(R1+R2+R3)',tol:0};
  const baseline=M.prepare(doc).baseline;
  near(baseline.answer,.001/(1e9+.002));
  assert.equal(baseline.mismatch,false);
});
test('a floating passive island is rejected even when another component is grounded',()=>{
  const doc={...parallel,netlist:'R1 out 0 10\nR2 a b 1m\nR3 b c 500M',formula:'R1'};
  assert.throws(()=>M.prepare(doc),/悬浮/);
});
