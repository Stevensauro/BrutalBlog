import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { Link } from "react-router";

import { api } from "../utils/axios-instance";

import Card from "../components/Card";
import {
  makeBackgroundTailwindColor,
  renderArrayValues,
  resetWindowOnClick,
} from "../utils/ui";

export default function ProfilePage() {
  const { publicId } = useParams();
  const defaultPage = 1;

  // publicId in the key keeps profiles from sharing one cached result.
  // enabled delays the request until the route has an ID.
  const {
    data: user,
    isPending: isPendingUser,
    isError: isErrorUser,
    error: userError,
  } = useQuery({
    queryKey: ["user", "profile", publicId],
    queryFn: async () => {
      const response = await api.get(
        `/user/profile/${encodeURIComponent(publicId)}`,
      );

      return response.data.user;
    },
    enabled: Boolean(publicId),
    // A missing account will not appear on retry; keep retries for other failures.
    retry: (failureCount, error) =>
      error?.response?.status !== 404 && failureCount < 3,
  });

  // These dependent queries wait for the profile's canViewProfile result.
  // This avoids unnecessary requests; the backend must enforce privacy too.
  const { data: following, isPending: isPendingFollowing } = useQuery({
    queryKey: ["user", "profile", publicId, "following", { page: defaultPage }],
    queryFn: async () => {
      const response = await api.get(
        `/user/${encodeURIComponent(publicId)}/following`,
        {
          params: {
            page: 1,
            limit: 20,
          },
        },
      );

      return response.data?.users;
    },
    enabled: Boolean(publicId) && user?.canViewProfile === true,
  });

  // A separate key prevents followers from overwriting following in the cache.
  const { data: followers, isPending: isPendingFollowers } = useQuery({
    queryKey: ["user", "profile", publicId, "followers", { page: defaultPage }],
    queryFn: async () => {
      const response = await api.get(
        `/user/${encodeURIComponent(publicId)}/followers`,
        {
          params: {
            page: 1,
            limit: 20,
          },
        },
      );

      return response.data?.users;
    },
    enabled: Boolean(publicId) && user?.canViewProfile === true,
  });

  // Keep query errors on this page instead of rendering cards with no user.
  // The dependent following/followers queries stay disabled without a profile.
  if (isErrorUser) {
    const notFound = userError?.response?.status === 404;

    return (
      <div className="grid min-w-0 flex-1 gap-y-5 pb-6 sm:gap-y-8 sm:pb-8">
        <Card
          compactMobile
          heading={notFound ? "user not found" : "profile unavailable"}
          headerBgColor={notFound ? "pink" : "black"}
          headerTextColor="white"
          bodyFont="archivo"
        >
          <p>
            {notFound
              ? "This account does not exist or has been deleted."
              : "Could not load this profile. Please try again later."}
          </p>
          <Link to="/post" className="mt-4 inline-block font-bold underline">
            Back to posts
          </Link>
        </Card>
      </div>
    );
  }

  const renderUserCards = (usersArr) => (
    <ul className="flex min-w-0 flex-wrap items-start justify-start gap-2 sm:gap-6">
      {usersArr.map((currentUser) => (
        <li key={currentUser.publicId} className="max-w-full">
          <Link
            onClick={resetWindowOnClick}
            to={`/profile/${currentUser.publicId}`}
            className="flex max-w-full items-center border-2 bg-gray px-2 py-1.5 sm:px-4 sm:py-2"
          >
            {
              <div
                className={`${makeBackgroundTailwindColor(currentUser.avatarColor)} size-7 shrink-0 flex justify-center items-center text-center border-3 border-main-border`}
              >
                {currentUser.avatar ? (
                  <img src={currentUser.avatar.url} className="size-full"></img>
                ) : (
                  <span className="uppercase text-white font-extrabold block text-md">
                    {currentUser.name
                      ? currentUser.name[0]
                      : currentUser.username[0]}
                  </span>
                )}
              </div>
            }
            <span className="ml-2 min-w-0 break-all font-jetbrains font-bold">
              @{currentUser.username}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );

  const renderProfileCards = () => {
    // Keep profile sections compact on phones; other Card consumers are unchanged.
    return (
      <>
        {isPendingUser ? (
          <Card
            compactMobile
            headerBgColor={"black"}
            heading={"user"}
            isPending={isPendingUser}
          />
        ) : (
          <Card compactMobile headerBgColor={"black"} user={user} />
        )}

        {isPendingUser ? (
          <Card compactMobile isPending={isPendingUser} />
        ) : (
          <Card compactMobile bodyFont="archivo">
            {user.bio ? <p>{user.bio}</p> : <i>User has no bio set yet...</i>}
          </Card>
        )}

        {!isPendingUser && user.canViewProfile && (
          <>
            {isPendingFollowers ? (
              <Card
                compactMobile
                bodyFont="archivo"
                heading={"following"}
                headerTextColor="black"
                headerBgColor="light-blue"
                isPending={isPendingFollowing}
              />
            ) : (
              <Card
                compactMobile
                bodyFont="archivo"
                heading={"followers"}
                headerTextColor="black"
                headerBgColor="light-blue"
              >
                {followers.length ? (
                  renderUserCards(followers)
                ) : (
                  <i>No followers yet...</i>
                )}
              </Card>
            )}
          </>
        )}

        {!isPendingUser && user.canViewProfile && (
          <>
            {isPendingFollowing ? (
              <Card
                compactMobile
                bodyFont="archivo"
                heading={"following"}
                headerTextColor="black"
                headerBgColor="light-blue"
                isPending={isPendingFollowing}
              />
            ) : (
              <Card
                compactMobile
                bodyFont="archivo"
                heading={"following"}
                headerTextColor="black"
                headerBgColor="light-blue"
              >
                {following.length ? (
                  renderUserCards(following)
                ) : (
                  <i>Not following anyone yet...</i>
                )}
              </Card>
            )}
          </>
        )}

        {!isPendingUser && user?.hobbies && user.hobbies.length !== 0 && (
          <Card
            compactMobile
            bodyFont="archivo"
            heading={"hobbies"}
            headerTextColor="yellow"
            headerBgColor="black"
          >
            <div className="flex flex-col gap-4">
              <ul className="flex flex-wrap gap-3 ">
                {renderArrayValues(user.hobbies, null, "yellow")}
              </ul>
            </div>
          </Card>
        )}

        {!isPendingUser &&
          user?.favouriteTopics &&
          user.favouriteTopics.length !== 0 && (
            <Card
              compactMobile
              bodyFont="archivo"
              heading={"Favourite Topics"}
              headerTextColor="white"
              headerBgColor="pink"
            >
              <div className="flex flex-col gap-4">
                <ul className="flex flex-wrap gap-3 ">
                  {renderArrayValues(user.favouriteTopics, null, "pink")}
                </ul>
              </div>
            </Card>
          )}

        {isPendingUser ? (
          <Card
            compactMobile
            headerBgColor={"black"}
            bodyFont="archivo"
            heading={"posts"}
            headerTextColor="yellow"
            isPending={isPendingUser}
          ></Card>
        ) : (
          <Card
            compactMobile
            headerBgColor={"black"}
            bodyFont="archivo"
            heading={"posts"}
            headerTextColor="yellow"
            posts={user}
          ></Card>
        )}
      </>
    );
  };

  return <div className="grid min-w-0 flex-1 gap-y-5 pb-6 sm:gap-y-8 sm:pb-8">{renderProfileCards()}</div>;
}
