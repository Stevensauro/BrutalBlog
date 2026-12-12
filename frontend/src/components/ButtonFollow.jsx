import { useMutation } from "@tanstack/react-query";
import { api } from "../utils/axios-instance";
import { queryClient } from "../utils/http";
import { useSearchParams } from "react-router";

// Feed and post-detail buttons save room on phones; desktop keeps the checkmark.
const postFollowingLabel = (
  <>
    <span className="sm:hidden">Following</span>
    <span className="hidden sm:inline">✓ Following</span>
  </>
);

export default function ButtonFollow({
  publicId,
  loggedInPublicId,
  followStatus,
  isCard,
  searchData,
  postId,
  postDetail = false,
}) {
  const [searchParams, setSearchParams] = useSearchParams();

  // One mutation chooses POST to follow/request or DELETE to unfollow/cancel.
  // isPending disables repeated clicks while that request is in flight.
  const { mutate, isPending } = useMutation({
    mutationFn: async ({ publicId, shouldFollow }) => {
      const url = `/user/${encodeURIComponent(publicId)}/follow`;

      if (shouldFollow) {
        return api.post(url);
      }

      return api.delete(url);
    },

    // Prefix invalidation refreshes affected profile and notification queries;
    // Promise.all waits for these independent cache operations together.
    onSuccess: async () => {
      // Refresh profile counts and isFollowing.

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["user", "profile", publicId],
        }),
        // Following or unfollowing changes the logged-in user's own count.
        queryClient.invalidateQueries({
          queryKey: ["user", "profile", loggedInPublicId],
        }),
        // Refresh the viewed user's followers.
        queryClient.invalidateQueries({
          queryKey: ["user", "profile", publicId, "followers"],
        }),
        // Refresh lists belonging to the logged-in user.
        queryClient.invalidateQueries({
          queryKey: ["user", "profile", loggedInPublicId, "following"],
        }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
        queryClient.invalidateQueries({
          queryKey: ["notifications", "requests"],
        }),
        // The post author card reads followStatus from this post's response.
        ...(postId
          ? [
              queryClient.invalidateQueries({
                queryKey: ["posts", postId],
              }),
            ]
          : []),
      ]);

      // The post list includes viewer/filter values in its query key, so
      // invalidate the matching list when a follow changes its relationship.
      if (searchData)
        await queryClient.invalidateQueries({
          queryKey: [
            "posts",
            {
              page: searchData.page,
              search: searchData.search,
              tag: searchData.tag,
              sort: searchData.sort,
              viewer: loggedInPublicId,
            },
          ],
        });
    },
  });

  const handleOnClick = ({ shouldFollow }) => {
    if (!loggedInPublicId) {
      // Preserve page/search filters while opening login in the URL.
      const nextSearchParams = new URLSearchParams(searchParams);

      // RootLayout reads ?auth=login and displays AuthPage over this page.
      nextSearchParams.set("auth", "login");

      setSearchParams(nextSearchParams);
      return;
    }

    if (shouldFollow) return mutate({ publicId, shouldFollow });
    return mutate({ publicId });
  };

  if (postDetail) {
    const isFollowing = followStatus === "accepted";
    const isRequested = followStatus === "pending";

    // Reuse the same follow mutation while keeping the post card's full-width style.
    return (
      <button
        type="button"
        onClick={() =>
          handleOnClick({ shouldFollow: !isFollowing && !isRequested })
        }
        disabled={isPending}
        aria-pressed={isFollowing}
        className={`flex-1 border-t-2 border-main-border p-3 font-archivo-black uppercase focus-visible:outline-3 focus-visible:outline-offset-2 disabled:opacity-50 ${
          isFollowing
            ? "bg-pink text-white"
            : "bg-yellow text-black hover:bg-pink hover:text-white"
        }`}
      >
        {isPending
          ? "loading..."
          : isFollowing
            ? postFollowingLabel
            : isRequested
              ? "Cancel request"
              : "+ Follow"}
      </button>
    );
  }

  return isCard ? (
    followStatus !== "pending" && followStatus !== "accepted" ? (
      <button
        onClick={() => handleOnClick({ shouldFollow: true })}
        disabled={isPending}
        className="uppercase border-yellow border-2 hover:bg-yellow hover:text-black py-2 px-6 "
      >
        {isPending ? "loading..." : "follow"}
      </button>
    ) : (
      <button
        onClick={handleOnClick}
        disabled={isPending}
        className={`uppercase 
          ${
            followStatus === "accepted"
              ? "bg-yellow text-black hover:bg-pink hover:text-white py-2.5 px-3"
              : "text-sm border-yellow border-2 hover:bg-yellow hover:text-black py-2 px-3"
          }`}
      >
        {isPending
          ? "loading..."
          : followStatus === "accepted"
            ? "✓ FOLLOWING"
            : "cancel request"}
      </button>
    )
  ) : followStatus !== "pending" && followStatus !== "accepted" ? (
    <button
      onClick={() => handleOnClick({ shouldFollow: true })}
      disabled={isPending}
      className="uppercase font-jetbrains text-sm border-main-border border hover:bg-yellow hover:text-black py-0.5 px-2"
    >
      {isPending ? "loading..." : "follow"}
    </button>
  ) : (
    <button
      onClick={handleOnClick}
      disabled={isPending}
      className={`uppercase font-jetbrains text-sm
            ${
              followStatus === "accepted"
                ? "bg-black hover:bg-pink text-yellow py-1 px-3"
                : "text-sm border-main-border border hover:bg-yellow hover:text-black py-0.5 px-2"
            }`}
    >
      {isPending
        ? "loading..."
        : followStatus === "accepted"
          ? postFollowingLabel
          : "cancel request"}
    </button>
  );
}
