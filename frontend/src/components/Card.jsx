import { useSelector } from "react-redux";
import { Link } from "react-router";

import { makeBackgroundTailwindColor } from "../utils/ui";

import PostMetaData from "./Post/PostMetaData";
import ButtonFollow from "./ButtonFollow";

export default function Card({
  heading,
  headerBgColor = "black",
  headerTextColor = "yellow",
  bodyFont = "jetbrains",
  bodyClass,
  compactMobile = false,
  user,
  userPost,
  postId,
  post,
  searchData,
  posts,
  isPending,
  children,
}) {
  const ui = useSelector((state) => state.ui);

  const setHeaderBgColor = () => {
    switch (headerBgColor) {
      case "light-blue":
        return "bg-light-blue";
      case "black":
        return "bg-black";
      case "gray":
        return "bg-gray";
      case "pink":
        return "bg-pink";

      default:
        throw new Error(
          "titleBgColor includes black, light-blue, dark-blue, green, yellow, purple, pink",
        );
    }
  };

  const setHeaderTextColor = () => {
    switch (headerTextColor) {
      case "yellow":
        return "text-yellow";
      case "black":
        return "text-black";
      case "white":
        return "text-white";

      default:
        throw new Error(
          "titleBgColor includes black, light-blue, dark-blue, green, yellow, purple, white",
        );
    }
  };

  const setBodyFont = () => {
    switch (bodyFont) {
      case "jetbrains":
        return "font-jetbrains";

      case "archivo":
        return "font-archivo";

      default:
        throw new Error("bodyFont includes jetbrains or archivo");
    }
  };

  // Profile and settings cards opt into tighter mobile spacing; other cards stay as-is.
  const padding = compactMobile
    ? "px-3 py-3 sm:px-6 sm:py-5"
    : "py-5 px-6";
  const tracking = "tracking-widest"

  const renderCardType = () => {
    if (isPending) {
      return (
        <div id="card" className="shadow-sharp-r1 border-3">
          {heading && (
            <div
              className={`${setHeaderBgColor()} ${setHeaderTextColor()} ${padding} ${tracking} font-jetbrains uppercase text-sm font-bold border-b-2`}
            >
              {heading}
            </div>
          )}
          <div id="card-body" className={`${setBodyFont()} ${padding}`}>
            Fetching data...
          </div>
        </div>
      );
    }

    if (user) {
      return (
        <div id="card-profile" className="shadow-sharp-r1 border-3">
          <div
            id="card-header"
            className={`${setHeaderBgColor()} ${setHeaderTextColor()} px-3 py-4 uppercase font-bold sm:px-6 sm:pt-9 sm:pb-8`}
          >
            {/* A profile stacks identity and actions on phones, but keeps its desktop row. */}
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:gap-0">
                <div
                  className={`${makeBackgroundTailwindColor(user.avatarColor)} size-20 shrink-0 flex justify-center items-center text-center border-3 border-yellow sm:size-24`}
                >
                  {user.avatar ? (
                    <img src={user.avatar.url} className="size-full"></img>
                  ) : (
                    <span className="uppercase text-white font-extrabold block text-5xl">
                      {user.username[0]}
                    </span>
                  )}
                </div>
                <div
                  className={`flex min-w-0 flex-col sm:ml-5 ${user.name ? "justify-end" : "justify-center!"}`}
                >
                  {user.name && (
                    <p className="break-words text-main text-2xl sm:text-3xl">{user.name}</p>
                  )}
                  <p
                    className={`${user.name ? "text-base text-white/80" : "text-xl text-white sm:text-3xl"} min-w-0 break-all font-jetbrains lowercase`}
                  >
                    @{user.username}
                  </p>
                </div>
              </div>
              {ui && ui?.publicId === user.publicId ? (
                <Link
                  className="border-yellow border-2 hover:bg-yellow hover:text-black py-2 px-6 "
                  to={"/settings/profile"}
                >
                  edit profile
                </Link>
              ) : (
                <ButtonFollow
                  followStatus={user.followStatus}
                  followsYou={user.followsYou}
                  publicId={user.publicId}
                  loggedInPublicId={ui.publicId}
                  isCard
                />
              )}
            </div>
          </div>
          <div id="card-body" className="flex justify-between">
            <div className={`${padding} border-r w-full flex flex-col`}>
              <span className="font-archivo-black text-2xl">
                {user.totalPosts}
              </span>
              <span className="font-jetbrains uppercase font-thin text-xs">
                posts
              </span>
            </div>
            <div className={`${padding} border-r w-full flex flex-col`}>
              {/* The API count includes all accepted follows, not just the first page. */}
              <span className="font-archivo-black text-2xl">
                {user.followingCount ?? 0}
              </span>
              <span className="font-jetbrains uppercase font-thin text-xs">
                following
              </span>
            </div>
          </div>
        </div>
      );
    }

    if (post) {
      return (
        <div id="card-profile" className="shadow-sharp-r1 border-3">
          <div
            id="card-header"
            className={`${setHeaderBgColor()} ${setHeaderTextColor()} px-3 sm:px-6 uppercase font-bold py-2! border-b-2`}
          >
            <div className="flex justify-between items-center">
              <div className="flex min-w-0 flex-1 items-center sm:flex-none">
                <Link
                  to={`/profile/${post.author.publicId}`}
                  className="flex min-w-0 group"
                >
                  <div
                    className={`${makeBackgroundTailwindColor(post.author.avatarColor)} size-12 shrink-0 flex justify-center items-center text-center border-3`}
                  >
                    {post.author.avatar ? (
                      <img src={post.author.avatar.url} className="size-full"></img>
                    ) : (
                      <span className="uppercase text-white font-extrabold block text-2xl">
                        {post.author.username[0]}
                      </span>
                    )}
                  </div>
                  {/* Keep the avatar and author closer together on phones. */}
                  <div className="ml-2 flex min-w-0 items-center sm:ml-5">
                    {/* Stack names on mobile so long names cannot widen the card. */}
                    <p className="flex min-w-0 flex-col items-start sm:flex-row sm:items-center">
                      {post.author.name && (
                        <span className="min-w-0 break-all text-lg decoration-2 group-hover:underline group-hover:underline-offset-4 sm:mr-3 sm:break-normal">
                          {post.author.name}
                        </span>
                      )}
                      <span
                        className={`min-w-0 break-all font-jetbrains lowercase decoration-2 sm:break-normal ${post.author.name ? "text-gray contrast-5 text-sm font-extralight" : "text-lg"} group-hover:underline group-hover:underline-offset-5`}
                      >
                        @{post.author.username}
                      </span>
                    </p>
                  </div>
                </Link>
              </div>
              <div className="flex shrink-0 justify-between items-center">
                {ui.publicId !== post.author.publicId && (
                  <ButtonFollow
                    publicId={post.author.publicId}
                    loggedInPublicId={ui.publicId}
                    followStatus={post.author.followStatus}
                    searchData={searchData}
                  />
                )}
              </div>
            </div>
          </div>
          <Link
            id="card-body"
            to={`/post/${post._id}`}
            className="flex flex-col gap-4 cursor-pointer group hover:bg-amber-100 px-3 py-3 sm:px-6 sm:py-5"
          >
            <PostMetaData post={post} isCard />
            <div>
              <h2 className="font-archivo-black text-2xl group-hover:underline underline-offset-2 decoration-3">
                {post.title}
              </h2>
              <p className="text-gray contrast-0 font-extralight">
                {post.excerpt}
              </p>
            </div>
          </Link>
        </div>
      );
    }

    if (posts) {
      const renderPost = () => {
        return posts.posts.map((post) => {
          return (
            <li
              className="border-b-2 border-main-border last:border-b-0"
              key={post._id}
            >
              <Link
                to={`/post/${post._id}`}
                className={`flex flex-col gap-2 cursor-pointer group hover:bg-amber-100 ${padding} py-3!`}
              >
                <PostMetaData post={post} isCard />
                <div>
                  <h2 className="font-archivo-black text-2xl group-hover:underline underline-offset-2 decoration-3">
                    {post.title}
                  </h2>
                  {/* The profile list gets the same excerpt as feed cards on phones. */}
                  {post.excerpt && (
                    <p className="mt-1 text-sm font-extralight text-gray contrast-20 sm:hidden">
                      {post.excerpt}
                    </p>
                  )}
                </div>
              </Link>
            </li>
          );
        });
      };

      return (
        <div id="card" className="shadow-sharp-r1 border-3">
          {heading && (
            <div
              className={`${setHeaderBgColor(headerBgColor)} ${setHeaderTextColor(headerTextColor)} ${padding} font-jetbrains uppercase text-sm font-bold border-main-border border-b-2 flex justify-between`}
            >
              <span>{heading}</span>
              <span>{posts.totalPosts}</span>
            </div>
          )}

          {posts.totalPosts >= 1 ? (
            <ul id="card-body">{renderPost()}</ul>
          ) : (
            <div id="card-body" className={`${setBodyFont()} ${padding}`}>
              <i>There's no post for this user yet</i>
            </div>
          )}
        </div>
      );
    }

    if (userPost) {
      return (
        <div id="card-profile" className="shadow-sharp-r1 border-3 -mt-1">
          <Link
            to={`/profile/${userPost.publicId}`}
            id="card-header"
            className={`${setHeaderBgColor()} ${setHeaderTextColor()} ${padding} py-5! uppercase font-bold pt-9 pb-8 hover:bg-yellow transition-colors duration-100 ease-in block`}
          >
            <div className="flex justify-between items-end">
              <div className="flex min-w-0 items-center">
                <div
                  className={`${makeBackgroundTailwindColor(userPost.settings.avatarColor)} size-12 shrink-0 flex justify-center items-center text-center border-3 border-black`}
                >
                  {userPost.avatar ? (
                    <img src={userPost.avatar.url} className="size-full object-cover"></img>
                  ) : (
                    <span className="uppercase text-white font-extrabold block text-2xl">
                      {userPost.username[0]}
                    </span>
                  )}
                </div>
                <div className="ml-5 flex min-w-0 flex-col justify-start">
                  <p className="text-black text-3xl">{userPost.name}</p>
                  <p className="font-jetbrains lowercase text-gray font-extralight contrast-5">
                    @{userPost.username}
                  </p>
                  {userPost.bio && (
                    <p className="font-jetbrains lowercase break-words text-black">{userPost.bio}</p>
                  )}
                </div>
              </div>
            </div>
          </Link>
          <div id="card-body" className="flex">
            {ui && ui?.publicId !== userPost.publicId && (
              <ButtonFollow
                publicId={userPost.publicId}
                loggedInPublicId={ui.publicId}
                followStatus={userPost.followStatus}
                postId={postId}
                postDetail
              />
            )}
          </div>
        </div>
      );
    }

    return (
      <div id="card" className="shadow-sharp-r1 border-3">
        {heading && (
          <div
            className={`${setHeaderBgColor()} ${setHeaderTextColor()} ${padding} font-jetbrains uppercase text-sm font-bold border-b-2`}
          >
            {heading}
          </div>
        )}
        <div
          id="card-body"
          className={`${setBodyFont()} ${padding} ${bodyClass}`}
        >
          {children}
        </div>
      </div>
    );
  };

  return renderCardType();
}
