import { DefaultLoadingManager, type LoadingManager } from 'three';

export async function loadBytes(url: string, manager: LoadingManager = DefaultLoadingManager): Promise<ArrayBuffer> {
  manager.itemStart(url);
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Missing ${url}`);
    return await response.arrayBuffer();
  } finally {
    manager.itemEnd(url);
  }
}

export function watchLoads(manager: LoadingManager = DefaultLoadingManager): { readonly busy: boolean } {
  let busy = false;
  manager.onStart = () => { busy = true; };
  manager.onLoad = () => { busy = false; };
  return { get busy() { return busy; } };
}
