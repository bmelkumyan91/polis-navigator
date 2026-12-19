const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const code = fs.readFileSync(path.join(__dirname, '../assets/insurance-direct-test.js'), 'utf8');
for (const kind of ['osago','ipoteka','property','travel']) {
  for (const hostname of ['127.0.0.1','example.org']) {
    const html = fs.readFileSync(path.join(__dirname, '../'+kind+'/index.html'), 'utf8');
    const url = html.match(/data-src="([^"]+)"/)[1];
    const expected = {property:'https://ppdu.ru/74b13010-0b6e-40e0-8ea1-47756dae2dee',travel:'https://ppdu.ru/ad3ee441-272d-4b23-b63d-afa88b5ebf42'};
    if (expected[kind]) assert.equal(url,expected[kind]);
    const frame = {dataset:{src:url},removeAttribute(){delete this.dataset.src}};
    const status = {textContent:''}, mounted=[], scripts=[];
    const template = {content:{querySelector:()=>({cloneNode:()=>frame})}};
    const box = {dataset:{insuranceWidget:kind},querySelector(s){return {'[data-insurance-status]':status,'[data-insurance-mount]':{appendChild:x=>mounted.push(x)},'[data-insurance-template]':template}[s]}};
    vm.runInNewContext(code,{window:{location:{hostname}}, document:{querySelector:()=>box,createElement:()=>({addEventListener(){}}),body:{appendChild:x=>scripts.push(x)}},fetch(){throw Error('No consent request expected')}});
    if (hostname === '127.0.0.1') {
      assert.equal(mounted.length,1); assert.equal(mounted[0].src,url);
      assert.equal(scripts.length,1); assert.equal(scripts[0].src,kind==='osago'?'https://b2c.pampadu.ru/ppdw.js':kind==='ipoteka'?'https://ipoteka.pampadu.ru/app/ppdw.js':'https://ppdu.ru/ppdw.js');
    } else {assert.equal(mounted.length,0);assert.equal(scripts.length,0)}
  }
}
console.log('8 insurance auto-loading and host-guard checks passed');
