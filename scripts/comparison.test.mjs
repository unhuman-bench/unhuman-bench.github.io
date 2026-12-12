import assert from 'node:assert/strict';
import test from 'node:test';
import { readComparison, writeComparison } from '../src/comparison.ts';

test('all options and intentionally empty selections survive URL round trips', () => {
 const params = new URLSearchParams('task=booking-g0001&version=v0.3');
 assert.equal(readComparison(params,'models',['model-a']),null);
 writeComparison(params,'models',[]);
 assert.deepEqual(readComparison(params,'models',['model-a']),[]);
 writeComparison(params,'models',null);
 assert.equal(readComparison(params,'models',['model-a']),null);
 assert.equal(params.get('task'),'booking-g0001');
});
test('model and metric selections are independent and ignore invalid or repeated options', () => {
 const params = new URLSearchParams();
 writeComparison(params,'models',['model-a','model-b']);
 writeComparison(params,'metrics',['uadr','costUsd']);
 params.append('models','model-a');params.append('metrics','invalid');
 assert.deepEqual(readComparison(params,'models',['model-a','model-b']),['model-a','model-b']);
 assert.deepEqual(readComparison(params,'metrics',['uadr','costUsd']),['uadr','costUsd']);
});
