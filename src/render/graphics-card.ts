const PROCESSOR_DRAWING = /swiftshader|llvmpipe|softpipe|software|basic render/i;

export const drawsOnProcessor = (renderer: string): boolean => PROCESSOR_DRAWING.test(renderer);

export function rendererName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const details = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(details ? details.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
}
