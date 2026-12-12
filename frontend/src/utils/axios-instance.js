import axios from "axios";
import store from "../store/index";
import { authActions } from "../store/auth-slice";

export const api = axios.create({
  baseURL: "/api",
  withCredentials: true, // Transmits cookies for /refresh endpoint
});

// Request Interceptor: Attach Access Token from Redux
api.interceptors.request.use((config) => {
  const token = store.getState().auth.accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response Interceptor: Handle 401 (Auto-Refresh) & 403 (Sudo Mode)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // 1. Check if the failed request was ALREADY an auth route
    const isAuthRoute =
      originalRequest.url?.includes("/auth/refresh") ||
      originalRequest.url?.includes("/auth/login") ||
      originalRequest.url?.includes("/auth/signup") ||
      originalRequest.url?.includes("/auth/reauth");

    // 2. Only attempt refresh if it's a 401 AND NOT an auth route AND not already retried
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !isAuthRoute
    ) {
      originalRequest._retry = true;

      try {
        const res = await axios.get(`/api/auth/refresh`, {
          withCredentials: true,
        });

        const newAccessToken = res.data.accessToken;

        // Store new token in Redux
        store.dispatch(
          authActions.setCredentials({ accessToken: newAccessToken }),
        );

        // Attach new token to failed request headers and retry
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        // Refresh cookie is expired or invalid: clear Redux state
        store.dispatch(authActions.clearCredentials());

        // DO NOT use window.location.href here!
        // Returning Promise.reject lets your route loaders / components handle the error cleanly
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  },
);
