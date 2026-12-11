/**
 * Resolve a bundled public asset for root and subdirectory deployments.
 * @param {string} path
 * @param {string} [base]
 */
export function publicAssetUrl(path, base = import.meta.env?.BASE_URL ?? '/') {
  const prefix = base === '' || base.endsWith('/') ? base : `${base}/`;
  return `${prefix}${path.replace(/^\/+/, '')}`;
}
