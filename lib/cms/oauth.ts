import { createPublicKey, verify, type JsonWebKey } from "node:crypto";
import { fail } from "./model";
export function oauthConfig() {
  const issuer = process.env.BK_ASSISTANT_ISSUER,
    jwks = process.env.BK_ASSISTANT_JWKS_URL,
    resource = process.env.BK_ASSISTANT_RESOURCE;
  return issuer?.startsWith("https://") &&
    jwks?.startsWith("https://") &&
    resource?.startsWith("https://")
    ? { issuer, jwks, resource }
    : null;
}
// The identity provider issues the access token and handles OAuth/PKCE, consent and MFA.
export async function verifyOAuth(
  token: string,
): Promise<{ sub: string; client: string }> {
  const config = oauthConfig();
  if (!config) return fail(401, "OAuth er ikke konfigurert.");
  const [a, b, c] = token.split(".");
  try {
    const head = JSON.parse(Buffer.from(a, "base64url").toString()),
      claims = JSON.parse(Buffer.from(b, "base64url").toString());
    const now = Date.now() / 1000,
      aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (
      head.alg !== "RS256" ||
      !head.kid ||
      claims.iss !== config.issuer ||
      !aud.includes(config.resource) ||
      typeof claims.exp !== "number" ||
      claims.exp <= now ||
      (claims.nbf ?? 0) > now + 30 ||
      !String(claims.scope ?? "")
        .split(" ")
        .includes("bk:propose") ||
      !claims.sub ||
      !(claims.client_id || claims.azp)
    )
      throw new Error();
    const resp = await fetch(config.jwks, {
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 300 },
    });
    if (!resp.ok) throw new Error();
    const keys = (await resp.json()).keys;
    const jwk = keys.find(
      (k: JsonWebKey & { kid: string; use?: string; alg?: string }) =>
        k.kid === head.kid &&
        k.kty === "RSA" &&
        (!k.use || k.use === "sig") &&
        (!k.alg || k.alg === "RS256"),
    );
    if (
      !jwk ||
      !verify(
        "RSA-SHA256",
        Buffer.from(a + "." + b),
        createPublicKey({ key: jwk, format: "jwk" }),
        Buffer.from(c, "base64url"),
      )
    )
      throw new Error();
    return { sub: claims.sub, client: claims.client_id || claims.azp };
  } catch {
    return fail(401, "Tilgangstokenet kunne ikke bekreftes.");
  }
}
