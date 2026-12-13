import { createHmac } from "node:crypto";

function base64Url(value: string): string {
  return Buffer.from(value).toString("base64url");
}

export function createExpiredUserToken(secret: string, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const header = base64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64Url(
    JSON.stringify({
      sub: "1",
      role: "user",
      iat: nowSeconds - 3600,
      exp: nowSeconds - 60,
    }),
  );
  const signingInput = `${header}.${payload}`;
  const signature = createHmac("sha256", secret).update(signingInput).digest("base64url");
  return `${signingInput}.${signature}`;
}
