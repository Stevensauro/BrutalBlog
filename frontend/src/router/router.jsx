import { createBrowserRouter, Navigate } from "react-router";

import {
  rootLoader,
  protectedLoader,
  authGuestLoader,
} from "../utils/auth-loader";

import RootLayout from "../pages/Root";
import { action as authAction } from "../pages/Auth";

import PostRootPage from "../pages/PostRoot";
import PostListPage, {loader as postListLoader} from "../pages/PostList";
import PostNewPage from "../pages/PostNew";
import PostDraftsPage from "../pages/PostDrafts";
import PostDetailPage from "../pages/PostDetailPage";

import SettingsRootPage, {
  loader as settingsRootLoader,
} from "../pages/SettingsRoot";
import SettingsProfilePage from "../pages/SettingsProfile";
import SettingsPrivacyPage from "../pages/SettingsPrivacy";
import SettingsSecurityPage from "../pages/SettingsSecurity";

import ProfileRootPage from "../pages/ProfileRoot";
import ProfilePage from "../pages/Profile";
import ErrorPage from "../pages/Error";
import NotificationsPage from "../pages/NotificationsPage";
import VerifyEmailPage from "../pages/VerifyEmail";

let router = createBrowserRouter([
  {
    path: "/",
    loader: rootLoader,
    ErrorBoundary: ErrorPage,
    Component: RootLayout,
    children: [
      // Public landing page for the emailed, single-use confirmation token.
      { path: "verify-email", Component: VerifyEmailPage },
      {
        path: "auth",
        action: authAction,
        loader: authGuestLoader,
        element: <Navigate to="/post" replace />,
      },
      {
        path: "post/user/new",
        loader: protectedLoader,
        Component: PostNewPage,
      },
      {
        path: "post/drafts",
        loader: protectedLoader,
        Component: PostDraftsPage,
      },
      {
        path: "post/drafts/:draftId/edit",
        loader: protectedLoader,
        Component: PostNewPage,
      },
      // Published posts reuse the editor but are saved through their own API route.
      {
        path: "post/:postId/edit",
        loader: protectedLoader,
        Component: PostNewPage,
      },
      {
        path: "post",
        Component: PostRootPage,
        children: [
          {
            index: true,
            Component: PostListPage,
            loader: postListLoader
          },
          { path: ":postId", Component: PostDetailPage },
          { path: "*", element: <Navigate to="/post" replace /> },
        ],
      },
      {
        path: "profile",
        children: [
          {
            index: true,
            Component: ProfileRootPage,
            loader: protectedLoader,
          },
          {
            path: ":publicId",
            Component: ProfilePage,
          },
          { path: "*", element: <Navigate to="/profile" replace /> },
        ],
      },
      {
        path: "settings",
        Component: SettingsRootPage,
        loader: settingsRootLoader,
        children: [
          {
            path: "profile",
            loader: protectedLoader,
            Component: SettingsProfilePage,
          },
          {
            path: "privacy",
            loader: protectedLoader,
            Component: SettingsPrivacyPage,
          },
          {
            path: "security",
            loader: protectedLoader,
            Component: SettingsSecurityPage,
          },
          { path: "*", element: <Navigate to="/profile" replace /> },
        ],
      },
      { path: "notifications", loader: protectedLoader, Component: NotificationsPage },
    ],
  },
  { path: "*", element: <Navigate to="/post?page=1" replace /> },
]);

export { router };
