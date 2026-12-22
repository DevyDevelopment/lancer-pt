export async function resolve(spec, ctx, next) {
  if (spec.startsWith('./') && !spec.endsWith('.js') && !spec.endsWith('.mjs')) spec += '.js';
  return next(spec, ctx);
}
