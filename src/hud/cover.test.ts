import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fake, FakeElement, withFakeDom } from '../../test/fake-dom.ts';
import { createCover, glideBetween, passedAfter, type Cover } from './cover.ts';

class Glyphs extends FakeElement {
  frames: readonly Keyframe[] = [];
  timing: KeyframeAnimationOptions = {};
  onfinish: (() => void) | null = null;
  animate(frames: readonly Keyframe[], timing: KeyframeAnimationOptions): Glyphs {
    this.frames = frames;
    this.timing = timing;
    return this;
  }
}

class Picture extends FakeElement {
  drawn: () => void = () => undefined;
  decode(): Promise<void> {
    return new Promise((resolve) => { this.drawn = resolve; });
  }
}

function setup(place: string | null = 'city', calm = false): { cover: Cover; scene: FakeElement; picture: Picture; words: FakeElement; name: Glyphs; title: FakeElement } {
  const scene = new FakeElement('div'), picture = new Picture('img'), hud = new FakeElement('div'), words = new FakeElement('div'), name = new Glyphs('h1'), lobby = new FakeElement('section'), title = new FakeElement('h1');
  if (place) scene.dataset['place'] = place;
  picture.setAttribute('src', 'share/city-white.jpg');
  words.append(name);
  lobby.append(title);
  hud.append(words, lobby);
  const parts = { scene, picture, words, name } as unknown as Parameters<typeof createCover>[0];
  return { cover: createCover(parts, () => calm), scene, picture, words, name, title };
}

const settled = (): Promise<void> => new Promise((done) => setImmediate(done));

test('the name glides from the first screen to its place in the menu', () => {
  assert.equal(glideBetween([{ offsetLeft: 54, offsetTop: 700 }, { offsetLeft: -4, offsetTop: 0 }], [{ offsetLeft: 54, offsetTop: 430 }, { offsetLeft: -4, offsetTop: 2 }]), 'translate(0px, -268px)');
});

test('the menu shows its own title only when the name has arrived', () => {
  withFakeDom(() => {
    const { cover, words, name, title } = setup(), style = title.style as unknown as { visibility?: string };
    Object.assign(title, { parentElement: title.parent });
    cover.lift(title as unknown as HTMLElement);
    assert.equal(style.visibility, 'hidden');
    assert.equal(words.classes.has('lifted'), true);
    assert.equal(name.frames.length, 2);
    assert.ok(words.parent);
    name.onfinish?.();
    assert.equal(style.visibility, '');
    assert.equal(words.parent, null);
  });
});

test('a row waits until the name has gone over it, and the race button does not wait', () => {
  const after = (offsetTop: number): number => passedAfter({ offsetTop }, 270, 0, 64);
  assert.equal(after(340), 0);
  assert.ok(after(330) < 50);
  assert.ok(after(240) > after(330) && after(110) > after(240) && after(76) > after(110));
  assert.ok(after(76) < 300);
});

test('the rows the name crosses fade in behind it', () => {
  withFakeDom(() => {
    const { cover, words, name, title } = setup(), cards = new Glyphs('div'), start = new Glyphs('div');
    title.parent?.append(cards, start);
    const place = (part: FakeElement, offsetTop: number): void => { Object.assign(part, { offsetTop, offsetLeft: 0, offsetHeight: 64 }); };
    place(words, 500);
    place(name, 0);
    if (title.parent) place(title.parent, 230);
    place(title, 0);
    place(cards, 110);
    place(start, 340);
    Object.assign(title, { parentElement: title.parent });
    cover.lift(title as unknown as HTMLElement);
    assert.deepEqual(cards.frames, [{ opacity: 0 }, {}]);
    assert.ok(Number(cards.timing.delay) > 100 && cards.timing.fill === 'backwards');
    assert.equal(start.frames.length, 0);
  });
});

test('without a menu, or for less motion, the words only fade', () => {
  withFakeDom(() => {
    const race = setup();
    race.cover.lift(null);
    assert.equal(race.words.classes.has('gone'), true);
    assert.equal(race.name.frames.length, 0);
    const calm = setup('city', true);
    Object.assign(calm.title, { parentElement: calm.title.parent });
    calm.cover.lift(calm.title as unknown as HTMLElement);
    assert.equal(calm.words.classes.has('gone'), true);
    assert.equal(calm.name.frames.length, 0);
  });
});

test('another course brings its own picture, which waits until it can be drawn', async () => {
  const { cover, scene, picture } = setup();
  cover.show({ paint: '#d8dde3', track: 'city', sky: 'night', rain: true });
  assert.equal(picture.className, '');
  cover.show({ paint: '#e8102a', track: 'mirage', sky: 'night' });
  assert.deepEqual([picture.getAttribute('src'), scene.dataset['place'], picture.className], ['share/mirage-red.jpg', 'mirage', 'waiting']);
  picture.drawn();
  await settled();
  assert.equal(picture.className, '');
});

test('back to the city with the rain off shows a dry road', () => {
  const { cover, scene, picture } = setup('mirage');
  cover.show({ paint: '#e8102a', track: 'city', sky: 'sunset', rain: false });
  assert.deepEqual([picture.getAttribute('src'), scene.dataset['place']], ['share/sunset-dry-red.jpg', 'sunset-dry']);
});

test('a picture that comes too late does not show the wrong course', async () => {
  const { cover, picture } = setup();
  cover.show({ paint: '#e8102a', track: 'mirage', sky: 'night' });
  const late = picture.drawn;
  cover.show({ paint: '#e8102a', track: 'city', sky: 'sunset' });
  late();
  await settled();
  assert.deepEqual([picture.getAttribute('src'), picture.className], ['share/sunset-red.jpg', 'waiting']);
});

test('a picture of your own stays, and a failed start only stops the loading sign', () => {
  const { cover, picture, words } = setup(null);
  cover.show({ paint: '#e8102a', track: 'mirage', sky: 'night' });
  assert.equal(picture.getAttribute('src'), 'share/city-white.jpg');
  cover.stop();
  assert.deepEqual([words.classes.has('lifted'), words.classes.has('gone')], [true, false]);
  assert.equal(fake(words.children[0]).tag, 'h1');
});
