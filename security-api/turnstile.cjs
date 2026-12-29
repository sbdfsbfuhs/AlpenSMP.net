const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const MAX_TOKEN_LENGTH = 2048;

async function verifyTurnstileToken(
  token,
  { secretKey, allowedHostnames, fetchImpl = fetch } = {},
) {
  if (typeof secretKey !== "string" || secretKey.length === 0) {
    return { valid: false, unavailable: true };
  }
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    return { valid: false, unavailable: false };
  }

  try {
    const response = await fetchImpl(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: secretKey, response: token }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return { valid: false, unavailable: true };
    const result = await response.json();
    return {
      valid:
        result?.success === true &&
        Array.isArray(allowedHostnames) &&
        allowedHostnames.includes(result.hostname),
      unavailable: false,
    };
  } catch {
    return { valid: false, unavailable: true };
  }
}

module.exports = { verifyTurnstileToken };
