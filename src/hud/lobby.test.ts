import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fake, withFakeDom } from '../../test/fake-dom.ts';
import { titleOf } from '../../first-screen.mjs';
import { GAME } from '../game.ts';
import { createLobby } from './lobby.ts';

test('the race button waits for the course, and the pickers lock while one loads', () => {
  withFakeDom(() => {
    const lobby = createLobby({ tracks: [{ id: 'city', name: 'Midnight Loop' }, { id: 'mirage', name: 'Mirage Coast' }], current: 'city', paints: [], paint: 'game', courseOf: () => null });
    const start = fake(lobby.element).byClass('start')[0];
    let races = 0, settings = 0;
    lobby.onStart(() => { races++; });
    lobby.onSettings(() => { settings++; });
    assert.equal(start?.disabled, true);
    lobby.setReady(true);
    assert.equal(start?.disabled, false);
    start?.fire('click');
    fake(lobby.element).byClass('secondary')[0]?.fire('click');
    assert.deepEqual([races, settings], [1, 1]);
    lobby.setBusy(true);
    assert.equal(fake(lobby.picker.element).inert, true);
    assert.equal(fake(lobby.paints.element).inert, true);
  });
});

test('one course needs no picker', () => {
  withFakeDom(() => {
    const lobby = createLobby({ tracks: [{ id: 'city', name: 'Midnight Loop' }], current: 'city', paints: [], paint: 'game', courseOf: () => null });
    assert.equal(fake(lobby.picker.element).hidden, true);
  });
});

test('the lobby shows the name and the tagline from game.json, sized by the longest word', () => {
  withFakeDom(() => {
    const lobby = fake(createLobby({ tracks: [], current: 'city', paints: [], paint: 'game', courseOf: () => null }).element);
    const title = lobby.byClass('title')[0];
    assert.equal(title?.textContent, GAME.name.toUpperCase());
    assert.equal(title?.styles.get('--word'), String(titleOf(GAME.name).word));
    assert.equal(title !== undefined && 'long' in title.dataset, titleOf(GAME.name).long);
    assert.equal(lobby.byClass('tagline')[0]?.textContent, GAME.tagline);
  });
});

test('the button says Race in a race and Drive in a calm drive, before and after loading', () => {
  for (const [play, word] of [[{ scored: true, nitro: true }, 'Race'], [{ scored: false, nitro: false }, 'Drive']] as const) withFakeDom(() => {
    const lobby = createLobby({ tracks: [], current: 'city', paints: [], paint: 'game', courseOf: () => null, play }), start = fake(lobby.element).byClass('start')[0];
    assert.equal(start?.attributes.get('aria-label'), word);
    lobby.setReady(false);
    assert.equal(start?.attributes.get('aria-label'), 'Loading');
    lobby.setReady(true);
    assert.equal(start?.attributes.get('aria-label'), word);
    assert.ok(start?.textContent.includes(word));
  });
});
