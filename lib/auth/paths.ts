export const PUBLIC_PATH_PREFIXES = ["/auth"] as const;

export const LOGIN_PATH = "/auth/login";

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

const SAFE_BASE = "https://same-origin.invalid";

/**
 * Where to send someone after login: a path on this site, else "/". Browsers
 * read "/\host" (and tabs/newlines inside it) like "//host", so backslashes and
 * control characters are refused, and the result must stay on our origin.
 */
export function getSafeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(next)) {
    return "/";
  }
  try {
    const url = new URL(next, SAFE_BASE);
    if (url.origin !== SAFE_BASE) return "/";
    const path = `${url.pathname}${url.search}${url.hash}`;
    return path.startsWith("//") ? "/" : path;
  } catch {
    return "/";
  }
}

/** Pages that show a signed-in person's own data (mirrors the proxy matcher). */
const SIGNED_IN_ONLY = ["/account", "/cart", "/checkout", "/orders", "/supplier", "/admin"];

export function isSignedInOnlyPath(pathname: string): boolean {
  return SIGNED_IN_ONLY.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Pages only a signed-out visitor needs; a signed-in one is sent on. */
const SIGNED_OUT_ONLY = ["/auth/login", "/auth/verify", "/auth/callback"];

export function isSignedOutOnlyPath(pathname: string): boolean {
  return SIGNED_OUT_ONLY.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Where to land once signed in: the safe `next`, but never back on a login or
 * code page (that would loop, or show the form again after login).
 */
export function getPostLoginPath(next: string | null | undefined): string {
  const safe = getSafeNextPath(next);
  return isSignedOutOnlyPath(new URL(safe, SAFE_BASE).pathname) ? "/" : safe;
}
