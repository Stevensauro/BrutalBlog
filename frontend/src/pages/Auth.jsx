import { useSearchParams } from "react-router";

import { api } from "../utils/axios-instance";
import { queryClient } from "../utils/http";

import { authActions } from "../store/auth-slice";
import { uiActions } from "../store/ui-slice";
import store from "../store/index";

import Modal from "../components/Modal";
import AuthForm from "../components/AuthForm";

export default function AuthPage() {
  const [, setSearchParams] = useSearchParams();

  const handleOnClose = () => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("auth");
      return next;
    }, { replace: true });
  };

  // Reauthentication uses the same phone spacing as login and signup.
  const padding = "px-3 py-3 sm:px-6 sm:py-5";
  const borderHeader = "border-main-border border-3 border-t-0";
  const borderBody = "border-main-border border-3 border-y-0";

  return (
    <Modal onClose={handleOnClose} tailscaleMaxWidth="md" compactOnMobile>
      <div
        id="modal-header"
        className={`${padding} ${borderHeader} font-archivo-black uppercase flex justify-between text-xl font-bold bg-pink text-modal-title`}
      >
        <h1>join the conversation</h1>
        <button
          className="hover:text-main-text hover:cursor-pointer"
          onClick={handleOnClose}
        >
          ✕
        </button>
      </div>
      <div d="modal-body" className={`${padding} ${borderBody}`}>
        {<AuthForm />}
      </div>
    </Modal>
  );
}

export const action = async ({ request }) => {
  // React Router supplies the submitted request; mode selects the backend
  // endpoint while FormData supplies only fields present in this form.
  const searchParams = new URL(request.url).searchParams;
  const mode = searchParams.get("mode") || "login";

  if (!["login", "signup", "reauth", "resend-verification"].includes(mode)) {
    throw new Error("Unsupported mode.");
  }

  const data = await request.formData();

  let authData = mode === "resend-verification"
    ? { email: data.get("email") }
    : { password: data.get("password") };

  if (mode !== "reauth" && mode !== "resend-verification") {
    authData.email = data.get("email");

    if (mode === "signup") authData.username = data.get("username");
  }

  try {
    // The shared Axios instance sends login or signup to the API.
    const response = await api.post(`/auth/${mode}`, authData);
    const resData = response.data;

    // Keep the short-lived access token and basic UI user data in Redux memory.
    if (resData.accessToken && mode !== "reauth") {
      store.dispatch(uiActions.setState(resData.user));
      store.dispatch(
        authActions.setCredentials({ accessToken: resData.accessToken }),
      );
      /** This invalidates all queries and refetches all data 
      await queryClient.invalidateQueries({
        refetchType: "active",
      });
      */

      // Refresh only affected query families; active matches refetch, while
      // inactive matches stay stale until used again.
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["posts"],
        }),

        // Prefix invalidation updates profile/relationship views after login;
        // posts can also contain viewer-specific follow status.
        queryClient.invalidateQueries({
          queryKey: ["user", "profile"],
        }),
      ]);
    }

    if (mode === "reauth") {
      await Promise.all([
        // Prefix invalidation updates profile/relationship views after login;
        // posts can also contain viewer-specific follow status.
        queryClient.invalidateQueries({
          queryKey: ["settings", "security"],
        }),
      ]);
    }

    return {
      success: true,
      mode,
      message: resData.message,
      // Signup deliberately leaves the visitor signed out until confirmation.
      verificationRequired: Boolean(resData.verificationRequired),
      ...(mode === "signup" && { email: authData.email }),
    };
  } catch (error) {
    // Expected validation/auth errors become action data for the form to show.
    if (
      error.response?.status === 422 ||
      error.response?.status === 401 ||
      error.response?.status === 409 ||
      error.response?.status === 429 ||
      error.response?.status === 403 ||
      error.response?.status === 503
    ) {
      // Return response data so useActionData() can display form errors
      return {
        ...error.response.data,
        mode,
        // If delivery failed after account creation, the form can still offer resend.
        ...(mode === "signup" && error.response.data.verificationRequired && {
          email: authData.email,
        }),
      };
    }

    // eslint-disable-next-line preserve-caught-error
    throw new Error(
      error.response?.data?.message || "Could not authenticate user.",
    );
  }
};
