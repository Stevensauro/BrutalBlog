import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";

import { api } from "../utils/axios-instance";
import { queryClient } from "../utils/http";

import {
  makeBackgroundTailwindColor,
  renderNotificationTypeTag,
  timePassed,
} from "../utils/ui";

export default function NotificationPanel({
  loggedInPublicId,
  unreadRequests = 0,
  isFullScreen,
}) {
  // This local tab state controls which notification query is enabled.
  const [isActivity, setIsActivity] = useState(true);
  // Highlight unread requests even when reduced-motion settings stop the pulse.
  const requestButtonClassName = `flex-1 uppercase font-archivo-black text-xs px-2 py-2 sm:p-3 ${
    !isActivity
      ? "bg-pink text-white"
      : unreadRequests > 0
        ? "bg-yellow animate-pulse motion-reduce:animate-none"
        : "hover:bg-yellow"
  }`;

  // Each tab has a separate cache key; disabled queries do not fetch until
  // their tab becomes active (although previously cached data can remain).
  const {
    data: activityNotifications,
    isPending: activityNotificationsPending,
  } = useQuery({
    queryKey: ["notifications", "activity"],
    queryFn: async () => {
      const response = await api.get(`/user/me/notifications/activity`);

      return response.data.notifications;
    },
    enabled: isActivity,
  });

  const { data: requestNotifications, isPending: requestNotificationsPending } =
    useQuery({
      queryKey: ["notifications", "requests"],
      queryFn: async () => {
        const response = await api.get(`/user/me/notifications/requests`, {
          params: {
            page: 1,
            limit: 10,
          },
        });

        return response.data.notifications;
      },
      enabled: !isActivity,
    });

  // A mutation changes server state; onSuccess invalidates affected cached
  // profiles, notifications, and posts so active views can refetch.
  const {
    mutate: mutateFollowRequest,
    isPending: followRequestMutationPending,
  } = useMutation({
    mutationFn: async ({
      publicId,
      requestId,
      shouldFollow,
      shouldAccept,
      shouldDeny,
    }) => {
      // Accept/deny need the request ID; follow/unfollow need the user's public ID.
      const url = requestId
        ? `/user/follow-requests/${encodeURIComponent(requestId)}`
        : `/user/${encodeURIComponent(publicId)}/follow`;

      if (shouldFollow) {
        return api.post(url);
      }

      if (shouldAccept) {
        return api.patch(`${url}/accept`);
      }

      if (shouldDeny) {
        return api.patch(`${url}/deny`);
      }

      return api.delete(url);
    },

    onSuccess: async (_response, { publicId }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["user", "profile", publicId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["user", "profile", loggedInPublicId],
        }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({
          queryKey: ["notifications"],
        }),
        queryClient.invalidateQueries({ queryKey: ["posts"] }),
      ]);
    },
  });

  // Marking one notification read is separate from changing a follow request.
  const {
    mutate: mutateReadNotification,
    isPending: readNotificationsMutationPending,
  } = useMutation({
    mutationFn: async ({ notificationId }) => {
      const url = `/user/me/notifications/${encodeURIComponent(notificationId)}/read`;
      return api.patch(url);
    },

    onSuccess: async (_response, { publicId }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["user", "profile", publicId],
        }),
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

  const handleFollowOnClick = (obj) => {
    return mutateFollowRequest(obj);
  };

  const handleNotificationsOnClick = (obj) => {
    return !readNotificationsMutationPending && mutateReadNotification(obj);
  };

  // The same list renderer chooses a card/link based on each notification type.
  const renderNotifications = (arr) => {
    if (!arr || arr.length === 0)
      return (
        <li className="flex flex-1 flex-col p-2 sm:p-5">
          No follow request received yet
        </li>
      );

    const renderNotification = (notification, idx) => {
      const { type, actor, createdAt, follow, readAt, _id } = notification;
      const time = timePassed({ createdAt });

      switch (type) {
        case "follow_request": {
          if (!actor) return null;

          const { status: followStatus } = follow;

          return followStatus === "pending" ? (
            <li
              key={`${type + "-" + actor.publicId + "-" + idx}`}
              className="flex-1 not-last-of-type:border-b-2"
            >
              <Link
                to={`/profile/${actor.publicId}`}
                onClick={() =>
                  !readAt
                    ? handleNotificationsOnClick({
                        publicId: actor.publicId,
                        notificationId: _id,
                      })
                    : null
                }
                className={`flex min-w-0 flex-1 flex-col p-2 text-sm hover:bg-yellow sm:p-5 sm:text-base ${readAt === null && "bg-yellow-100"}`}
              >
                <div className="flex items-center">
                  <div
                    className={`${makeBackgroundTailwindColor(actor.settings.avatarColor)} size-12 shrink-0 flex justify-center items-center text-center border-3 border-black`}
                  >
                    {actor.avatar ? (
                      <img src="#" className="size-full"></img>
                    ) : (
                      <span className="uppercase text-white font-extrabold block text-2xl">
                        {actor.username[0]}
                      </span>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col break-words pl-3 sm:pl-4">
                    <div className="flex items-center">
                      {renderNotificationTypeTag({
                        type,
                        className: "font-bold mr-2 text-[0.6rem] px-1 py-0.5",
                      })}
                      <span className="text-xs font-jetbrains font-extralight text-gray contrast-10">
                        {time}
                      </span>
                    </div>
                    <span>
                      <b className="text-lg">{actor.username}</b> requested to
                      follow you
                    </span>
                  </div>
                </div>
                {/* Request actions take separate rows when the popover is narrow. */}
                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:gap-1">
                  <button
                    disabled={followRequestMutationPending}
                    className="w-full bg-black p-2 font-archivo font-extrabold uppercase text-yellow hover:bg-light-blue hover:text-black sm:w-auto sm:flex-1"
                    onClick={() =>
                      handleFollowOnClick({
                        publicId: actor.publicId,
                        requestId: follow._id,
                        shouldAccept: true,
                      })
                    }
                  >
                    Accept
                  </button>
                  <button
                    disabled={followRequestMutationPending}
                    className="w-full border-2 border-main-border bg-main p-2 font-archivo font-extrabold uppercase hover:bg-pink hover:text-white sm:w-auto sm:flex-1"
                    onClick={() =>
                      handleFollowOnClick({
                        publicId: actor.publicId,
                        requestId: follow._id,
                        shouldDeny: true,
                      })
                    }
                  >
                    Deny
                  </button>
                </div>
              </Link>
            </li>
          ) : (
            <li
              key={`${type + "-" + actor.publicId + "-" + idx}`}
              className="flex-1"
            >
              <Link
                to={`/profile/${actor.publicId}`}
                className={`flex min-w-0 flex-1 flex-col p-2 text-sm hover:bg-yellow sm:p-5 sm:text-base ${readAt === null && "bg-yellow-100"}`}
                onClick={() =>
                  !readAt
                    ? handleNotificationsOnClick({
                        publicId: actor.publicId,
                        notificationId: _id,
                      })
                    : null
                }
              >
                <div className="flex items-center pb-5">
                  <div
                    className={`${makeBackgroundTailwindColor(actor.settings.avatarColor)} size-12 shrink-0 flex justify-center items-center text-center border-3 border-black`}
                  >
                    {actor.avatar ? (
                      <img src="#" className="size-full"></img>
                    ) : (
                      <span className="uppercase text-white font-extrabold block text-2xl">
                        {actor.username[0]}
                      </span>
                    )}
                  </div>
                  <div className="relative flex min-w-0 flex-col break-words pl-3 sm:pl-4">
                    <div className="flex items-center">
                      {renderNotificationTypeTag({
                        type,
                        className: "font-bold mr-2 text-[0.6rem] px-1 py-0.5",
                      })}
                      <span className="text-xs font-jetbrains font-extralight text-gray contrast-10">
                        {time}
                      </span>
                    </div>
                    <span>
                      <b className="text-lg">{actor.username}</b> requested to
                      follow you
                    </span>
                    <span className="mt-2 font-jetbrains text-xs font-bold uppercase sm:absolute sm:top-14 sm:mt-0">
                      request {followStatus}
                    </span>
                  </div>
                </div>
              </Link>
            </li>
          );
        }

        case "new_comment": {
          if (!actor) return null;
          //console.log(notification);
          return (
            <li
              key={`${type + "-" + actor.publicId + "-" + idx}`}
              className="flex-1 not-last-of-type:border-b-2"
            >
              <Link
                to={`/post/${notification.comment.post._id}?comment=${notification.comment._id}`}
                className={`flex min-w-0 flex-1 flex-col p-2 text-sm hover:bg-yellow sm:p-5 sm:text-base ${readAt === null && "bg-yellow-100"}`}
                onClick={() =>
                  !readAt
                    ? handleNotificationsOnClick({
                        publicId: actor.publicId,
                        notificationId: _id,
                      })
                    : null
                }
              >
                <div className="flex items-start">
                  <div
                    className={`${makeBackgroundTailwindColor(actor.settings.avatarColor)} size-12 shrink-0 flex justify-center items-center text-center border-3 border-black`}
                  >
                    {actor.avatar ? (
                      <img src="#" className="size-full"></img>
                    ) : (
                      <span className="uppercase text-white font-extrabold block text-2xl">
                        {actor.username[0]}
                      </span>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col break-words pl-3 sm:pl-4">
                    <div className="flex items-center relative">
                      {renderNotificationTypeTag({
                        type,
                        className: "font-bold mr-2 text-[0.6rem] px-1 py-0.5",
                      })}
                      <span className="text-xs font-jetbrains font-extralight text-gray contrast-10">
                        {time}
                      </span>
                      {!readAt && (
                        <span className="relative flex ml-2 size-2">
                          <span
                            className={`
                            absolute inline-flex size-2 
                            bg-pink animate-ping opacity-75`}
                          />
                          <span className="relative h-full w-full bg-pink" />
                        </span>
                      )}
                    </div>
                    <span>
                      <b className="text-lg">{actor.username}</b> commented on
                      your post
                    </span>
                    <span className="text-md italic indent-3">
                      "{notification.comment.previewText}"
                    </span>
                  </div>
                </div>
              </Link>
            </li>
          );
        }

        case "comment_reply": {
          if (!actor) return null;
          //console.log(notification);
          return (
            <li
              key={`${type + "-" + actor.publicId + "-" + idx}`}
              className="flex-1 not-last-of-type:border-b-2"
            >
              <Link
                to={`/post/${notification.comment.post._id}?comment=${notification.comment._id}`}
                className={`flex min-w-0 flex-1 flex-col p-2 text-sm hover:bg-yellow sm:p-5 sm:text-base ${readAt === null && "bg-yellow-100"}`}
                onClick={() =>
                  !readAt
                    ? handleNotificationsOnClick({
                        publicId: actor.publicId,
                        notificationId: _id,
                      })
                    : null
                }
              >
                <div className="flex items-start">
                  <div
                    className={`${makeBackgroundTailwindColor(actor.settings.avatarColor)} size-12 shrink-0 flex justify-center items-center text-center border-3 border-black`}
                  >
                    {actor.avatar ? (
                      <img src="#" className="size-full"></img>
                    ) : (
                      <span className="uppercase text-white font-extrabold block text-2xl">
                        {actor.username[0]}
                      </span>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col break-words pl-3 sm:pl-4">
                    <div className="flex items-center relative">
                      {renderNotificationTypeTag({
                        type,
                        className: "font-bold mr-2 text-[0.6rem] px-1 py-0.5",
                      })}
                      <span className="text-xs font-jetbrains font-extralight text-gray contrast-10">
                        {time}
                      </span>
                      {!readAt && (
                        <span className="relative flex ml-2 size-2">
                          <span
                            className={`
                            absolute inline-flex size-2 
                            bg-pink animate-ping opacity-75`}
                          />
                          <span className="relative h-full w-full bg-pink" />
                        </span>
                      )}
                    </div>
                    <span>
                      <b className="text-lg">{actor.username}</b> replied to your comment
                    </span>
                    <span className="text-md italic indent-3">
                      "{notification.comment.previewText}"
                    </span>
                  </div>
                </div>
              </Link>
            </li>
          );
        }

        case "comment_like": {
          if (!actor) return null;
          return (
            <li
              key={`${type + "-" + actor.publicId + "-" + idx}`}
              className="flex-1 not-last-of-type:border-b-2"
            >
              <Link
                to={`/post/${notification.comment.post._id}?comment=${notification.comment._id}`}
                className={`flex min-w-0 flex-1 flex-col p-2 text-sm hover:bg-yellow sm:p-5 sm:text-base ${readAt === null && "bg-yellow-100"}`}
                onClick={() =>
                  !readAt
                    ? handleNotificationsOnClick({
                        publicId: actor.publicId,
                        notificationId: _id,
                      })
                    : null
                }
              >
                <div className="flex items-start">
                  <div
                    className={`${makeBackgroundTailwindColor(actor.settings.avatarColor)} size-12 shrink-0 flex justify-center items-center text-center border-3 border-black`}
                  >
                    {actor.avatar ? (
                      <img src="#" className="size-full"></img>
                    ) : (
                      <span className="uppercase text-white font-extrabold block text-2xl">
                        {actor.username[0]}
                      </span>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col break-words pl-3 sm:pl-4">
                    <div className="flex items-center relative">
                      {renderNotificationTypeTag({
                        type,
                        className: "font-bold mr-2 text-[0.6rem] px-1 py-0.5",
                      })}
                      <span className="text-xs font-jetbrains font-extralight text-gray contrast-10">
                        {time}
                      </span>
                      {!readAt && (
                        <span className="relative flex ml-2 size-2">
                          <span
                            className={`
                            absolute inline-flex size-2 
                            bg-pink animate-ping opacity-75`}
                          />
                          <span className="relative h-full w-full bg-pink" />
                        </span>
                      )}
                    </div>
                    <span>
                      <b className="text-lg">{actor.username}</b> liked your comment
                    </span>
                    <span className="text-md italic indent-3">
                      "{notification.comment.previewText}"
                    </span>
                  </div>
                </div>
              </Link>
            </li>
          );
        }

        case "mention": {
          if (!actor) return null;
          return (
            <li
              key={`${type + "-" + actor.publicId + "-" + idx}`}
              className="flex-1 not-last-of-type:border-b-2"
            >
              <Link
                to={`/post/${notification.comment.post._id}?comment=${notification.comment._id}`}
                className={`flex min-w-0 flex-1 flex-col p-2 text-sm hover:bg-yellow sm:p-5 sm:text-base ${readAt === null && "bg-yellow-100"}`}
                onClick={() =>
                  !readAt
                    ? handleNotificationsOnClick({
                        publicId: actor.publicId,
                        notificationId: _id,
                      })
                    : null
                }
              >
                <div className="flex items-start">
                  <div
                    className={`${makeBackgroundTailwindColor(actor.settings.avatarColor)} size-12 shrink-0 flex justify-center items-center text-center border-3 border-black`}
                  >
                    {actor.avatar ? (
                      <img src="#" className="size-full"></img>
                    ) : (
                      <span className="uppercase text-white font-extrabold block text-2xl">
                        {actor.username[0]}
                      </span>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col break-words pl-3 sm:pl-4">
                    <div className="flex items-center relative">
                      {renderNotificationTypeTag({
                        type,
                        className: "font-bold mr-2 text-[0.6rem] px-1 py-0.5",
                      })}
                      <span className="text-xs font-jetbrains font-extralight text-gray contrast-10">
                        {time}
                      </span>
                      {!readAt && (
                        <span className="relative flex ml-2 size-2">
                          <span
                            className={`
                            absolute inline-flex size-2 
                            bg-pink animate-ping opacity-75`}
                          />
                          <span className="relative h-full w-full bg-pink" />
                        </span>
                      )}
                    </div>
                    <span>
                      <b className="text-lg">{actor.username}</b> mentioned you in a comment
                    </span>
                    <span className="text-md italic indent-3">
                      "{notification.comment.previewText}"
                    </span>
                  </div>
                </div>
              </Link>
            </li>
          );
        }

        default: {
          if (!actor) return null;
          return (
            <li
              key={`${type + "-" + actor.publicId + "-" + idx}`}
              className="flex-1 not-last-of-type:border-b-2"
            >
              <Link
                to={`/profile/${actor.publicId}`}
                className={`flex min-w-0 flex-1 flex-col p-2 text-sm hover:bg-yellow sm:p-5 sm:text-base ${readAt === null && "bg-yellow-100"}`}
                onClick={() =>
                  !readAt
                    ? handleNotificationsOnClick({
                        publicId: actor.publicId,
                        notificationId: _id,
                      })
                    : null
                }
              >
                <div className="flex items-center">
                  <div
                    className={`${makeBackgroundTailwindColor(actor.settings.avatarColor)} size-12 shrink-0 flex justify-center items-center text-center border-3 border-black`}
                  >
                    {actor.avatar ? (
                      <img src="#" className="size-full"></img>
                    ) : (
                      <span className="uppercase text-white font-extrabold block text-2xl">
                        {actor.username[0]}
                      </span>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col break-words pl-3 sm:pl-4">
                    <div className="flex items-center relative">
                      {renderNotificationTypeTag({
                        type,
                        className: "font-bold mr-2 text-[0.6rem] px-1 py-0.5",
                      })}
                      <span className="text-xs font-jetbrains font-extralight text-gray contrast-10">
                        {time}
                      </span>
                      {!readAt && (
                        <span className="relative flex ml-2 size-2">
                          <span
                            className={`
                            absolute inline-flex size-2 
                            bg-pink animate-ping opacity-75`}
                          />
                          <span className="relative h-full w-full bg-pink" />
                        </span>
                      )}
                    </div>
                    {type === "started_following" ? (
                      <span>
                        You started following{" "}
                        <b className="text-lg">{actor.username}</b>
                      </span>
                    ) : (
                      <span>
                        <b className="text-lg">{actor.username}</b> started
                        following you
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            </li>
          );
        }
      }
    };

    const notifications = arr.map((notification, idx) => {
      const { type } = notification;
      if (type === "follow_request")
        return renderNotification(notification, idx);

      return renderNotification(notification, idx);
    });

    return notifications;
  };

  return isFullScreen ? (
    <div className="min-w-0">
      <div className="flex divide-main-border divide-x-2 border-y-3">
        <button
          onClick={() => setIsActivity(true)}
          className={` flex-1 uppercase font-archivo-black text-xs px-2 py-2 sm:p-3 ${isActivity ? "bg-pink text-white" : "hover:bg-yellow"}`}
        >
          activity
        </button>
        <button
          onClick={() => setIsActivity(false)}
          className={requestButtonClassName}
        >
          requests
        </button>
      </div>
      <ul className="flex min-w-0 flex-col">
        {isActivity &&
          activityNotificationsPending &&
          "Loading notifications..."}

        {!isActivity &&
          requestNotificationsPending &&
          "Loading notifications..."}

        {isActivity &&
          !activityNotificationsPending &&
          renderNotifications(activityNotifications)}

        {!isActivity &&
          !requestNotificationsPending &&
          renderNotifications(requestNotifications)}
      </ul>
    </div>
  ) : (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex divide-main-border divide-x-2 border-y-3">
        <button
          onClick={() => setIsActivity(true)}
          className={` flex-1 uppercase font-archivo-black text-xs px-2 py-2 sm:p-3 ${isActivity ? "bg-pink text-white" : "hover:bg-yellow"}`}
        >
          activity
        </button>
        <button
          onClick={() => setIsActivity(false)}
          className={requestButtonClassName}
        >
          requests
        </button>
      </div>
      <ul className="flex min-w-0 flex-col overflow-y-auto">
        {isActivity &&
          activityNotificationsPending &&
          "Loading notifications..."}

        {!isActivity &&
          requestNotificationsPending &&
          "Loading notifications..."}

        {isActivity &&
          !activityNotificationsPending &&
          renderNotifications(activityNotifications)}

        {!isActivity &&
          !requestNotificationsPending &&
          renderNotifications(requestNotifications)}
      </ul>
    </div>
  );
}
