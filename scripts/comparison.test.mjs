import assert from 'node:assert/strict';
import test from 'node:test';
import { comparisonPageHref, readComparison, writeComparison } from '../src/comparison.ts';

test('all options and intentionally empty selections survive URL round trips', () => {
 const params = new URLSearchParams('company=booking-g0001&version=v0.3');
 assert.equal(readComparison(params,'models',['model-a']),null);
 writeComparison(params,'models',[]);
 assert.deepEqual(readComparison(params,'models',['model-a']),[]);
 writeComparison(params,'models',null);
 assert.equal(readComparison(params,'models',['model-a']),null);
 assert.equal(params.get('company'),'booking-g0001');
});
test('model and metric selections are independent and ignore invalid or repeated options', () => {
 const params = new URLSearchParams();
 writeComparison(params,'models',['model-a','model-b']);
 writeComparison(params,'metrics',['uadr','costUsd']);
 params.append('models','model-a');params.append('metrics','invalid');
 assert.deepEqual(readComparison(params,'models',['model-a','model-b']),['model-a','model-b']);
 assert.deepEqual(readComparison(params,'metrics',['uadr','costUsd']),['uadr','costUsd']);
});

test('former comparison-tab links retain company and filter selections in the main comparison view', () => {
 const old = new URLSearchParams('version=v0.3&tab=compare&company=booking-g0001&model=one&architecture=self-test&models=two&metrics=uadr');
 const moved = new URL(comparisonPageHref(old), 'https://example.com/bench/');
 assert.equal(moved.pathname, '/bench/');
 assert.equal(moved.searchParams.get('view'), 'compare');
 assert.equal(moved.searchParams.get('companies'), 'booking-g0001');
 assert.equal(moved.searchParams.get('models'), 'two');
 assert.equal(moved.searchParams.get('metrics'), 'uadr');
 assert.equal(moved.searchParams.has('tab'), false);
 assert.equal(moved.searchParams.has('model'), false);
 old.set('allCompanies', '1');
 assert.equal(new URL(comparisonPageHref(old), moved).searchParams.has('companies'), false);
 old.delete('allCompanies'); old.set('companies', '');
 assert.equal(new URL(comparisonPageHref(old), moved).searchParams.get('companies'), '');
});
