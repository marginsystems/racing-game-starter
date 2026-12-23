import type { IncomingHttpHeaders, Server } from 'node:http';

export function byteRange(header: string | undefined, size: number): { start: number; end: number } | 'outside' | null;
export function encodingFor(header: string | undefined, extension: string): 'br' | 'gzip' | null;
export function withOwnAddress(page: string, headers: IncomingHttpHeaders, path?: string): string;
export function gameServer(folder: string): Promise<Server>;
