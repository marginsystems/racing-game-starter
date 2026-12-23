import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeElement } from './fake-dom.ts';

test('removing an element that was already replaced leaves the new ones in place', () => {
  for (const clear of [(list: FakeElement, next: FakeElement) => list.replaceChildren(next), (list: FakeElement, next: FakeElement) => { list.textContent = ''; list.append(next); }]) {
    const list = new FakeElement('ul'), old = new FakeElement('li'), next = new FakeElement('li');
    list.append(old);
    clear(list, next);
    old.remove();
    assert.deepEqual(list.children, [next]);
    assert.equal(old.parent, null);
  }
});
