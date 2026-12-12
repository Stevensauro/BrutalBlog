import { useSelector } from "react-redux";
import { useEffect, useRef, useState } from "react";
import { useMutation, useInfiniteQuery, useQuery } from "@tanstack/react-query";

import CommentBox from "./CommentBox";
import { api } from "../../utils/axios-instance";
import { queryClient } from "../../utils/http";
import { Link, useSearchParams } from "react-router";

const CommentThread = ({
  comment,
  focusTargetRef,
  isFocused = false,
  focusedReply = null,
  replyToComment = null,
  handleOnPostComment,
  postId,
  activeReply,
  setActiveReply,
  pendingReply,
  isPostingComment,
  token,
  postOwnerPublicId,
}) => {
  const loadMoreRef = useRef(null);

  const pendingForThisThread =
    pendingReply?.parentComment === comment._id ? pendingReply : null;

  const [showReplies, setShowReplies] = useState(isFocused);

  const isThisThread = activeReply?.parentId === comment._id;
  const isReplyingParent = isThisThread && activeReply.target === null;
  const replyTarget = isThisThread ? activeReply.target : null;

  // Each root comment gets its own cached reply pages via the post/comment IDs
  // in queryKey. Page 1 is initial; fetchNextPage uses the next pageParam.
  // isPending means no data yet, isFetching covers any fetch, and
  // isFetchingNextPage specifically tracks loading another page.
  const {
    data: replyPages,
    isPending: isPendingReplies,
    isError: isErrorReplies,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: [
      "comments",
      postId,
      "comment",
      comment._id,
      "replies",
      "pages",
    ],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const response = await api.get(
        `/post/${postId}/comments/${encodeURIComponent(comment._id)}/replies`,
        { params: { page: pageParam } },
      );
      return response.data.replies;
    },
    getNextPageParam: (_lastPage, allPages) => {
      // Returning undefined makes hasNextPage false once the known reply count
      // has been loaded; otherwise the next page number is requested.
      const loaded = allPages.reduce((total, page) => total + page.length, 0);
      return loaded < comment.replyCount ? allPages.length + 1 : undefined;
    },
    // Keep unopened threads from requesting replies until they are shown.
    enabled: showReplies && comment.replyCount > 0,
  });

  // Focused replies may be shown before their normal page arrives. Map keys
  // deduplicate by ID while keeping their first (pinned) display position.
  const pagedReplies = replyPages?.pages.flat() ?? [];
  const pinnedReplies = isFocused
    ? [replyToComment, focusedReply].filter(Boolean)
    : [];

  const replies = [
    ...new Map(
      [...pinnedReplies, ...pagedReplies].map((reply) => [
        String(reply._id),
        reply,
      ]),
    ).values(),
  ];
  // This only toggles local UI state; the query above fetches when enabled.
  const handleShowReplies = () => setShowReplies((open) => !open);

  // One shared activeReply state means opening another editor closes this one.
  const handleReplying = ({
    cancel = false,
    toParent = false,
    target = null,
  } = {}) => {
    setActiveReply(
      cancel
        ? null
        : { parentId: comment._id, target: toParent ? null : target },
    );
  };

  // Observe the load-more sentinel only while another page can be fetched;
  // disconnect on cleanup so old observers cannot keep requesting pages.
  useEffect(() => {
    const target = loadMoreRef.current;
    if (
      !target ||
      !showReplies ||
      !hasNextPage ||
      isFetching ||
      isErrorReplies
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) fetchNextPage();
      },
      { rootMargin: "0px 0px 150px 0px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [showReplies, hasNextPage, isFetching, isErrorReplies, fetchNextPage]);

  return (
    <div
      ref={isFocused && !focusedReply ? focusTargetRef : null}
      id={isFocused ? `focused-${comment._id}` : comment._id}
      className="scroll-mt-[max(6rem,45svh)]"
    >
      <CommentBox
        isFocused={isFocused}
        author={comment.author}
        comment={comment}
        postOwnerPublicId={postOwnerPublicId}
        showReplies={showReplies}
        isReplying={isReplyingParent}
        handleReplying={handleReplying}
        handleShowReplies={handleShowReplies}
      />
      {/* Smaller phone indent keeps replies readable while preserving the thread line. */}
      <div className="ml-6 sm:ml-12">
        {pendingForThisThread && !pendingForThisThread.replyToComment && (
          <div className={`flex border-3`}>
            <div className="flex-1">
              <div className={`h-fit max-h-36 overflow-hidden px-3 py-2 sm:px-5 sm:py-3`}>
                <span>Posting reply...</span>
              </div>
            </div>
          </div>
        )}
        {showReplies && comment.replyCount > 0 && isPendingReplies && (
          <p role="status" className="border-3 bg-gray px-3 py-2 font-jetbrains text-sm sm:px-5">
            Loading replies...
          </p>
        )}
        {isReplyingParent && (
          <div className="relative">
            <span
              className={`absolute -left-6 top-0 h-1/2 border-l-3 border-b-3 pr-[22px] sm:-left-12 sm:pr-11.5`}
            ></span>
            <span
              className={`absolute -left-6 bottom-0 h-1/2 pr-[22px] sm:-left-12 sm:pr-11.5 ${!showReplies ? "" : "border-l-3"}`}
            ></span>
            {token.isAuthenticated && (
              <CommentBox
                loggedInUser
                isPostingComment={isPostingComment}
                replyingTo={comment.author}
                parentCommentId={comment._id}
                isReplying={isReplyingParent}
                handleReplying={handleReplying}
                handleOnPostComment={handleOnPostComment}
              />
            )}
          </div>
        )}
        {showReplies &&
          replies.length !== 0 &&
          replies.map((reply, idx) => (
            <div
              ref={
                isFocused && String(reply._id) === String(focusedReply?._id)
                  ? focusTargetRef
                  : null
              }
              id={isFocused ? `focused-${reply._id}` : reply._id}
              key={`reply-${reply._id}`}
              className="scroll-mt-24"
            >
              <div
                id={reply._id}
                className="relative scroll-mt-[max(6rem,45svh)]"
              >
                <span
                  className={`absolute -left-6 top-0 h-1/2 border-l-3 border-b-3 pr-[22px] sm:-left-12 sm:pr-11.5`}
                ></span>
                {replyTarget?._id === reply._id ? (
                  <span
                    className={`absolute -left-6 bottom-0 h-1/2 border-l-3 pr-[22px] sm:-left-12 sm:pr-11.5`}
                  ></span>
                ) : (
                  <span
                    className={`absolute -left-6 bottom-0 h-1/2 pr-[22px] sm:-left-12 sm:pr-11.5 ${replies.length - 1 === idx ? "" : "border-l-3"}`}
                  ></span>
                )}
                <CommentBox
                  isFocused={isFocused}
                  key={reply._id}
                  author={reply.author}
                  comment={reply}
                  postOwnerPublicId={postOwnerPublicId}
                  handleReplying={handleReplying}
                  isReply
                />
                {pendingForThisThread?.replyToComment === reply._id && (
                  <div role="status" className="border-3 bg-gray px-3 py-2 sm:px-5 sm:py-3">
                    Posting reply...
                  </div>
                )}
              </div>
              {replyTarget?._id === reply._id && (
                <div className="relative">
                  <span
                    className={`absolute -left-6 top-0 h-1/2 border-l-3 border-b-3 pr-[22px] sm:-left-12 sm:pr-11.5`}
                  ></span>
                  <span
                    className={`absolute -left-6 bottom-0 h-1/2 pr-[22px] sm:-left-12 sm:pr-11.5 ${!showReplies || replies.length - 1 === idx ? "" : "border-l-3"}`}
                  ></span>
                  <CommentBox
                    loggedInUser
                    isPostingComment={isPostingComment}
                    isReplying
                    replyingTo={reply.author}
                    parentCommentId={comment._id}
                    replyToCommentId={reply._id}
                    handleReplying={handleReplying}
                    handleOnPostComment={handleOnPostComment}
                  />
                </div>
              )}
            </div>
          ))}
        {showReplies && hasNextPage && (
          <button
            ref={loadMoreRef}
            type="button"
            onClick={() => fetchNextPage()}
            disabled={isFetching}
          >
            {isFetchingNextPage ? "Loading..." : ""}
          </button>
        )}
      </div>
    </div>
  );
};

function RenderComments({
  comments,
  pendingReply,
  isPostingComment,
  handleOnPostComment,
  postId,
  token,
  activeReply,
  setActiveReply,
  postOwnerPublicId,
}) {
  return comments.map((comment) => (
    <CommentThread
      key={comment._id}
      comment={comment}
      postId={postId}
      pendingReply={pendingReply}
      isPostingComment={isPostingComment}
      handleOnPostComment={handleOnPostComment}
      activeReply={activeReply}
      setActiveReply={setActiveReply}
      postOwnerPublicId={postOwnerPublicId}
      token={token}
    />
  ));
}

export default function CommentsContainer({ postId, postOwnerPublicId }) {
  const loadMoreRef = useRef(null);
  const focusedTargetRef = useRef(null);

  const [searchParams] = useSearchParams();

  const [activeReply, setActiveReply] = useState(null);

  const focusedCommentId = searchParams.get("comment"); // string, or null

  const token = useSelector((state) => state.auth);

  const COMMENTS_PAGE_SIZE = 5;

  // A notification link's ?comment= ID has its own cache entry; enabled
  // prevents a request when there is no focused comment in the URL.
  const {
    data: focusedComment,
    isPending: isPendingFocusedComments,
    isError: isErrorFocusedComments,
  } = useQuery({
    queryKey: ["comments", postId, "comment", focusedCommentId],
    queryFn: async () => {
      const response = await api.get(
        `/post/${postId}/comments/${focusedCommentId}`,
      );
      return response.data.comments;
    },
    enabled: Boolean(focusedCommentId),
  });

  // Infinite-query data is { pages, pageParams }; queryFn returns one page.
  // Page 1 is initial, while fetchNextPage uses getNextPageParam's result.
  // Returning undefined from getNextPageParam stops future page fetches.
  const {
    data: commentPages,
    isPending: isPendingComments,
    isError: isErrorComments,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["comments", postId, "comment", "pages"],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const response = await api.get(`/post/${postId}/comments`, {
        params: { page: pageParam, limit: COMMENTS_PAGE_SIZE },
      });
      return response.data.comments;
    },
    // A full page might have a next page; a short/empty page ends pagination.
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === COMMENTS_PAGE_SIZE ? allPages.length + 1 : undefined,
  });

  // Flatten cached pages so the existing comment list can render one array.
  const comments = commentPages?.pages.flat() ?? [];

  // A root comment and a reply use different API routes, but share one mutation.
  const {
    mutate,
    variables,
    isPending: isPendingMutation,
    isError: isErrorMutation,
  } = useMutation({
    mutationFn: async (data) => {
      const parentId = data?.comment?.parentComment;
      const url = parentId
        ? `/post/${postId}/comment/${parentId}/reply/new`
        : `/post/${postId}/comment/new`;
      const response = await api.post(url, data);
      return response;
    },

    // Prefix invalidation marks this post's comment and reply queries stale;
    // active matching queries are refetched by TanStack Query.
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["comments", postId],
      });
    },
  });

  const handleOnPostComment = ({ editor, parentId, replyId } = {}) => {
    // The same mutation posts root comments and replies; ignore repeat clicks.
    if (isPendingMutation || !editor || editor.isEmpty) return;

    // Preserve Tiptap's paragraph/mention nodes for backend storage and links.
    const body = editor.getJSON();

    mutate({
      comment: {
        body,
        parentComment: parentId || null,
        replyToComment: replyId || null,
      },
    });
  };

  // Fetch more root comments when the sentinel nears the viewport; cleanup
  // disconnects the observer when this component or its dependencies change.
  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || !hasNextPage || isFetching || isErrorComments) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) fetchNextPage();
      },
      { rootMargin: "0px 0px 150px 0px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasNextPage, isFetching, isErrorComments, fetchNextPage]);

  // After the focused query resolves and its target renders, scroll to it.
  useEffect(() => {
    if (
      !isPendingFocusedComments &&
      focusedComment &&
      focusedTargetRef.current
    ) {
      focusedTargetRef.current.scrollIntoView({
        block: "start",
      });
    }
  }, [focusedComment, isPendingFocusedComments, focusedTargetRef]);

  // Mutation variables are the submitted comment; show a placeholder while
  // that request is pending, before the refreshed comment query completes.
  const pendingReply = isPendingMutation ? variables?.comment : null;
  const pendingMainComment =
    isPendingMutation && variables?.comment?.parentComment == null;

  return (
    <div id="comments-container" className="border-t-3 mt-20 py-8">
      <div>
        <h2 className="font-archivo-black uppercase text-3xl mb-6">Comments</h2>
        {!token && <div>log in to leave a comment</div>}
      </div>

      <div className="flex flex-col gap-6 sm:gap-10">
        {!token.isAuthenticated && (
          <Link
            to="?auth=login"
            className="border-4 border-main-border border-dashed p-5 uppercase font-archivo-black opacity-50 hover:opacity-100 hover:border-solid hover:bg-yellow"
          >
            log in to leave a comment
          </Link>
        )}
        {focusedCommentId && isErrorFocusedComments && (
          <p role="alert" className="border-3 bg-gray px-3 py-2 font-jetbrains text-sm sm:px-5">
            Could not load the linked comment.
          </p>
        )}
        {!isPendingFocusedComments && !isErrorFocusedComments && focusedCommentId && focusedComment && (
          <div>
            <CommentThread
              focusTargetRef={focusedTargetRef}
              key={`focused-${focusedCommentId}`}
              comment={focusedComment.rootComment}
              focusedReply={focusedComment.focusedReply}
              replyToComment={focusedComment.replyToComment}
              isFocused
              postId={postId}
              token={token}
              pendingReply={pendingReply}
              isPostingComment={isPendingMutation}
              handleOnPostComment={handleOnPostComment}
              activeReply={activeReply}
              setActiveReply={setActiveReply}
              postOwnerPublicId={postOwnerPublicId}
            />
          </div>
        )}
        {token.isAuthenticated && (
          <CommentBox
            loggedInUser
            isPostingComment={isPendingMutation}
            handleOnPostComment={handleOnPostComment}
          />
        )}
        {isErrorMutation && (
          <p role="alert" className="border-3 bg-gray px-3 py-2 font-jetbrains text-sm sm:px-5">
            Could not post the comment. Please try again.
          </p>
        )}
        {pendingMainComment && (
          <div role="status" className="border-3 bg-gray px-3 py-2 sm:px-5 sm:py-3">
            Posting comment...
          </div>
        )}
        {!isPendingComments ? (
          comments.length !== 0 && (
            <>
              <RenderComments
                comments={comments}
                handleOnPostComment={handleOnPostComment}
                postId={postId}
                pendingReply={pendingReply}
                isPostingComment={isPendingMutation}
                token={token}
                activeReply={activeReply}
                setActiveReply={setActiveReply}
                postOwnerPublicId={postOwnerPublicId}
              />
              {hasNextPage && (
                <button
                  ref={loadMoreRef}
                  type="button"
                  onClick={() => fetchNextPage()}
                  disabled={isFetching}
                >
                  {isFetchingNextPage ? "Loading..." : ""}
                </button>
              )}
            </>
          )
        ) : (
          <div className={`flex border-3 shadow-sharp-r1`}>
            <div className="flex-1">
              <div
                className={`flex items-center bg-gray border-b-2 px-3 py-2 sm:px-5 sm:py-3`}
              ></div>
              <div className={`h-fit max-h-36 overflow-hidden px-3 py-2 sm:px-5 sm:py-3`}>
                <span>Fetching comments...</span>
              </div>
              <div
                className={`bg-gray flex border-t-2 justify-between items-center px-3 py-2 sm:px-5 sm:py-3`}
              ></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
