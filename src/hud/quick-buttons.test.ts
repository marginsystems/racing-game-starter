import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fake, withFakeDom, type FakeElement } from '../../test/fake-dom.ts';
import type { AudioSetting } from './audio-control.ts';
import { createQuickButtons, type SoundSwitch } from './quick-buttons.ts';

interface Sound extends SoundSwitch {
  set(next: AudioSetting): void;
}

function sound(start: AudioSetting): Sound {
  let setting = start;
  const handlers: ((setting: AudioSetting) => void)[] = [];
  const set = (next: AudioSetting): void => {
    setting = next;
    for (const handler of handlers) handler(next);
  };
  return {
    get audio() { return setting; },
    onAudio(handler) { handlers.push(handler); },
    toggleMute() {
      set({ ...setting, muted: !setting.muted });
      return setting;
    },
    set,
  };
}

const button = (root: FakeElement, name: string): FakeElement => {
  const [found] = root.byClass(name);
  assert.ok(found, name);
  return found;
};

test('the mute button changes the one shared setting and says what a click does next', () => {
  withFakeDom(() => {
    const shared = sound({ volume: 0.8, muted: false }), mute = button(fake(createQuickButtons({ tap: () => undefined }, shared, false)), 'quick-mute');
    assert.deepEqual([mute.classes.has('muted'), mute.getAttribute('aria-label'), mute.disabled], [false, 'Mute', false]);
    mute.fire('click');
    assert.equal(shared.audio.muted, true);
    assert.deepEqual([mute.classes.has('muted'), mute.getAttribute('aria-label')], [true, 'Unmute']);
  });
});

test('the mute button follows the M key, the settings and a volume of zero', () => {
  withFakeDom(() => {
    const shared = sound({ volume: 0.8, muted: true }), mute = button(fake(createQuickButtons({ tap: () => undefined }, shared, false)), 'quick-mute');
    assert.equal(mute.classes.has('muted'), true);
    shared.set({ volume: 0.8, muted: false });
    assert.equal(mute.classes.has('muted'), false);
    shared.set({ volume: 0, muted: false });
    assert.equal(mute.classes.has('muted'), true);
  });
});

test('a page opened without sound shows a muted button that cannot be pressed', () => {
  withFakeDom(() => {
    const mute = button(fake(createQuickButtons({ tap: () => undefined }, sound({ volume: 0.8, muted: true }), true)), 'quick-mute');
    assert.deepEqual([mute.disabled, mute.classes.has('muted'), mute.getAttribute('aria-label')], [true, true, 'Sound disabled for this session']);
  });
});

test('the pause button sends Esc, and both give the keyboard back to the car', () => {
  withFakeDom(() => {
    const tapped: string[] = [], root = fake(createQuickButtons({ tap: (code) => { tapped.push(code); } }, sound({ volume: 0.8, muted: false }), false));
    for (const name of ['quick-pause', 'quick-mute']) {
      const pressed = button(root, name);
      pressed.focus();
      pressed.fire('click');
      assert.equal(pressed.focused, false, name);
    }
    assert.deepEqual(tapped, ['Escape']);
  });
});
