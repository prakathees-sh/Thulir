export function resolveCompanionUrl(configuredUrl, location, development = false) {
  if (!configuredUrl) return null;
  try {
    const url = new URL(configuredUrl, location.origin);
    const sameLocalSite = development && url.hostname === location.hostname && url.protocol === location.protocol;
    if (url.origin !== location.origin && !sameLocalSite) return null;
    return url.href;
  } catch { return null; }
}

export function addCompanionReturnTarget(companionUrl, returnUrl) {
  try {
    const url = new URL(companionUrl);
    url.searchParams.set('returnTo', returnUrl);
    return url.href;
  } catch { return ''; }
}
