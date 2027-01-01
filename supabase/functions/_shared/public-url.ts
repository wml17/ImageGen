/**
 * Storage signs URLs with the API origin it uses internally. In local Edge
 * Functions that origin is the Docker-only `kong` host, which a browser
 * cannot resolve. Keep the signed path/query but expose it on the configured
 * public Supabase origin.
 */
export function toPublicSignedUrl(signedUrl: string, publicBaseUrl: string): string {
  const signed = new URL(signedUrl, publicBaseUrl);
  const publicBase = new URL(publicBaseUrl);
  return new URL(`${signed.pathname}${signed.search}${signed.hash}`, publicBase.origin).toString();
}
