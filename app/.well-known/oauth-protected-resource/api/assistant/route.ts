import { builtin } from "../../../../../lib/cms/oauth-local";
import { oauthConfig } from "../../../../../lib/cms/oauth";
import { json } from "../../../../../lib/cms/http";
export function GET() {
  const config = builtin() ?? oauthConfig();
  return config
    ? json({
        resource: config.resource,
        authorization_servers: [config.issuer],
        scopes_supported: ["bk:propose"],
        bearer_methods_supported: ["header"],
      })
    : json({ error: "OAuth er ikke konfigurert" }, 404);
}
