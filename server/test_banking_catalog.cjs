/* No network/browser needed: exercise actual banking.js with a minimal DOM. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../assets/banking.js'), 'utf8');
const expected = {
  all: '93071b80-335d-4a1b-9179-44a03b2a7172',
  debit: 'ab340438-47a2-4579-8085-60405ba42f86',
  credit: '7f9b3bc4-096d-46e3-9144-e3976271256e',
  deposits: '76c05e43-1d71-4447-90d1-dac0d9e2ce15',
  loans: 'f0f797de-4ec3-4639-9b88-906cd44a15d4'
};
function run(search, hostname = '127.0.0.1') {
  const frames = [], scripts = [], status = {}, heading = {}, lead = {}, riskNotice = {hidden:false};
  const frame = {style:{removeProperty(){}},removeAttribute(){}};
  const links = Object.keys(expected).map(category => ({
    category, current: false,
    getAttribute(){return category;},
    setAttribute(){this.current=true;},
    removeAttribute(){this.current=false;}
  }));
  const elements = {
    '[data-bank-widget-template]':{content:{querySelector(){return {cloneNode(){return frame;}}}}},
    '[data-bank-widget-mount]':{appendChild(node){frames.push(node);}},
    '[data-bank-widget-status]': status,
    '[data-credit-risk-notice]': riskNotice,
    '.pagehero h1':heading, '.pagehero .lead':lead
  };
  const document = {
    querySelector(sel){return elements[sel];},
    querySelectorAll(){return links;},
    createElement(){return {addEventListener(){}};},
    body:{appendChild(node){scripts.push(node);}}
  };
  vm.runInNewContext(source,{document,window:{location:{hostname,search}},URLSearchParams});
  return {frames,scripts,links,status,riskNotice};
}
for (const [category,id] of Object.entries(expected)) {
  const out=run(category==='all'?'':'?category='+category);
  assert.equal(out.riskNotice.hidden, !['all','credit','loans'].includes(category));
  assert.equal(out.frames.length,1);
  assert.equal(out.frames[0].src,'https://ppdu.ru/'+id);
  assert.equal(out.scripts.length,1);
  assert.equal(out.scripts[0].src,'https://ppdu.ru/ppdw.js');
  assert.deepEqual(out.links.filter(x=>x.current).map(x=>x.category),[category]);
}
assert.equal(run('?category=unknown').frames[0].src,'https://ppdu.ru/'+expected.all);
assert.equal(run('?category=unknown').riskNotice.hidden,false);
const blocked=run('?category=debit','xn--k1acfcl1f.xn--p1ai');
assert.equal(blocked.riskNotice.hidden,true);
assert.equal(run('?category=credit','xn--k1acfcl1f.xn--p1ai').riskNotice.hidden,false);
assert.equal(blocked.frames.length,0);
assert.equal(blocked.scripts.length,0);
console.log('Catalog and risk notice checks passed: five categories, unknown category, production guard');
