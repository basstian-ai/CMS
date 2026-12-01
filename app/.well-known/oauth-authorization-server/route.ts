import { builtin, SCOPE } from "../../../lib/cms/oauth-local";
import { json } from "../../../lib/cms/http";
export function GET() {
  const c = builtin();
  if (!c) return json({ error: "OAuth er ikke konfigurert." }, 404);
  return json({
    issuer: c.issuer,
    authorization_endpoint: c.issuer + "/api/assistant/authorize",
    token_endpoint: c.issuer + "/api/assistant/token",
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: [SCOPE],
    token_endpoint_auth_methods_supported: [
      "client_secret_basic",
      "client_secret_post",
    ],
  });
}
