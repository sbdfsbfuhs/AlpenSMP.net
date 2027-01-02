export function hasHardwareWebGL(): boolean {
  const canvas = document.createElement("canvas");
  const options = { failIfMajorPerformanceCaveat: true };
  const context =
    (canvas.getContext("webgl2", options) as WebGL2RenderingContext | null) ??
    (canvas.getContext("webgl", options) as WebGLRenderingContext | null);
  if (!context) return false;
  context.getExtension("WEBGL_lose_context")?.loseContext();
  return true;
}
