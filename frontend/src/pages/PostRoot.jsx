import { Outlet, useMatch } from "react-router";
import PostSideMenu from "../components/Post/PostSideMenu";

export default function PostRootPage() {
  const isFeed = useMatch("/post");

  return (
    <>
      {/* The explore drawer belongs to the feed, not individual posts. */}
      {isFeed ? <PostSideMenu /> : null}
      <Outlet />
    </>
  );
}
