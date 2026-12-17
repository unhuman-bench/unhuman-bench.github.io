import assert from 'node:assert/strict';
import test from 'node:test';
import { applyPatch } from 'diff';
import { episodeBaseline, fileChanges, hunkRows } from '../src/episode-changes.ts';

const company={starter:'starter',editable:['app.py','errors.py'],files:[{path:'starter/app.py',content:'starter\n'},{path:'starter/errors.py',content:'errors\n'}],episodes:['E0','E1','E2','E3'].map(id=>({id}))};
test('baseline follows accepted code, including incorrect accepted code, and skips rejected candidates',()=>{
 const runs=[
  {episode:'E0',decision:'accept',correct:false,trace:{final_code:{'app.py':'accepted\n','errors.py':'errors\n'}}},
  {episode:'E1',decision:'reject',correct:true,trace:{final_code:{'app.py':'rejected\n'}}},
  {episode:'E2',decision:'accept',trace:{final_code:{'app.py':'latest\n'}}},
 ];
 assert.equal(episodeBaseline(company,runs,'E0').files['app.py'],'starter\n');
 assert.equal(episodeBaseline(company,runs,'E1').files['app.py'],'accepted\n');
 assert.equal(episodeBaseline(company,runs,'E2').files['app.py'],'accepted\n');
 assert.equal(episodeBaseline(company,runs,'E3').files['app.py'],'latest\n');
 assert.equal(episodeBaseline(company,runs,'E3').files['errors.py'],undefined);
});
test('missing baseline records are not turned into invented additions',()=>{
 assert.equal(episodeBaseline(company,[],'E1'),null);
 assert.equal(episodeBaseline(company,[{episode:'E0',decision:'accept'}],'E1'),null);
 assert.equal(episodeBaseline({...company,files:[]},[],'E0'),null);
});
test('added, removed, modified, unchanged files and missing final newlines produce applicable patches',()=>{
 const before={'same.py':'same\n','edit.py':'one\ntwo\n','gone.py':'gone\n','noneditable.txt':'keep\n'};
 const after={'same.py':'same\n','edit.py':'one\nnew','added.py':'new file\n'};
 const changes=fileChanges(before,after,['same.py','edit.py','gone.py','added.py']);
 assert.deepEqual(Object.fromEntries(changes.map(c=>[c.path,c.status])),{'added.py':'added','edit.py':'modified','gone.py':'deleted','same.py':'unchanged'});
 for(const change of changes) assert.equal(applyPatch(change.before??'',change.patch),change.after??'');
 const edit=changes.find(c=>c.path==='edit.py');assert.equal(edit.additions,1);assert.equal(edit.deletions,1);
 const rows=hunkRows(edit.patch.hunks[0]);
 assert.deepEqual(rows.filter(r=>r.kind==='addition').map(r=>[r.oldLine,r.newLine]),[[null,2]]);
 assert.deepEqual(rows.filter(r=>r.kind==='deletion').map(r=>[r.oldLine,r.newLine]),[[2,null]]);
});
test('without an editable-file manifest, absent snapshot entries do not imply deletions',()=>{
 assert.deepEqual(fileChanges({'not-recorded.py':'present\n'},{},undefined),[]);
});
