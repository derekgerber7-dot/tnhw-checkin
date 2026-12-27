const need = (env, k) => {
  if (!env[k]) throw new Error(`Missing setting ${k}`);
  return env[k];
};

// Apple and Google are optional so the service can start with only one of them set up.
export function loadConfig(env = process.env) {
  const secret = need(env, "CARD_SECRET");
  if (secret.length < 32) throw new Error("CARD_SECRET must be at least 32 characters");
  const validUntil = need(env, "CARD_VALID_UNTIL"); // YYYY-MM-DD, last day the cards work (South African time)
  const validUntilEnd = new Date(`${validUntil}T23:59:59+02:00`);
  if (Number.isNaN(validUntilEnd.getTime())) throw new Error("CARD_VALID_UNTIL must be YYYY-MM-DD");
  return {
    baseUrl: need(env, "BASE_URL").replace(/\/+$/, ""),
    secret,
    validUntilEnd,
    zoho: {
      clientId: need(env, "ZOHO_CLIENT_ID"),
      clientSecret: need(env, "ZOHO_CLIENT_SECRET"),
      refreshToken: need(env, "ZOHO_REFRESH_TOKEN"),
    },
    apple: env.APPLE_PASS_TYPE_ID ? {
      passTypeIdentifier: env.APPLE_PASS_TYPE_ID,
      teamIdentifier: need(env, "APPLE_TEAM_ID"),
      wwdr: need(env, "APPLE_WWDR_PEM"),
      signerCert: need(env, "APPLE_CERT_PEM"),
      signerKey: need(env, "APPLE_KEY_PEM"),
      signerKeyPassphrase: env.APPLE_KEY_PASSPHRASE || undefined,
    } : null,
    google: env.GOOGLE_ISSUER_ID ? {
      issuerId: env.GOOGLE_ISSUER_ID,
      serviceAccount: JSON.parse(need(env, "GOOGLE_SERVICE_ACCOUNT_JSON")),
    } : null,
  };
}
