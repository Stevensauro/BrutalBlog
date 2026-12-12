import { useQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { Link, Navigate, useLocation, useParams } from "react-router";

import { api } from "../utils/axios-instance";

import PostMarkdownPreview from "../components/Post/PostMarkdownPreview";
import Card from "../components/Card";
import CommentsContainer from "../components/Comment/CommentsContainer";

export default function PostPage() {
  const { postId } = useParams();
  const { search, hash } = useLocation();
  const viewerPublicId = useSelector((state) => state.ui.publicId);

  const {
    data: post,
    isPending: isPendingPost,
    isError: isErrorPost,
  } = useQuery({
    queryKey: ["posts", postId],

    queryFn: async () => {
      const response = await api.get(`/post/${encodeURIComponent(postId)}`);
      return response.data.post;
    },
  });

  // This hides the button for other viewers; the API still enforces ownership.
  const isOwner = Boolean(viewerPublicId && viewerPublicId === post?.author?.publicId);

  // Canonicalize legacy links before mounting comments, keeping any focused-comment query or hash.
  if (post && postId !== post._id) {
    return <Navigate to={{ pathname: `/post/${post._id}`, search, hash }} replace />;
  }

  return (
    <div className="flex-1 min-w-0">
      {isPendingPost ? (
        "fetching..."
      ) : isErrorPost && !post ? (
        <p role="alert" className="font-jetbrains">Could not load this post.</p>
      ) : (
        <>
          <Card headerBgColor="gray" userPost={post.author} postId={postId} />
          <PostMarkdownPreview
            content={post.content}
            title={post.title}
            post={post}
            shareLink
            authorActions={isOwner ? (
              <Link
                to={`/post/${postId}/edit`}
                className="border-2 border-main-border bg-yellow px-3 py-2 font-archivo-black uppercase text-main-text hover:bg-pink hover:text-white focus-visible:outline-3 focus-visible:outline-offset-2 sm:shadow-sharp-r1"
              >
                Edit post
              </Link>
            ) : null}
          />
          {/* The owner ID is only for showing moderation controls; the API checks it again. */}
          {post && <CommentsContainer postId={postId} postOwnerPublicId={post.author?.publicId} />}
        </>
      )}
    </div>
  );
}
