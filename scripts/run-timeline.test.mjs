import assert from 'node:assert/strict';
import test from 'node:test';
import {runEvents} from '../src/run-timeline.ts';

test('release-check success stays distinct from failing benchmark evaluation',()=>{
 const events=runEvents({decision:'accept',correct:false,failed_tests:['oracle-a'],trace:{attempts:[{attempt:0,code:true,files:['app.py'],gate_passed:true,gate_tests:2,gate_failed:0}]}});
 assert.deepEqual(events.map(e=>e.id),['attempt-0','checks-0','decision','evaluation']);
 assert.equal(events[1].tone,'success');assert.equal(events[3].tone,'failure');
 assert.deepEqual(events[0].files,['app.py']);assert.equal(events[3].detail,'1 failed benchmark test recorded.');
});
test('retries preserve the recorded sequence without inventing thoughts or times',()=>{
 const events=runEvents({decision:'reject',correct:false,trace:{generated_tests:true,attempts:[{attempt:0,code:false},{attempt:1,code:true,gate_passed:false,gate_tests:5,gate_failed:2}]}});
 assert.deepEqual(events.map(e=>e.id),['tests','attempt-0','attempt-1','checks-1','decision','evaluation']);
 assert.match(events[1].detail,/No code files/);
 assert.equal(events.some(e=>e.id==='thinking'),false);
 assert.ok(events.every(e=>!('timestamp' in e)));
});
test('only explicitly saved thinking text is displayed, with its original newlines',()=>{
 const thinking='Saved note one.\nSaved note two.';
 assert.equal(runEvents({trace:{thinking}})[0].text,thinking);
 assert.deepEqual(runEvents({}),[]);
 assert.deepEqual(runEvents({trace:{thinking:'  '}}),[]);
});
