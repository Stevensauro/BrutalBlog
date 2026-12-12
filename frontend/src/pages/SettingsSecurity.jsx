import { useMutation, useQuery } from "@tanstack/react-query";
import Card from "../components/Card";
import Modal from "../components/Modal";
import { api } from "../utils/axios-instance";
import { queryClient } from "../utils/http";
import { Link, useNavigate } from "react-router";
import { useState } from "react";
import { useDispatch } from "react-redux";
import { uiActions } from "../store/ui-slice";
import { authActions } from "../store/auth-slice";

export default function SettingsSecurityPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [isThereInput, setIsThereInput] = useState(false);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState("");

  // The current session is gone after either account deletion or sign-out.
  const finishSignedOut = () => {
    queryClient.clear();
    dispatch(uiActions.clearState());
    dispatch(authActions.clearCredentials());
    navigate("/post", { replace: true });
  };

  const {
    data: settings,
    isPending: isPendingQuery,
    isError: isErrorQuery,
    error: queryError,
  } = useQuery({
    queryKey: ["settings", "security"],

    queryFn: async () => {
      const response = await api.get(`/user/me/settings/security`);
      return response.data.settings;
    },
    retry: (count, error) =>
      error.response?.data?.code !== "REAUTH_REQUIRED" && count < 2,
  });

  const {
    mutate: changePasswordFormMutate,
    isPending: isPendingChangePasswordFormMutation,
    isError: isErrorChangePasswordFormMutation,
    error: changePasswordFormError,
    isSuccess: changedPasswordFormIsSuccess,
  } = useMutation({
    mutationFn: async (settings) => {
      const response = await api.patch(`/user/me/password`, settings);

      return response.data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["settings", "security"],
        }),
      ]);
    },
  });

  const {
    mutate: removeSessionMutate,
    isPending: isPendingRemoveSessionMutation,
    isError: isErrorRemoveSessionMutation,
    error: removeSessionError,
  } = useMutation({
    mutationFn: async ({ sessionId, allSessions }) => {
      let response;
      if (sessionId)
        response = await api.delete(`/user/me/session/${sessionId}`);

      if (allSessions) response = await api.post(`/auth/logoutAll`);

      return response.data;
    },
    onSuccess: async (response) => {
      // Update the header immediately, then refresh cached profile data.

      if (response.isCurrentSession) {
        finishSignedOut();
        return;
      }

      await queryClient.invalidateQueries({
        queryKey: ["settings", "security"],
      });
    },
  });

  const {
    mutate: deleteAccountMutate,
    isPending: isPendingDeleteAccount,
    isError: isErrorDeleteAccount,
    error: deleteAccountError,
    reset: resetDeleteAccount,
  } = useMutation({
    mutationFn: async () => {
      const response = await api.delete("/user/me");
      return response.data;
    },
    onSuccess: () => {
      setShowDeleteConfirmation(false);
      finishSignedOut();
    },
  });

  const closeDeleteConfirmation = () => {
    setShowDeleteConfirmation(false);
    setDeleteConfirmationText("");
    // Escape can close the native dialog while a request is pending. Keep the
    // mutation alive so its success handler can still finish signing out.
    if (!isPendingDeleteAccount) resetDeleteAccount();
  };

  const needsReauth =
    queryError?.response?.status === 403 &&
    queryError?.response?.data?.code === "REAUTH_REQUIRED";

  if (isPendingQuery) return <p>Checking security access...</p>;

  if (needsReauth) {
    return (
      <Card compactMobile /* your existing Card styling */>
        <p className="mb-6">Confirm your password to view security settings.</p>
        <Link
          className="mb-2 block bg-yellow border-main-border border-2 w-fit px-4 py-2 shadow-sharp-r1 uppercase font-extrabold tracking-tighter hover:bg-pink"
          to="?auth=reauth"
        >
          Reauthenticate
        </Link>
      </Card>
    );
  }

  if (isErrorQuery) return <p>Could not load security settings.</p>;

  const handleOnChange = (evt) => {
    setIsThereInput(true);
    return evt.key === "Enter" ? evt.preventDefault() : null;
  };

  const handleChangePasswordOnSubmit = (evt) => {
    evt.preventDefault();

    // FormData includes named form controls; chip arrays live in React state,
    // so add them explicitly to the request body before mutating.
    const form = evt.currentTarget;
    const formData = new FormData(form);

    const settings = Object.fromEntries(formData);

    changePasswordFormMutate(settings, {
      onSuccess: () => form.reset(),
    });
  };

  const handleDeleteSession = ({ sessionId, allSessions }) => {
    return sessionId
      ? removeSessionMutate({ sessionId })
      : removeSessionMutate({ allSessions });
  };

  console.log(isPendingRemoveSessionMutation);
  return (
    <div className="grid gap-y-8 mb-10">
      <Card
        compactMobile
        headerBgColor="black"
        heading={"change password"}
        bodyFont={"jetbrains"}
      >
        <form
          className="grid min-w-0 gap-y-8"
          onSubmit={handleChangePasswordOnSubmit}
          method="PATCH"
          action="/me/password"
        >
          <div className="flex flex-col flex-1">
            <label
              htmlFor="currentPassword"
              className="uppercase text-xs font-bold tracking-widest mb-1.5"
            >
              Current password
            </label>
            <input
              onChange={handleOnChange}
              placeholder="••••••••"
              type="password"
              name="currentPassword"
              id="currentPassword"
              autoCorrect={"false"}
              className="border-main-border min-w-0 w-full border-2 py-2 px-4 font-archivo text-xl text-black!"
            />
          </div>
          <div className="flex flex-col flex-1">
            <label
              htmlFor="newPassword"
              className="uppercase text-xs font-bold tracking-widest mb-1.5"
            >
              New password
            </label>
            <input
              onChange={handleOnChange}
              placeholder="••••••••"
              type="password"
              name="newPassword"
              id="newPassword"
              autoCorrect={"false"}
              className="border-main-border min-w-0 w-full border-2 py-2 px-4 font-archivo text-xl text-black!"
            />
          </div>
          <div className="flex flex-col flex-1">
            <label
              htmlFor="confirmNewPassword"
              className="uppercase text-xs font-bold tracking-widest mb-1.5"
            >
              confirm new password
            </label>
            <input
              onChange={handleOnChange}
              placeholder="••••••••"
              type="password"
              name="confirmNewPassword"
              id="confirmNewPassword"
              autoCorrect={"false"}
              className="border-main-border min-w-0 w-full border-2 py-2 px-4 font-archivo text-xl text-black!"
            />
          </div>

          {isErrorChangePasswordFormMutation && (
            <div role="alert" className="text-red-600">
              <p>
                {changePasswordFormError?.response?.data?.message ??
                  "Could not change your password."}
              </p>
              {changePasswordFormError?.response?.data?.errors?.map(
                ({ field, message }) => (
                  <p key={field}>{message}</p>
                ),
              )}
            </div>
          )}

          {changedPasswordFormIsSuccess && !isThereInput && (
            <div role="alert" className="text-green-600">
              <p>Password changed successfully!</p>
            </div>
          )}

          <button
            type="submit"
            disabled={isPendingChangePasswordFormMutation}
            className="font-archivo py-2 uppercase bg-yellow! font-extrabold border-main-border border-3 shadow-sharp-r1 hover:bg-black! hover:text-yellow!"
          >
            {isPendingChangePasswordFormMutation
              ? "updating..."
              : "update password"}
          </button>
        </form>
      </Card>

      <Card
        compactMobile
        headerBgColor="pink"
        headerTextColor="white"
        heading={"danger zone"}
        bodyFont={"archivo"}
      >
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col gap-4">
            {settings.sessions.map((session) => {
              const createdAt = new Date(session.createdAt);
              const expiresAt = new Date(session.expiresAt);

              const padding = "py-2 px-2";
              return (
                <li key={session._id} className="border-2">
                  {/* Stack dates on phones so neither date gets squeezed. */}
                  <div
                    className={`font-jetbrains text-white bg-black flex flex-col gap-1 border-b-2 sm:flex-row sm:justify-between sm:gap-0 ${padding}`}
                  >
                    <p>
                      Created on:
                      <span className="italic underline">
                        {createdAt.toDateString()}
                      </span>
                    </p>
                    <p>
                      Expires on:
                      <span className="italic underline">
                        {expiresAt.toDateString()}
                      </span>
                    </p>
                  </div>
                  <div className={`flex flex-col ${padding}`}>
                    <p className="break-words [overflow-wrap:anywhere]">{session.userAgent}</p>
                    <button
                      type="button"
                      onClick={() =>
                        handleDeleteSession({ sessionId: session._id })
                      }
                      disabled={isPendingRemoveSessionMutation}
                      className="w-fit self-end font-archivo p-2 uppercase bg-black! text-white! font-extrabold hover:bg-pink! disabled:cursor-wait disabled:opacity-50"
                    >
                      Remove session
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {isErrorRemoveSessionMutation && (
            <p role="alert" className="font-jetbrains text-sm text-red-600">
              {removeSessionError?.response?.data?.message ??
                "Could not update your sessions. Please try again."}
            </p>
          )}

          <div className="grid gap-4">
            <button
              disabled={isPendingRemoveSessionMutation}
              onClick={() => handleDeleteSession({ allSessions: true })}
              className="font-archivo w-full py-3 uppercase bg-none! font-extrabold border-main-border border-3 hover:bg-black! hover:text-white!"
            >
              {isPendingRemoveSessionMutation
                ? "logging out..."
                : "log out of all devices"}
            </button>
            <button
              type="button"
              onClick={() => setShowDeleteConfirmation(true)}
              disabled={isPendingDeleteAccount}
              className="font-archivo w-full py-3 uppercase bg-pink! text-white! font-extrabold hover:bg-black! "
            >
              delete account
            </button>
          </div>
        </div>
      </Card>

      {showDeleteConfirmation && (
        <Modal onClose={closeDeleteConfirmation} tailscaleMaxWidth="md">
          {/* Keep the confirmation visually consistent with the login modal. */}
          <div className="flex items-center justify-between gap-4 border-3 border-t-0 border-main-border bg-pink px-3 py-3 font-archivo-black text-xl uppercase text-modal-title sm:px-6 sm:py-5">
            <h2 id="delete-account-title">delete your account?</h2>
            <button
              type="button"
              onClick={closeDeleteConfirmation}
              disabled={isPendingDeleteAccount}
              aria-label="Close account deletion confirmation"
              className="hover:text-main-text disabled:opacity-50"
            >
              ✕
            </button>
          </div>

          <div className="grid gap-3 border-x-3 border-main-border px-3 py-3 font-archivo sm:gap-5 sm:px-6 sm:py-5">
            <p>
              This permanently deletes your account, posts, and sessions.
              Your comments on other people's posts will become deleted-comment
              placeholders so their replies remain visible.
            </p>
            <div className="grid gap-2">
              <label
                htmlFor="delete-account-confirmation"
                className="font-jetbrains text-sm font-bold uppercase"
              >
                Type DELETE to confirm
              </label>
              <input
                id="delete-account-confirmation"
                type="text"
                value={deleteConfirmationText}
                onChange={(event) => setDeleteConfirmationText(event.target.value)}
                disabled={isPendingDeleteAccount}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={6}
                className="w-full border-2 border-main-border bg-main px-3 py-2 font-jetbrains text-main-text focus-visible:outline-3 focus-visible:outline-yellow"
              />
            </div>

            {isErrorDeleteAccount && (
              <div role="alert" className="font-jetbrains text-sm text-red-600">
                <p>
                  {deleteAccountError?.response?.data?.message ??
                    "Could not delete your account. Please try again."}
                </p>
                {deleteAccountError?.response?.data?.code ===
                  "REAUTH_REQUIRED" && (
                  <button
                    type="button"
                    onClick={() => {
                      closeDeleteConfirmation();
                      navigate("?auth=reauth");
                    }}
                    className="mt-2 underline underline-offset-4 hover:text-main-text"
                  >
                    Reauthenticate
                  </button>
                )}
              </div>
            )}

            {/* Stack the confirmation actions on phones without changing desktop order. */}
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-end">
              <button
                type="button"
                onClick={closeDeleteConfirmation}
                disabled={isPendingDeleteAccount}
                className="border-2 border-main-border bg-main px-4 py-2 font-archivo font-extrabold uppercase hover:bg-yellow disabled:opacity-50"
              >
                keep account
              </button>
              <button
                type="button"
                onClick={() => deleteAccountMutate()}
                disabled={
                  deleteConfirmationText !== "DELETE" || isPendingDeleteAccount
                }
                className="border-2 border-main-border bg-pink px-4 py-2 font-archivo font-extrabold uppercase text-white shadow-sharp-r1 hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isPendingDeleteAccount ? "deleting..." : "delete permanently"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
