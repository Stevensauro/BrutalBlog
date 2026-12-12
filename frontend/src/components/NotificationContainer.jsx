import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import { queryClient } from "../utils/http";
import { api } from "../utils/axios-instance";

import NotificationPanel from "./NotificationPanel";
import ExpandIcon from "./Icons/ExpandIcon";

const closeButtonClassName =
  "size-7 sm:size-9 border-2 border-main-border bg-main font-extrabold hover:bg-black hover:text-yellow";

export default function NotificationContainer({
  loggedInPublicId,
  notificationPopoverRef,
  isFullScreen,
}) {
  // The public ID scopes the cached count to this account. HeaderAuthNav uses
  // the same key, so both views can read the same TanStack Query cache entry.
  const {
    data: unreadCounts,
    isPending: unreadNotificationsQueryPending,
  } = useQuery({
    queryKey: ["notifications", "unreadCount", loggedInPublicId],
    queryFn: async () => {
      const response = await api.get("/user/me/notifications/unread-count");
      return response.data;
    },
    enabled: Boolean(loggedInPublicId),
    // Opening the panel need not trigger another mount-time request for a
    // count that the header is already observing.
    refetchOnMount: false,
  });
  const unreadNotifications = unreadCounts?.unread ?? 0;
  const unreadRequests = unreadCounts?.unreadRequests ?? 0;

  // Mark-all updates the server; invalidating the notifications prefix also
  // refreshes the unread-count and notification-list queries when active.
  const {
    mutate: mutateReadAllNotification,
    isPending: readAllNotificationsMutationPending,
  } = useMutation({
    mutationFn: async () => {
      const url = `/user/me/notifications/readAll`;
      return api.patch(url);
    },

    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["user", "profile", loggedInPublicId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["notifications"],
        }),
        queryClient.invalidateQueries({ queryKey: ["posts"] }),
      ]);
    },
  });

  // Ignore another click while the mark-all request is still pending.
  const handleReadAllNotificationsOnClick = () => {
    return !readAllNotificationsMutationPending && mutateReadAllNotification();
  };

  const handleCloseNotifications = () => {
    notificationPopoverRef.current?.togglePopover();
  };

  return !isFullScreen ? (
    <div id="notification-container" className="flex h-fit max-h-[75dvh] w-full min-w-0 flex-col overflow-hidden border-3 bg-main" autoFocus>
      <div className="relative flex shrink-0 flex-col items-center gap-1 bg-light-blue p-2 pb-1 text-center sm:flex-row sm:justify-between sm:gap-2 sm:p-4 sm:text-left">
        {/* Keep the mobile close control beside the heading, opposite expand. */}
        <button
          type="button"
          aria-label="Close notifications"
          className={`${closeButtonClassName} absolute left-2 top-2 sm:hidden`}
          onClick={handleCloseNotifications}
        >
          X
        </button>
        <div className="flex min-w-0 flex-col items-center px-8 sm:items-start sm:px-0">
          <span className="font-archivo-black text-xl uppercase sm:text-2xl">
            Notifications
          </span>
          <span className="font-jetbrains font-extralight tracking-tighter uppercase text-xs">
            {unreadNotificationsQueryPending
              ? "Checking notifications..."
              : unreadNotifications > 0
                ? `${unreadNotifications} unread notification${unreadNotifications === 1 ? "" : "s"}`
                : "you are all caught up"}
          </span>
        </div>
        {/* On mobile, keep mark-all below the heading and aligned right. */}
        <div className="flex w-full items-center justify-end gap-2 sm:w-auto sm:justify-start">
          <Link
            to="/notifications"
            aria-label="Open notification center"
            className="absolute right-2 top-2 size-7 border-2 border-main-border bg-main p-1 hover:bg-yellow sm:static"
          >
            <ExpandIcon />
          </Link>
          <button
            type="button"
            onClick={() => handleReadAllNotificationsOnClick()}
            disabled={
              readAllNotificationsMutationPending ||
              unreadNotificationsQueryPending ||
              unreadNotifications === 0
            }
            className="h-7 border-2 border-main-border bg-main px-2 py-1 font-jetbrains text-[0.65rem] font-bold uppercase hover:bg-yellow disabled:cursor-not-allowed disabled:opacity-50 sm:p-1"
          >
            mark all read
          </button>
          <button
            type="button"
            aria-label="Close notifications"
            className={`hidden ${closeButtonClassName} sm:block`}
            onClick={handleCloseNotifications}
          >
            X
          </button>
        </div>
      </div>
      <NotificationPanel
        loggedInPublicId={loggedInPublicId}
        unreadRequests={unreadRequests}
      />
    </div>
  ) : (
    <div className="mx-auto w-full max-w-5xl min-w-0 flex-1" autoFocus>
      <div className="flex flex-col items-center gap-3 py-4 text-center sm:flex-row sm:justify-between sm:text-left">
        <div className="flex min-w-0 flex-col items-center sm:items-start">
          <span className="break-words font-archivo-black text-2xl uppercase sm:text-6xl">
            Notification Center
          </span>
          <span className="mx-auto block w-34 border-b-7 border-light-blue sm:mx-0" />
        </div>
        {!unreadNotificationsQueryPending && unreadNotifications !== 0 && (
          <button
            type="button"
            onClick={() => handleReadAllNotificationsOnClick()}
            disabled={readAllNotificationsMutationPending}
            className="text-[0.65rem] uppercase font-jetbrains font-bold p-1 border-2 border-main-border hover:bg-yellow bg-main h-7 disabled:cursor-wait disabled:opacity-50"
          >
            mark all read
          </button>
        )}
      </div>
      <NotificationPanel
        loggedInPublicId={loggedInPublicId}
        unreadRequests={unreadRequests}
        isFullScreen
      />
    </div>
  );
}
