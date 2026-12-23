import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAME } from '../game.ts';
import { chooseVenue, venueAddress, venueById, VENUES } from './venue.ts';

test('the game opens on the default course unless the address or a saved choice names another', () => {
  assert.equal(chooseVenue('', null).id, GAME.track);
  assert.equal(chooseVenue('', 'somewhere').id, GAME.track);
  assert.equal(chooseVenue('?track=somewhere', null).id, GAME.track);
  for (const { id } of VENUES) {
    assert.equal(chooseVenue('', id).id, id);
    assert.equal(chooseVenue('', null, id).id, id);
    assert.equal(chooseVenue(`?track=${id}`, GAME.track).id, id);
  }
});

test('the address carries the picked course and keeps the other parameters', () => {
  assert.equal(venueAddress('/', 'city'), '/?track=city');
  const switched = venueAddress('/b/abc/', 'mirage', '?mute=1&track=city'), params = new URLSearchParams(switched.slice(switched.indexOf('?')));
  assert.equal(params.get('mute'), '1');
  assert.equal(chooseVenue(`?${params.toString()}`, null).id, 'mirage');
});

test('every course has its own name and a layout to drive', () => {
  assert.equal(new Set(VENUES.map((venue) => venue.name)).size, VENUES.length);
  for (const venue of VENUES) {
    assert.equal(venueById(venue.id), venue);
    assert.ok(venue.layout.points.length > 8);
  }
});
