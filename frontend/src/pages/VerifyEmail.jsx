import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { api } from "../utils/axios-instance";

export default function VerifyEmailPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [token] = useState(() => searchParams.get("token"));
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");
  const [confirmationKind, setConfirmationKind] = useState(null);

  useEffect(() => {
    if (!searchParams.has("token")) return;
    // Keep the token in component memory, then remove it from the visible URL.
    const next = new URLSearchParams(searchParams);
    next.delete("token");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const confirmEmail = async () => {
    if (!token || status === "loading") return;
    setStatus("loading");
    try {
      // Confirmation is a POST triggered by the user, not by opening the link.
      // This prevents email-link scanners from consuming a one-use token.
      const response = await api.post("/auth/verify-email", { token });
      setMessage(response.data.message);
      setConfirmationKind(response.data.kind);
      setStatus("success");
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not verify this link. Please try again.");
      setStatus("error");
    }
  };

  return (
    <section className="w-full max-w-xl mx-auto border-3 border-main-border bg-white p-6 h-fit shadow-sharp-r1">
      <h1 className="font-archivo-black uppercase text-2xl">Confirm your email</h1>
      <p className="mt-4">
        {token
          ? "Confirm this address to finish signup or save your new login email."
          : "This link is missing its verification token. Request another email from your settings or the login form."}
      </p>
      {message && <p className="mt-4" role="status">{message}</p>}
      {status === "success" ? (
        <Link
          className="inline-block mt-6 underline font-bold"
          to={confirmationKind === "email-change" ? "/post" : "/post?auth=login"}
        >
          {confirmationKind === "email-change" ? "Continue to blog" : "Continue to login"}
        </Link>
      ) : (
        token && (
          <button
            type="button"
            onClick={confirmEmail}
            disabled={status === "loading"}
            className="mt-6 px-4 py-2 shadow-sharp-r1 uppercase font-extrabold tracking-tighter disabled:opacity-50"
          >
            {status === "loading" ? "Confirming..." : "Confirm email"}
          </button>
        )
      )}
    </section>
  );
}
