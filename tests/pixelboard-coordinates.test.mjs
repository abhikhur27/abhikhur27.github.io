import test from 'node:test';
import assert from 'node:assert/strict';
import {readCoordinates,bindCoordinates} from '../blog/posts/passion-take-heed/multiplayer/coordinates.mjs';

test('typing either coordinate updates the selected cell before blur or painting',()=>{
  const column=Object.assign(new EventTarget(),{value:'32'}),row=Object.assign(new EventTarget(),{value:'16'});
  let selected;
  bindCoordinates(column,row,(x,y)=>{selected={x,y};});
  column.dispatchEvent(new Event('input'));
  assert.deepEqual(selected,{x:31,y:15});
  row.value='2';row.dispatchEvent(new Event('input'));
  assert.deepEqual(selected,{x:31,y:1});
});

test('partially typed, fractional or out-of-range coordinates cannot select a wrong pixel',()=>{
  for(const [x,y] of [['','16'],['16',''],['0','1'],['33','1'],['1.5','1'],['1','-2'],['NaN','1']])
    assert.equal(readCoordinates(x,y),null);
  assert.deepEqual(readCoordinates('1','32'),{x:0,y:31});
  const column=Object.assign(new EventTarget(),{value:''}),row=Object.assign(new EventTarget(),{value:'1'});
  let selected={x:15,y:15};bindCoordinates(column,row,(x,y)=>{selected={x,y};});
  column.dispatchEvent(new Event('input'));assert.deepEqual(selected,{x:15,y:15});
});
