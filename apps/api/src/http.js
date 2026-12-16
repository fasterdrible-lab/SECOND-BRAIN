export class HttpError extends Error {
  constructor(statusCode, message, details = {}) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

export async function postJson(url, { headers = {}, body, signal }) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...headers
    },
    body: JSON.stringify(body),
    signal
  });

  const text = await response.text();
  let payload = null;

  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { raw: text.slice(0, 500) };
    }
  }

  if (!response.ok) {
    throw new HttpError(response.status, "Provider request failed", {
      providerStatus: response.status,
      providerResponse: payload
    });
  }

  return payload;
}

// Invalid key, no balance, no permission: the account at this provider is the
// problem, not the request, so another provider may still answer.
const ACCOUNT_ERRORS = [401, 402, 403];

// True when the router should move on to the next provider.
export function isRetryableError(error) {
  if (error?.name === "AbortError" || error?.name === "TimeoutError") {
    return true;
  }

  if (error instanceof TypeError) {
    return true;
  }

  const statusCode = error?.statusCode || error?.details?.providerStatus;
  return (
    ACCOUNT_ERRORS.includes(statusCode) ||
    statusCode === 408 ||
    statusCode === 409 ||
    statusCode === 429 ||
    statusCode >= 500
  );
}
