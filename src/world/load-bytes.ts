import { DefaultLoadingManager, type LoadingManager } from 'three';

const GZIP_MARK = [0x1f, 0x8b] as const;

async function unpacked(bytes: ArrayBuffer): Promise<ArrayBuffer> {
  const start = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, GZIP_MARK.length));
  if (!GZIP_MARK.every((mark, i) => start[i] === mark)) return bytes;
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export async function loadBytes(url: string, manager: LoadingManager = DefaultLoadingManager): Promise<ArrayBuffer> {
  manager.itemStart(url);
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Missing ${url}`);
    return await unpacked(await response.arrayBuffer());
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
