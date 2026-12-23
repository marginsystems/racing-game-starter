export interface BootWindow {
  readonly parent: unknown;
  addEventListener(type: string, listener: () => void, options?: { once?: boolean; passive?: boolean }): void;
}

export interface SceneHost {
  readonly dataset: DOMStringMap;
}

export function sceneRevealer(host: SceneHost, nextFrame: (show: () => void) => void, shown: () => void): () => void {
  let asked = false;
  return () => {
    if (asked) return;
    asked = true;
    nextFrame(() => {
      host.dataset['scene'] = 'shown';
      shown();
    });
  };
}

export interface BootAudio {
  unlock(): void;
}

export function isEmbeddedFrame(win: BootWindow): boolean {
  try {
    return win.parent !== win;
  } catch {
    return true;
  }
}

export function finishBoot(
  win: BootWindow,
  audio: BootAudio,
  enterLobby: () => void,
  captureActive: boolean,
): void {
  if (captureActive || !isEmbeddedFrame(win)) return;
  let unlocked = false;
  const unlockOnce = (): void => {
    if (unlocked) return;
    unlocked = true;
    audio.unlock();
  };
  win.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
  win.addEventListener('keydown', unlockOnce, { once: true, passive: true });
  enterLobby();
}
