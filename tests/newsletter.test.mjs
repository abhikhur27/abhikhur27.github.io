import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSignup, buildIssue, mondayCutoff } from '../newsletter-core.mjs';

test('signup rejects injected headers, missing consent and unexpected fields', () => {
  for (const value of [null, {email:'a@example.com'}, {email:'a@example.com\r\nBcc: x@y.com',consent:true}, {email:'a@example.com',consent:true,admin:true}]) {
    assert.throws(() => normalizeSignup(value));
  }
  assert.equal(normalizeSignup({email:' Friend@Example.COM ',consent:true,website:''}), 'friend@example.com');
  assert.throws(() => normalizeSignup({email:'a@example.com',consent:true,website:'spam'}));
});
test('Monday cutoff is Chicago wall time across DST', () => {
  assert.equal(mondayCutoff(new Date('2026-12-07T13:59:00Z')), '2026-11-30T14:00:00.000Z');
  assert.equal(mondayCutoff(new Date('2026-12-07T14:00:00Z')), '2026-12-07T14:00:00.000Z');
  assert.equal(mondayCutoff(new Date('2027-03-15T13:00:00Z')), '2027-03-15T13:00:00.000Z');
});
test('issue includes new original blog posts only, never drafts, old posts or LinkedIn', () => {
  const feed={posts:[
    {id:'new',source:'blog',title:'Real post',publishedAt:'2026-12-01T02:00:00Z',url:'/blog/?post=new',body:'An actual post.'},
    {id:'li',source:'linkedin',publishedAt:'2026-12-02T00:00:00Z'},
    {id:'draft',source:'blog',publishedAt:'2026-12-08T00:00:00Z'},
    {id:'old',source:'blog',publishedAt:'2026-11-29T00:00:00Z'}
  ]};
  const issue=buildIssue(feed,'2026-11-30T14:00:00.000Z','2026-12-07T14:00:00.000Z');
  assert.deepEqual(issue.posts.map(p=>p.id),['new']);
  assert.match(issue.body,/https:\/\/abhikhur.com\/blog\/\?post=new/);
  assert.equal(buildIssue({posts:[]},'2026-11-30T14:00:00.000Z','2026-12-07T14:00:00.000Z'),null);
});
