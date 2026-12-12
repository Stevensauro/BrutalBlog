import { useEffect, useRef } from "react";
import { Link, useSearchParams, useFetcher } from "react-router";

// Both auth forms stack Log in above Sign up on phones and keep the desktop row.
const authActionsLayout = "mt-4 flex flex-col gap-2 sm:mt-6 sm:flex-row sm:justify-between sm:gap-0";
const authActionStyle = "w-full px-3 py-2 uppercase font-extrabold tracking-tighter shadow-none max-sm:text-center sm:w-4/10 sm:px-4 sm:shadow-sharp-r1";

export default function AuthForm() {
  const fetcher = useFetcher();
  const resendFetcher = useFetcher();
  const loginEmailRef = useRef(null);

  const [params, setParams] = useSearchParams();

  const mode = params.get("auth");
  const isSubmiting = fetcher.state === "submitting";

  const data = fetcher.data?.mode === mode ? fetcher.data : null;

  const resendVerification = (email) => {
    if (!email) return;
    // A second fetcher keeps resend feedback separate from the login form.
    resendFetcher.submit(
      { email },
      {
        method: "POST",
        action: "/auth?mode=resend-verification",
      },
    );
  };

  useEffect(() => {
    if (!fetcher.data?.success || fetcher.data.verificationRequired) {
      return;
    }

    // ADDED: Preserve page, search, tag, sort, and the current pathname.
    const nextParams = new URLSearchParams(params);

    // ADDED: Removing this closes the modal rendered by RootLayout.
    nextParams.delete("auth");

    setParams(nextParams, {
      replace: true,
    });
  }, [fetcher.data, params, setParams]);

  const LoginForm = () => (
    <>
      <p>
        <span className="italic font-extrabold underline">Log in</span> and
        write what's on your mind!
      </p>
      <fetcher.Form
        method="POST"
        className="pt-4 sm:pt-8"
        action={`/auth?mode=${mode}`}
      >
        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-gray-700"
          ></label>
          <input
            key="login-email"
            ref={loginEmailRef}
            type="email"
            id="email"
            name="email"
            placeholder="Email address"
            className="block w-full px-3 py-2 border-3 border-main-border bg-white focus:outline-none focus:ring-pink focus:border-pink sm:text-sm"
            required
          />
        </div>

        <div className="mt-3 sm:mt-4">
          <label
            htmlFor="password"
            className="block text-sm font-medium"
          ></label>
          <input
            key="login-password"
            type="password"
            id="password"
            name="password"
            placeholder="Password"
            className="block w-full px-3 py-2 border-3 border-main-border bg-white focus:outline-none focus:ring-pink focus:border-pink sm:text-sm"
            required
          />
        </div>

        {data && (
          <p className="text-red-600 underline italic mt-3 sm:-mb-3">
            {data.message}
          </p>
        )}

        {data?.code === "EMAIL_NOT_VERIFIED" && (
          <button
            type="button"
            className="mt-5 underline font-bold"
            disabled={resendFetcher.state !== "idle"}
            onClick={() => resendVerification(loginEmailRef.current?.value)}
          >
            Resend verification email
          </button>
        )}
        {resendFetcher.data?.message && (
          <p className="mt-3" role="status">
            {resendFetcher.data.message}
          </p>
        )}

        <div className={authActionsLayout}>
          <button
            disabled={isSubmiting}
            className={authActionStyle}
          >
            {isSubmiting ? "logging in..." : "Log in"}
          </button>
          <Link
            to="?auth=signup"
            className={`${authActionStyle} ${isSubmiting && "pointer-none"}`}
          >
            Sign up
          </Link>
        </div>
      </fetcher.Form>
    </>
  );

  const ReauthForm = () => (
    <>
      <p>
        Confirm your{" "}
        <span className="italic font-extrabold underline">password</span> to
        continue to your security settings
      </p>
      <fetcher.Form
        method="POST"
        className="pt-4"
        action={`/auth?mode=${mode}`}
      >
        <div className="mt-4">
          <label
            htmlFor="password"
            className="block text-sm font-medium"
          ></label>
          <input
            key="reauth-password"
            type="password"
            id="password"
            name="password"
            placeholder="Password"
            className="block w-full px-3 py-2 border-3 border-main-border bg-white focus:outline-none focus:ring-pink focus:border-pink sm:text-sm"
            required
          />
        </div>

        {data && (
          <p className="text-red-600 underline italic mt-3 -mb-3">
            {data.message}
          </p>
        )}

        <div className="flex justify-end mt-6">
          <button
            disabled={isSubmiting}
            className="w-fit px-4 py-2 shadow-sharp-r1 uppercase font-extrabold tracking-tighter"
          >
            {isSubmiting ? "Reauthenticating..." : "Reauthenticate"}
          </button>
        </div>
      </fetcher.Form>
    </>
  );

  const SignupForm = () =>
    data?.verificationRequired ? (
      <div className="grid gap-3 py-2 sm:gap-5 sm:py-4">
        <p role="status">{data.message}</p>
        {/* A failed send should not tell the user to check an inbox. */}
        {data.success && (
          <p className="text-sm">
            Don't see the email? Check your spam or junk folder.
          </p>
        )}
        <button
          type="button"
          className="underline font-bold text-left"
          disabled={resendFetcher.state !== "idle"}
          onClick={() => resendVerification(data.email)}
        >
          Resend verification email
        </button>
        {resendFetcher.data?.message && (
          <p role="status">{resendFetcher.data.message}</p>
        )}
        <Link to="?auth=login" className="underline font-bold">
          Log in after verifying
        </Link>
      </div>
    ) : (
      <>
        <p>
          <span className="italic font-extrabold underline">Sign up</span> to
          write posts, leave comments, and follow authors you like.
        </p>
        <fetcher.Form
          action={`/auth?mode=${mode}`}
          method="POST"
          className="grid gap-y-3 pt-4 relative sm:gap-y-6 sm:pt-8"
        >
          <div>
            <label htmlFor="name"></label>
            <input
              key="signup-username"
              type="text"
              id="username"
              name="username"
              placeholder="Username"
              className="block w-full px-3 py-2 border-3 border-main-border bg-white focus:outline-none focus:ring-pink focus:border-pink sm:text-sm"
              required
            />
          </div>

          <div>
            <label htmlFor="email"></label>
            <input
              key="signup-email"
              type="email"
              id="email"
              name="email"
              placeholder="Email address"
              className="block w-full px-3 py-2 border-3 border-main-border bg-white focus:outline-none focus:ring-pink focus:border-pink sm:text-sm"
              required
            />
          </div>

          <div>
            <label htmlFor="password"></label>
            <input
              key="signup-password"
              type="password"
              id="password"
              name="password"
              placeholder="Password"
              className="block w-full px-3 py-2 border-3 border-main-border bg-white focus:outline-none focus:ring-pink focus:border-pink sm:text-sm"
              required
            />
          </div>
          {data && (
            <p className="text-red-600 underline italic sm:-mb-6.5 sm:-mt-2.5">
              {Object.hasOwn(data, "errors")
                ? Object.values(data.errors).map(({ message }) => message)
                : data.message}
            </p>
          )}
          <div className={authActionsLayout}>
            <Link
              to="?auth=login"
              className={`${authActionStyle} ${isSubmiting && "pointer-none"}`}
            >
              Log in
            </Link>
            <button className={authActionStyle}>
              {isSubmiting ? "Signing up..." : "Sign up"}
            </button>
          </div>
        </fetcher.Form>
      </>
    );

  return (
    <>
      {mode === "reauth"
        ? ReauthForm()
        : mode === "login"
          ? LoginForm()
          : SignupForm()}
    </>
  );
}
