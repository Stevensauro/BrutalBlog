import { redirect } from "react-router";
import store from "../store";
import { api } from "./axios-instance";
import { authActions } from "../store/auth-slice";
import { uiActions } from "../store/ui-slice";

// ==========================================
// 1. Shared Helper: Checks cookie & refreshes
// ==========================================
export const attemptSilentRefresh = async () => {
  // If we ALREADY have a token in Redux memory, no need to refresh
  const existingToken = store.getState().auth.accessToken;
  if (existingToken) return existingToken;

  // Check if the public companion cookie exists in browser JS memory
  const hasSessionCookie = document.cookie
    .split("; ")
    .some((row) => row.startsWith("has_session=true"));

  // If missing, user is a guest — exit immediately without sending a request
  if (!hasSessionCookie) {
    return null;
  }

  try {
    const res = await api.get("/auth/refresh");
    const newToken = res.data.accessToken;
    const uiState = res.data.user;

    store.dispatch(authActions.setCredentials({ accessToken: newToken }));
    store.dispatch(uiActions.setState(uiState));

    return newToken;
  } catch {
    // Cookie was invalid/expired on server: clear Redux state
    store.dispatch(authActions.clearCredentials());
    return null;
  }
};

// ==========================================
// 2. Root Loader (Runs on app initialization / F5)
// ==========================================
export const rootLoader = async ({ pattern }) => {
  // Restores session silently on initial load if has_session cookie exists

  await attemptSilentRefresh();
  if (pattern === "/") return redirect("/post");
  return null;
};

// ==========================================
// 3. Protected Loader (For /profile, /post/new)
// ==========================================
export const protectedLoader = async () => {
  const token = await attemptSilentRefresh();

  // If attemptSilentRefresh returns null, user is not logged in
  if (!token) {
    return redirect(`/post?auth=login`);
  }

  return null;
};

// ==========================================
// 4. Guest-Only Loader (For /auth)
// ==========================================
export const authGuestLoader = async () => {
  const token = await attemptSilentRefresh();

  // If user already has a valid session, redirect away from /auth to home
  if (token) {
    return redirect("/post");
  }

  return null;
};
