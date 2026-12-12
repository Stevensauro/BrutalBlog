import { Link, useNavigate } from "react-router";
import { useDispatch, useSelector } from "react-redux";
import { useEffect, useRef, useState } from "react";

import {
  makeBackgroundTailwindColor,
  resetWindowOnClick,
} from "../../utils/ui";
import { logout } from "../../store/auth-actions";
import { uiActions } from "../../store/ui-slice";

import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../../utils/axios-instance";
import { queryClient } from "../../utils/http";

import NotificationBell from "../Icons/NotificationBell";
import NotificationContainer from "../NotificationContainer";

export default function HeaderAuthNav() {
  const dispatch = useDispatch();
  const notificationPopoverRef = useRef();
  const newPostPopoverRef = useRef(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const navigate = useNavigate();
  const token = useSelector((state) => state.auth.accessToken);
  const ui = useSelector((state) => state.ui);

  // Redux is local to this browser. Refresh the server's small UI snapshot
  // when this tab regains focus to pick up changes made elsewhere.
  const { data: freshUi } = useQuery({
    queryKey: ["user", "global", ui.publicId],
    queryFn: async () => {
      const response = await api.get("/user/me/global");
      return response.data.user;
    },
    enabled: Boolean(token && ui.publicId),
    refetchOnWindowFocus: "always",
  });

  useEffect(() => {
    // Ignore a response for an account that was logged out or replaced while
    // the request was in flight.
    if (token && freshUi?.publicId === ui.publicId) {
      dispatch(uiActions.setState(freshUi));
    }
  }, [dispatch, freshUi, token, ui.publicId]);

  const { mutate: createDraft, isPending: isCreatingDraft, error: createDraftError } = useMutation({
    mutationFn: async () => {
      const { data } = await api.post("/post/drafts");
      return data.draft;
    },
    onSuccess: (draft) => {
      queryClient.invalidateQueries({ queryKey: ["posts", "drafts"] });
      if (newPostPopoverRef.current?.matches(":popover-open")) {
        newPostPopoverRef.current.hidePopover();
      }
      navigate(`/post/drafts/${draft._id}/edit`);
    },
  });

  // The badge shares NotificationContainer's account-specific unread-count
  // query key. enabled prevents fetching when auth/user data is unavailable.
  const {
    data: unreadNotifications,
    isPending: unreadNotificationsQueryPending,
  } = useQuery({
    queryKey: ["notifications", "unreadCount", ui.publicId],
    queryFn: async () => {
      const response = await api.get(`/user/me/notifications/unread-count`);

      // Keep both counts in the shared cache; the panel also needs requests.
      return response.data;
    },
    enabled: Boolean(token && ui.publicId),
  });

  // Wait for the existing logout cleanup, then leave protected pages behind.
  const handleOnLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await dispatch(logout());
    } catch (error) {
      // The action still clears local auth in finally if the server request fails.
      console.error("Logout request failed:", error);
    } finally {
      setIsLoggingOut(false);
      navigate("/post?page=1", { replace: true });
    }
  };

  const GuestMenu = () => (
    <Link
      id="auth-button"
      to="?auth=login"
      className={`self-center font-archivo-black bg-login-btn transition-colors hover:bg-pink py-2 px-6 shadow-none sm:self-auto sm:shadow-sharp-r1`}
    >
      <span className="uppercase text-login font-extrabold tracking-tighter">
        log in / sign up
      </span>
    </Link>
  );

  const UserMenu = () => {
    const UserPopoverMenu = () => (
      <dialog
        id="user-popover"
        popover="auto"
        className="shadow-sharp-r1"
        onClick={(e) => e.currentTarget.togglePopover()}
        onKeyDown={(e) =>
          e.code === "Escape" ? e.currentTarget.togglePopover() : null
        }
      >
        <ul className="w-42 border-3 bg-main" autoFocus>
          <li>
            <Link
              onClick={resetWindowOnClick}
              id="profile-button"
              to={`/profile/${ui.publicId}`}
              className="block w-full px-4 py-2 text-center"
            >
              <span className="uppercase tracking-tight font-bold font-archivo-black">
                My profile
              </span>
            </Link>
          </li>
          <li>
            <Link
              to="/post/drafts"
              className="block w-full px-4 py-2 text-center"
            >
              <span className="uppercase tracking-tight font-bold font-archivo-black">
                Drafts
              </span>
            </Link>
          </li>
          <li>
            <Link
              id="settings-button"
              to="/settings/profile"
              className="block w-full px-4 py-2 text-center"
            >
              <span className="uppercase tracking-tight font-bold font-archivo-black">
                Settings
              </span>
            </Link>
          </li>
          <li>
            <button
              type="button"
              onClick={handleOnLogout}
              disabled={isLoggingOut}
              id="logout"
              className={`px-4 py-2 w-full hover:cursor-pointer disabled:cursor-wait disabled:opacity-50`}
            >
              <span className="uppercase tracking-tight font-bold font-archivo-black">
                {isLoggingOut ? "logging out..." : "log out"}
              </span>
            </button>
          </li>
        </ul>
      </dialog>
    );

    const NotificationPopoverMenu = () => {
      return (
        <dialog
          ref={notificationPopoverRef}
          id="notification-popover"
          popover="auto"
          className={`
            fixed
            inset-auto
            z-50
            m-0
            translate-y-4
            shadow-sharp-r1!
            w-[min(94vw,32rem)]!
            max-w-[94vw]
            [position-anchor:--notification-trigger]
            top-[anchor(bottom)]!
            right-[anchor(right)]!

          `}
          onKeyDown={(e) =>
            e.code === "Escape"
              ? notificationPopoverRef.current.togglePopover()
              : null
          }
        >
          <NotificationContainer
            loggedInPublicId={ui.publicId}
            notificationPopoverRef={notificationPopoverRef}
          />
        </dialog>
      );
    };

    return (
      <div
        id="header-nav"
        className="group relative flex w-full items-stretch justify-center gap-x-2 font-archivo sm:w-auto sm:justify-start sm:gap-x-4"
      >
        {/* New Post opens a choice between creating a draft and viewing drafts. */}
        <button
          type="button"
          id="auth-button"
          popoverTarget="new-post-popover"
          className="my-0 h-full px-3 py-2 sm:my-1 sm:px-6 sm:shadow-sharp-r1 [anchor-name:--new-post-trigger] group-has-[#new-post-popover:popover-open]:bg-black group-has-[#new-post-popover:popover-open]:text-yellow"
        >
          {/* Keep the compact label only while the header is stacked. */}
          <span className="uppercase font-extrabold tracking-tighter sm:hidden">+ NEW</span>
          <span className="hidden uppercase font-extrabold tracking-tighter sm:inline">+ NEW POST</span>
        </button>
        <div
          ref={newPostPopoverRef}
          id="new-post-popover"
          popover="auto"
          aria-labelledby="auth-button"
          className="fixed inset-auto m-0 translate-y-2 border-3 bg-main shadow-sharp-r1 [position-anchor:--new-post-trigger] top-[anchor(bottom)] left-[anchor(left)]"
        >
          <div className="flex min-w-48 flex-col font-archivo-black text-sm uppercase">
            <button
              type="button"
              onClick={() => createDraft()}
              disabled={isCreatingDraft}
              className="border-b-2 px-4 py-3 text-left hover:bg-yellow focus-visible:bg-yellow disabled:opacity-50"
            >
              {isCreatingDraft ? "Creating draft..." : "CREATE NEW POST"}
            </button>
            <Link
              to="/post/drafts"
              onClick={() => newPostPopoverRef.current?.hidePopover()}
              className="px-4 py-3 hover:bg-yellow focus-visible:bg-yellow"
            >
              Drafts
            </Link>
          </div>
          {createDraftError && (
            <p role="alert" className="border-t-2 px-4 py-2 font-jetbrains text-xs text-red-600">
              Could not create a draft.
            </p>
          )}
        </div>
        <button
          id="notification-button"
          popoverTarget="notification-popover"
          aria-label="Notifications"
          className={`
            relative
            self-center h-11 w-12 aspect-square px-2.5 py-2 grid place-items-center sm:shadow-sharp-r1 hover:bg-light-blue! [anchor-name:--notification-trigger]! 
            group-has-[#notification-popover:popover-open]:bg-black!
            group-has-[#notification-popover:popover-open]:fill-yellow
          `}
        >
          {!unreadNotificationsQueryPending && unreadNotifications?.unread >= 1 && (
            <span className="absolute -top-2 -right-3 text-xs font-extrabold bg-pink size-6 border-2 border-main-border flex justify-center items-center text-white">
              {unreadNotifications.unread}
            </span>
          )}
          <NotificationBell />
        </button>
        <button
          id="username-button"
          popoverTarget="user-popover"
          aria-label={`Open menu for @${ui.username}`}
          className="flex max-w-64 items-center gap-x-1 px-1.5 py-0.5 sm:gap-x-2.5 sm:px-4"
        >
          <div
            className={`${makeBackgroundTailwindColor(ui.avatarColor)} size-9 flex justify-center items-center text-center border-2 border-main-border`}
          >
            {ui.avatar ? (
              <img src={ui.avatar.url} alt="" className="size-full"></img>
            ) : (
              <span className="uppercase text-white font-extrabold block text-xl">
                {ui.username[0]}
              </span>
            )}
          </div>
          {/* The desktop username includes its own arrow; phones show one beside the avatar. */}
          <span aria-hidden="true" className="text-lg leading-none sm:hidden">▾</span>
          {/* Keep the accessible button name even when only the avatar fits. */}
          <span className="hidden text-md font-bold font-jetbrains tracking-tighter sm:inline">
            @{ui.username} ▾
          </span>
        </button>
        {UserPopoverMenu()}
        {NotificationPopoverMenu()}
      </div>
    );
  };

  return !token ? GuestMenu() : UserMenu();
}
