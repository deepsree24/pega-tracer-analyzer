// Run with: node --test   (Node 20 or later, no packages to install)
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const C=new Function(html.match(/<script id="core">([\s\S]*?)<\/script>/)[1]+';return TracerCore')();

let seq=0;
const ev=(type,name,key,o={})=>`<TraceEvent sequence="${seq}" rsname="MyApp" rsvers="01-01-01" ${o.at||''}><Sequence>${seq++}</Sequence><DateTime>${o.time||'20260105T101510.000 GMT'}</DateTime><ThreadName>STANDARD</ThreadName><Interaction>1</Interaction><EventType>${type}</EventType><EventName>${name}</EventName><EventKey>${key}</EventKey><StepNumber>${o.step||''}</StepNumber><StepMethod>${o.method||''}</StepMethod><PrimaryPageName>${o.page||'pyWorkPage'}</PrimaryPageName>${o.status?`<mStepStatus>${o.status}</mStepStatus>`:''}${o.el!=null?`<Elapsed>${o.el}</Elapsed>`:''}<PrimaryPageContent>${o.content?`<pagedata>${o.content}</pagedata>`:''}</PrimaryPageContent></TraceEvent>`;
const load=async(...x)=>{const r=await C.read(new Blob(['<tracelog>',...x,'</tracelog>']));for(const e of r.events)e.raw=await r.store.get(e.i);return r};
const hist=async(r,q,byVal=false)=>{const out=[];await C.history(r.events,r.store,q,byVal,out);return out};

