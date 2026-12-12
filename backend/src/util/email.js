const RESEND_ENDPOINT = "https://api.resend.com/emails";

async function sendResendEmail(payload, idempotencyKey = null) {
  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      // Retries for one activity use the same key so Resend can deduplicate
      // requests when its response was lost after accepting the email.
      ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    // Inspect only the provider's error name to distinguish the two 409
    // idempotency outcomes. Never log its body: it can contain private data.
    let errorName;
    if (response.status === 409) {
      try {
        errorName = (await response.json()).name;
      } catch {
        // An unreadable response is handled as a retryable provider error.
      }
    }
    const error = new Error("Email could not be sent.");
    error.status = response.status;
    error.providerName = errorName;
    throw error;
  }
}

export function emailVerificationReady() {
  const { RESEND_API_KEY, RESEND_FROM, PUBLIC_APP_URL } = process.env;
  if (!RESEND_API_KEY || !RESEND_FROM || !PUBLIC_APP_URL) return false;
  try {
    const url = new URL(PUBLIC_APP_URL);
    // Production links must use HTTPS; local development may use HTTP.
    return url.protocol === "https:" ||
      (process.env.NODE_ENV !== "production" && url.protocol === "http:");
  } catch {
    return false;
  }
}

export async function sendVerificationEmail({ email, username, token }) {
  const { RESEND_FROM, PUBLIC_APP_URL } = process.env;
  if (!emailVerificationReady()) {
    throw new Error("Email verification is not configured.");
  }

  // Use the configured frontend URL, never an untrusted request Host header.
  const confirmationUrl = new URL("/verify-email", PUBLIC_APP_URL);
  confirmationUrl.searchParams.set("token", token);

  // The published Resend template uses these exact, case-sensitive keys.
  return sendResendEmail({
    from: RESEND_FROM,
    to: [email],
    template: {
      id: "brutal-blog-confirm-email",
      variables: {
        username,
        confirmation_url: confirmationUrl.toString(),
      },
    },
  });
}

export function activityEmailUrls(path) {
  if (!emailVerificationReady()) {
    throw new Error("Activity email is not configured.");
  }

  // Only server-built paths are accepted; never use a request-supplied host.
  const base = process.env.PUBLIC_APP_URL;
  return {
    activityUrl: new URL(path, base).toString(),
    preferencesUrl: new URL("/settings/privacy", base).toString(),
  };
}

export async function sendActivityEmail({
  to,
  username,
  activityMessage,
  activityUrl,
  preferencesUrl,
  notificationId,
}) {
  if (!emailVerificationReady()) {
    throw new Error("Activity email is not configured.");
  }

  // The published template defines the styling; these are its exact keys.
  return sendResendEmail(
    {
      from: process.env.RESEND_FROM,
      to: [to],
      template: {
        id: "brutal-blog-activity-notification",
        variables: {
          username,
          activity_message: activityMessage,
          activity_url: activityUrl,
          preferences_url: preferencesUrl,
        },
      },
    },
    `activity-notification/${notificationId}`,
  );
}