test('nested pages become flat paths',async()=>{
  const {events}=await load(ev('Activity','Activity Begin','A',{content:'<ID>D-1</ID><Txn REPEATINGTYPE="PageList"><rowdata REPEATINGINDEX="1"><Amount>5</Amount><Shop><Name>A &amp; B</Name></Shop></rowdata><rowdata REPEATINGINDEX="2"><Amount>6</Amount></rowdata></Txn><Grp REPEATINGTYPE="PageGroup"><rowdata REPEATINGINDEX="Home"><City/></rowdata></Grp><Empty REPEATINGTYPE="PageList"/>'}));
  assert.deepEqual([...C.pages(events[0].raw)],[['pyWorkPage.ID','D-1'],['pyWorkPage.Txn(1).Amount','5'],['pyWorkPage.Txn(1).Shop.Name','A & B'],['pyWorkPage.Txn(2).Amount','6'],['pyWorkPage.Grp(Home).City','']]);
});
test('begin and end events pair, with own time and innermost failure',async()=>{
  const {events}=await load(ev('Activity','Activity Begin','Outer'),ev('Activity','Step Begin','Outer',{step:'1'}),ev('Activity','Activity Begin','Inner'),ev('Activity','Activity End','Inner',{el:70,status:'Fail'}),ev('Activity','Step End','Outer',{step:'1',el:80,status:'Fail'}),ev('Activity','Activity End','Outer',{el:100,status:'Fail'}));
  const {nodes,roots}=C.pair(events);
  assert.equal(nodes.length,3);assert.equal(roots.length,1);assert.deepEqual(nodes.map(n=>n.own),[20,10,70]);
  assert.deepEqual(nodes.filter(n=>n.bad>=2&&!n.kidBad).map(n=>n.b.name),['Inner']);
});
test('data page loads pair by step method and take their time from timestamps',async()=>{
  const key='RULE-DECLARE-PAGES D_RATES #20260101T000000.000 GMT [Code:&quot;US&quot;,Alt:&quot;null&quot;]';
  const {events}=await load(ev('Data Pages','Data Pages',key,{method:'Data Page Load Begin'}),ev('Data Pages','Data Pages',key,{method:'Data Page Load End',time:'20260105T101511.250 GMT'}));
  const {nodes}=C.pair(events);
  assert.equal(nodes.length,1);assert.equal(nodes[0].dur,1250);assert.equal(nodes[0].b.name,'D_RATES');assert.equal(nodes[0].b.arg,'Code: US');
});
test('service errors on a page are found even when the status is GOOD, once each',async()=>{
  const c='<pyStatusValue>Fail: Unexpected HTTP 453</pyStatusValue><pyHTTPResponseCode>453</pyHTTPResponseCode><pyErrorMessage></pyErrorMessage>';
  const {events}=await load(ev('Activity','X','A',{content:'<pyHTTPResponseCode>200</pyHTTPResponseCode>',status:'GOOD'}),ev('Activity','X','B',{content:c,status:'GOOD'}),ev('Activity','X','C',{content:c,status:'GOOD'}));
  assert.deepEqual(C.pair(events).nodes.map(n=>n.errs),[undefined,['Fail: Unexpected HTTP 453','HTTP 453'],undefined]);
});
test('value history lists each change and a change back',async()=>{
  const c=v=>({content:`<T><Amount>${v}</Amount></T>`});
  const r=await load(ev('Activity','X','A',c(1)),ev('Activity','X','B',c(1)),ev('Activity','X','C',c(2)),ev('Activity','X','D',c(1)));
  assert.deepEqual((await hist(r,'T.Amount')).map(r=>[r.e.name,r.o,r.v]),[['A',undefined,'1'],['C','1','2'],['D','2','1']]);
  assert.equal((await hist(r,'2',true))[0].k,'pyWorkPage.T.Amount');
});
test('tags split across read chunks, ">" in attributes and nested TraceEvent tags',async()=>{
  const pad=n=>'<!--'+'x'.repeat(n)+'-->';
  for(const off of [0,3,9,40,200]){
    const {events,malformed}=await load(pad((4<<20)-60-off),ev('Activity','X','A',{at:'stepMethod="@a > 3"',content:'<TraceEvent>1</TraceEvent><V>é</V>'}),ev('Activity','X','B'));
    assert.deepEqual(events.map(e=>e.name),['A','B']);assert.equal(malformed,0);assert.equal(C.pages(events[0].raw).get('pyWorkPage.V'),'é');
  }
});
test('broken content does not stop the load, and other files are refused',async()=>{
  const {events,malformed}=await load(ev('Activity','X','A',{content:'<a><b>1</a>'}),'<TraceEvent><EventName>Odd</EventName><Open></TraceEvent>',ev('Activity','X','C'));
  assert.equal(events.length,3);assert.equal(malformed,1);C.pages(events[0].raw);
  await assert.rejects(C.read(new Blob(['hello'])),/look like a Pega trace/);
});
test('large traces are kept compressed and read back unchanged',async()=>{
  const xml=Array.from({length:3000},(_,i)=>ev('Activity','X','R'+i,{content:'<ID>'+i+'</ID><Note>é "x" &amp; '+'filler '.repeat(400)+'</Note>'}));
  const r=await C.read(new Blob(['<tracelog>',...xml,'</tracelog>']),undefined,0);
  assert.ok(r.store.blocks.length>1&&r.store.blocks.every(b=>b.txt===null));
  assert.ok(r.store.blocks.reduce((n,b)=>n+b.zip.length,0)<xml.join('').length/10);
  for(const i of [0,1499,2999,7])assert.equal(await r.store.get(i),xml[i]);
  assert.deepEqual([...await r.store.search(/<ID>2998</)],[2998]);
  assert.equal((await hist(r,'2997',true))[0].e.name,'R2997');
});
test('an event cut short does not swallow the ones after it',async()=>{
  const {events}=await load('<TraceEvent sequence="9"><EventName>Cut</EventName>',ev('Activity','X','B'),ev('Activity','X','C'));
  assert.deepEqual(events.map(e=>e.name),['Cut','B','C']);
});
test('value history follows lists of values and ignores unrelated page changes',async()=>{
  const c=(code,other)=>({content:'<Other>'+other+'</Other><Code>5</Code><Codes REPEATINGTYPE="PropertyList"><rowdata REPEATINGINDEX="1">'+code+'</rowdata></Codes>'});
  const r=await load(ev('Activity','X','A',c('a',1)),ev('Activity','X','B',c('a',2)),ev('Activity','X','C',c('b',2)));
  assert.deepEqual((await hist(r,'Codes')).map(x=>[x.e.name,x.v]),[['A','a'],['C','b']]);
  assert.deepEqual((await hist(r,'code')).map(x=>[x.e.name,x.v]),[['A','5']]);
});
test('the clipboard tree nests embedded pages and lists, with the same paths as the flat view',async()=>{
  const {events}=await load(ev('Activity','X','A',{content:'<ID>D-1</ID><Txn REPEATINGTYPE="PageList"><rowdata REPEATINGINDEX="1"><Amount>5</Amount><Shop><Name>S</Name></Shop></rowdata></Txn><Tag REPEATINGTYPE="PropertyList"><rowdata REPEATINGINDEX="1">x.y</rowdata></Tag>'}));
  const root=C.trees(events[0].raw).get('pyWorkPage'),row=root.kids.get('Txn').kids.get('(1)');
  assert.deepEqual([...root.props],[['ID','D-1']]);assert.equal(row.name,'Txn(1)');assert.equal(row.path,'pyWorkPage.Txn(1)');
  assert.equal(row.kids.get('Shop').props.get('Name'),'S');assert.deepEqual([...root.kids.get('Tag').props],[['(1)','x.y']]);
});
test('the clipboard at a step holds the latest earlier version of each page, never a later one',async()=>{
  const c={content:'<ID>1</ID>'},{events}=await load(ev('Activity','X','A',{...c,page:'P1'}),ev('Activity','X','B',{...c,page:'P2'}),ev('Activity','X','C',{...c,page:'P1'}),ev('Activity','X','D',{...c,page:'P2'}),ev('Activity','X','E',{...c,page:'=unnamed='}));
  assert.deepEqual([...C.pagesAt(events,2)],[['P1',2],['P2',1]]);assert.deepEqual([...C.pagesAt(events,4)],[['P2',3],['P1',2]]);
});
test('a step on a list is filed under the page that holds the list, not twice',async()=>{
  const {events}=await load(ev('Activity','X','A',{page:'D_Mark.Errors',content:'<Errors REPEATINGTYPE="PageList"><rowdata REPEATINGINDEX="1"><Code>4</Code></rowdata></Errors>'}),ev('Activity','X','B',{page:'P.Shop',content:'<Name>S</Name>'}));
  assert.deepEqual([...C.pages(events[0].raw)],[['D_Mark.Errors(1).Code','4']]);assert.deepEqual([...C.pages(events[1].raw)],[['P.Shop.Name','S']]);
});
test('property names are collected for suggestions, without the trace markup',async()=>{
  const {tags}=await load(ev('Activity','X','A',{content:'<ID>1</ID><Items REPEATINGTYPE="PageList"><rowdata REPEATINGINDEX="1"><Code>A</Code></rowdata></Items>'}));
  assert.deepEqual([...tags].sort(),['Code','ID','Items']);
});
test('searching by value ignores names, and still finds values in CDATA',async()=>{
  const r=await load(ev('Activity','X','A',{content:'<Total>5</Total><Note>grand total</Note><Raw><![CDATA[a < total]]></Raw>'}));
  assert.deepEqual((await hist(r,'total',true)).map(x=>x.k),['pyWorkPage.Note','pyWorkPage.Raw']);
  const n=await load(ev('Activity','X','A',{content:'<Total>5</Total>'}));assert.equal((await hist(n,'total',true)).length,0);
});
