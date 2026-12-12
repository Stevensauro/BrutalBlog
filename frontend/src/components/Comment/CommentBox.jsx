import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useSelector } from "react-redux";
import { useMutation } from "@tanstack/react-query";

import { makeBackgroundTailwindColor } from "../../utils/ui";
import { api } from "../../utils/axios-instance";
import { queryClient } from "../../utils/http";

import CommentEditor from "./CommentEditor";
import CommentBody from "./CommentBody";
import TrashIcon from "../Icons/TrashIcon";
import Modal from "../Modal";

// Keep the delete mutation with the control so all comment card variants share it.
function CommentDeleteButton({ postId, commentId, onDeleted }) {
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const titleId = `delete-comment-title-${commentId}`;
  const {
    mutate: deleteComment,
    isPending,
    isError,
    error,
    reset,
  } = useMutation({
    mutationFn: () => api.delete(`/post/${postId}/comments/${commentId}`),
    onSuccess: async () => {
      setShowDeleteConfirmation(false);
      onDeleted?.();
      // Refresh the comment thread and any activity linked to this comment.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["comments", postId] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
    },
  });

  const closeDeleteConfirmation = () => {
    if (!isPending) setShowDeleteConfirmation(false);
  };

  return (
    <div className="ml-auto flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={() => {
          reset();
          setShowDeleteConfirmation(true);
        }}
        disabled={isPending}
        aria-label="Delete comment"
        title="Delete comment"
        className="grid size-9 place-items-center border-2 border-main-border bg-main text-pink hover:bg-pink hover:text-white focus-visible:outline-3 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-50"
      >
        <span className="block size-5 [&>div]:size-full">
          <TrashIcon props={{ "aria-hidden": true }} />
        </span>
      </button>
      {showDeleteConfirmation && (
        <Modal onClose={closeDeleteConfirmation} labelledBy={titleId}>
          <section className="p-3 sm:p-5">
            <h2 id={titleId} className="font-archivo-black text-xl uppercase">
              Delete this comment?
            </h2>
            <p className="mt-3 font-jetbrains text-sm">
              The comment will be replaced with a deleted placeholder. Its replies will remain visible.
            </p>
            {isError && (
              <p role="alert" className="mt-3 font-jetbrains text-sm text-red-600">
                {error?.response?.data?.message ?? "Could not delete this comment."}
              </p>
            )}
            {/* Keep both actions reachable on narrow screens, as in the post-delete modal. */}
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={isPending}
                onClick={closeDeleteConfirmation}
                className="border-2 border-main-border bg-main px-3 py-2 font-archivo-black text-sm uppercase hover:bg-yellow focus-visible:outline-3 focus-visible:outline-offset-2"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => deleteComment()}
                className="border-2 border-main-border bg-pink px-3 py-2 font-archivo-black text-sm uppercase text-white hover:bg-black focus-visible:outline-3 focus-visible:outline-offset-2 disabled:opacity-50"
              >
                {isPending ? "Deleting..." : "Delete comment"}
              </button>
            </div>
          </section>
        </Modal>
      )}
    </div>
  );
}

export default function CommentBox({
  loggedInUser,
  isPostingComment,
  isFocused,
  isReply,
  isReplying,
  author,
  comment,
  showReplies,
  handleReplying,
  handleShowReplies,
  handleOnPostComment,
  replyingTo,
  parentCommentId,
  replyToCommentId,
  postOwnerPublicId,
}) {
  const { postId } = useParams();

  // The backend route toggles one comment like; mutation pending state belongs
  // to this CommentBox instance, so its button can reflect the request.
  const {
    mutate,
    isPending: isPendingMutation,
  } = useMutation({
    mutationFn: async (commentId) => {
      const url = `/post/${postId}/comment/${commentId}/like`;
      const response = await api.post(url);
      return response;
    },

    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["comments", postId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["notifications"],
        }),
      ]);
    },
  });

  const ui = useSelector((state) => state.ui);
  const token = useSelector((state) => state.auth);

  // The ref exposes the Tiptap editor so the Post Reply button can read JSON.
  const localEditorRef = useRef(null);
  const navigate = useNavigate();
  const [characterCount, setCharacterCount] = useState(0);

  // Keep the same card structure while giving phone screens more text space.
  const commentPadding = "px-3 py-2 sm:px-5 sm:py-3";
  const actionButtonSize =
    "min-h-9 px-2 py-1 text-xs sm:min-h-0 sm:px-3 sm:text-sm";
  // Shadowless phone controls keep dense threads calm; sm restores their depth.

  // Initial Tiptap document for a reply: mention the person being answered.
  // attrs.id is their stable publicId; label is the visible username.
  const replyContent = replyingTo && {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "mention",
            attrs: {
              id: String(replyingTo.publicId),
              label: replyingTo.username,
            },
          },
          { type: "text", text: " " },
        ],
      },
    ],
  };

  const handleOnLike = (commentId) => {
    // Guests go to login; authenticated users trigger the like mutation.
    if (token.isAuthenticated) return mutate(commentId);

    navigate("?auth=login");
  };

  // Visibility is only a UI convenience; the delete route checks ownership.
  const canDeleteComment = Boolean(
    comment &&
      author &&
      token.isAuthenticated &&
      ui.publicId &&
      (ui.publicId === author.publicId || ui.publicId === postOwnerPublicId),
  );
  const deleteControl = canDeleteComment ? (
    <CommentDeleteButton
      postId={postId}
      commentId={comment._id}
      onDeleted={() => handleReplying?.({ cancel: true })}
    />
  ) : null;

  // Redacted comments keep their ID so other people's replies remain threaded.
  // They have no author profile and cannot be liked or replied to directly.
  if (!loggedInUser && !author) {
    return (
      <div
        className={`border-3 border-main-border ${isReply ? "border-t-0" : "shadow-none sm:shadow-sharp-r1"} ${isFocused ? "bg-yellow" : "bg-gray"}`}
      >
        <div className={`border-b-2 border-main-border ${commentPadding}`}>
          <p className="font-archivo font-extrabold uppercase">Deleted comment</p>
        </div>
        <div className={`${commentPadding} font-jetbrains text-sm sm:text-base`}>
          <CommentBody body={comment.body} />
        </div>
        {!isReply && comment.replyCount > 0 && (
          <div className={`border-t-2 border-main-border ${commentPadding}`}>
            <button
              type="button"
              onClick={handleShowReplies}
              className={`min-h-9 border-2 border-main-border bg-main px-2 py-1 font-jetbrains text-xs font-extrabold uppercase shadow-none hover:bg-yellow sm:min-h-0 sm:px-3 sm:text-sm sm:shadow-sharp-r1`}
            >
              show replies · {comment.replyCount}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      {loggedInUser ? (
        isReplying ? (
          <div className="flex border-3 border-t-0 bg-light-blue px-2 sm:px-4">
            <div className="flex-1">
              <div className={`flex items-center border-b-2 py-2 sm:py-3`}>
                <div className="flex group">
                  <span className="uppercase font-jetbrains text-sm font-extrabold">
                    <a href={`#${replyToCommentId}`}>
                      ↳ In reply to @{replyingTo.username}
                    </a>
                  </span>
                </div>
              </div>
              <CommentEditor
                className={"border-x-2"}
                ref={localEditorRef}
                setCharacterCount={setCharacterCount}
                replyContent={replyContent}
              />
              <div className={`flex items-center justify-end border-t-2 py-2 sm:py-3`}>
                <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-5">
                  <output
                    aria-label="Comment character count"
                    className="font-jetbrains text-sm sm:text-xl"
                  >
                    {characterCount}/{2000}
                  </output>
                  <button
                    onClick={() =>
                      token.isAuthenticated
                        ? handleReplying({ cancel: true, toParent: true })
                        : navigate("?auth=login")
                    }
                    className={`
                    uppercase bg-main font-bold border-2 px-2 py-1
                    text-xs border-main-border sm:px-3 sm:text-sm
                    hover:bg-gray
                  `}
                  >
                    cancel
                  </button>
                  <button
                    onClick={() => (
                      handleOnPostComment({
                        editor: localEditorRef.current,
                        parentId: parentCommentId,
                        replyId: replyToCommentId,
                      }),
                      handleReplying({ cancel: true, toParent: true })
                    )}
                    className={`
                    uppercase bg-pink text-white border-2 px-2 py-1
                    text-xs border-main-border shadow-none sm:px-3 sm:text-sm sm:shadow-sharp-r1
                    hover:bg-black
                    disabled:opacity-70 disabled:cursor-not-allowed! disabled:hover:bg-zinc-800
                  `}
                    disabled={characterCount === 0 || isPostingComment}
                  >
                    <span className="sm:hidden">post</span>
                    <span className="hidden sm:inline">post reply</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex border-3 shadow-none sm:shadow-sharp-r1">
            <div className="flex-1">
              <div
                className={`flex items-center bg-gray border-b-2 ${commentPadding}`}
              >
                <div className="flex group">
                  <div
                    className={`${makeBackgroundTailwindColor(ui.avatarColor)} size-8 flex justify-center items-center text-center border-3`}
                  >
                    {ui.avatar ? (
                      <img src={ui.avatar.url} className="size-full"></img>
                    ) : (
                      <span className="uppercase text-white font-extrabold block text-xs">
                        {ui.username[0]}
                      </span>
                    )}
                  </div>
                  <div className="ml-2 flex items-center sm:ml-5">
                    <p className="flex items-center">
                      <span
                        className={`uppercase font-extrabold font-jetbrains decoration-2 text-sm sm:text-lg 
                        group-hover:underline group-hover:underline-offset-5`}
                      >
                        you
                      </span>
                    </p>
                  </div>
                </div>
              </div>
              <CommentEditor
                ref={localEditorRef}
                setCharacterCount={setCharacterCount}
              />
              {/* On phones, the hint/count share a row and Post sits below. */}
              <div
                className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t-2 bg-gray ${commentPadding} sm:flex sm:gap-0`}
              >
                <span className="min-w-0 font-jetbrains text-xs uppercase contrast-5 sm:text-sm">
                  <span className="sm:hidden">type @username...</span>
                  <span className="hidden sm:inline">type @username to mention someone</span>
                </span>
                <output
                  aria-label="Comment character count"
                  className="justify-self-end font-jetbrains text-xs sm:ml-auto sm:mr-3 sm:text-xl"
                >
                  {characterCount}/{2000}
                </output>
                <button
                  onClick={() =>
                    handleOnPostComment({
                      editor: localEditorRef.current,
                      parentId: parentCommentId,
                    })
                  }
                  className="col-span-2 w-full border-2 border-main-border bg-pink px-3 py-1.5 text-sm text-white uppercase disabled:cursor-not-allowed! disabled:opacity-50 disabled:hover:bg-zinc-800 sm:col-auto sm:w-auto sm:px-5 sm:py-2 sm:text-base"
                  disabled={characterCount === 0 || isPostingComment}
                >
                  <span className="sm:hidden">post</span>
                  <span className="hidden sm:inline">post comment</span>
                </button>
              </div>
            </div>
          </div>
        )
      ) : isReply ? (
        <div className="flex border-3 border-t-0 ">
          <div className={`flex-1 ${isFocused ? "bg-yellow" : ""}`}>
            <div
              className={`flex items-center ${isFocused ? "" : "bg-gray border-b-2"}  ${commentPadding}`}
            >
              <Link to={`/profile/${author.publicId}`} className="flex group">
                <div
                  className={`${makeBackgroundTailwindColor(author.settings.avatarColor)} size-8 flex justify-center items-center text-center border-3`}
                >
                  {author.avatar ? (
                    <img src={author.avatar.url} className="size-full"></img>
                  ) : (
                    <span className="uppercase text-white font-extrabold block text-xs">
                      {author.username[0]}
                    </span>
                  )}
                </div>
                <div className="ml-2 flex items-center sm:ml-5">
                  <p className="flex items-center">
                    {author.name && (
                      <span className="mr-2 text-sm decoration-2 group-hover:underline group-hover:underline-offset-4 sm:mr-3 sm:text-lg">
                        {author.name}
                      </span>
                    )}
                    <span
                      className={`font-jetbrains lowercase decoration-2 ${author.name ? "text-gray contrast-5 text-xs font-extralight sm:text-sm" : "text-sm sm:text-lg"} group-hover:underline group-hover:underline-offset-5`}
                    >
                      {ui.username === author.username
                        ? "You"
                        : `@${author.username}`}
                    </span>
                  </p>
                </div>
              </Link>
              {deleteControl}
            </div>
            <div
              className={`
              ${isFocused ? "bg-main mx-2 border-3 sm:mx-6" : ""}
              ${commentPadding} h-fit max-h-36 overflow-hidden text-sm sm:text-base`}
            >
              <CommentBody
                body={comment.body}
                replyToCommentId={
                  comment.replyToComment ?? comment.parentComment
                }
              />
            </div>
            <div
              className={`${isFocused ? "" : "bg-gray border-t-2"} flex items-center justify-end gap-2 sm:gap-4 ${commentPadding}`}
            >
              <button
                disabled={isPendingMutation}
                onClick={() => handleOnLike(comment._id)}
                className={`bg-gray
                    font-jetbrains font-extrabold uppercase border-2 border-main-border shadow-none sm:shadow-sharp-r1 ${actionButtonSize} flex-1 sm:flex-none
                    ${comment.viewerHasLiked ? "bg-pink text-white" : "hover:bg-yellow"}  
                  `}
              >
                {isPendingMutation
                  ? "..."
                  : comment.viewerHasLiked
                    ? `liked · ${comment.likeCount}`
                    : `+ like · ${comment.likeCount}`}
              </button>
              <button
                onClick={() =>
                  token.isAuthenticated
                    ? handleReplying({
                        cancel: false,
                        toParent: false,
                        target: comment,
                      })
                    : navigate("?auth=login")
                }
                className={`flex-1 border-2 border-main-border bg-gray font-jetbrains font-extrabold uppercase shadow-none hover:bg-yellow sm:flex-none sm:shadow-sharp-r1 ${actionButtonSize}`}
              >
                ↳ REPLY
              </button>
            </div>
          </div>
        </div>
      ) : isFocused ? (
        <div
          className={`flex border-3 bg-yellow ${showReplies || isReplying ? "" : "shadow-none sm:shadow-sharp-r1"}`}
        >
          <div className="flex-1">
            <div className={`flex items-center  ${commentPadding}`}>
              <Link to={`/profile/${author.publicId}`} className="flex group">
                <div
                  className={`${makeBackgroundTailwindColor(author.settings.avatarColor)} size-8 flex justify-center items-center text-center border-3`}
                >
                  {author.avatar ? (
                    <img src="#" className="size-full"></img>
                  ) : (
                    <span className="uppercase text-white font-extrabold block text-xs">
                      {author.username[0]}
                    </span>
                  )}
                </div>
                <div className="ml-2 flex items-center sm:ml-5">
                  <p className="flex items-center">
                    {author.name && (
                      <span className="mr-2 text-sm decoration-2 group-hover:underline group-hover:underline-offset-4 sm:mr-3 sm:text-lg">
                        {author.name}
                      </span>
                    )}
                    <span
                      className={`
                        font-jetbrains lowercase decoration-2 
                        ${author.name ? "text-gray contrast-5 text-xs font-extralight sm:text-sm" : "text-sm sm:text-lg"} 
                        group-hover:underline group-hover:underline-offset-5`}
                    >
                      {ui.username === author.username
                        ? "You"
                        : `@${author.username}`}
                    </span>
                  </p>
                </div>
              </Link>
              {deleteControl}
            </div>
            <div
              className={`${commentPadding} mx-2 h-fit max-h-36 overflow-hidden border-3 bg-main text-sm sm:mx-6 sm:text-base`}
            >
              <CommentBody body={comment.body} />
            </div>
            <div
              className={`flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-0 ${commentPadding}`}
            >
              {comment.replyCount !== 0 ? (
                <button
                  className={`order-2 w-full border-2 border-main-border bg-gray font-jetbrains font-extrabold uppercase shadow-none hover:bg-light-blue sm:order-none sm:w-auto sm:shadow-sharp-r1 ${actionButtonSize}`}
                  onClick={() => handleShowReplies()}
                >
                  show replies · {comment.replyCount}
                </button>
              ) : (
                <button disabled={true} className="hidden sm:block"></button>
              )}

              {/* Mobile actions come first; Show replies sits beneath them. */}
              <div className="order-1 flex w-full gap-2 sm:order-none sm:w-auto sm:gap-4">
                <button
                  disabled={isPendingMutation}
                  onClick={() => handleOnLike(comment._id)}
                  className={`bg-gray
                    font-jetbrains font-extrabold uppercase border-2 border-main-border shadow-none sm:shadow-sharp-r1 ${actionButtonSize} flex-1 sm:flex-none
                    ${comment.viewerHasLiked ? "bg-pink text-white" : "hover:bg-yellow"}  
                  `}
                >
                  {isPendingMutation
                    ? "..."
                    : comment.viewerHasLiked
                      ? `liked · ${comment.likeCount}`
                      : `+ like · ${comment.likeCount}`}
                </button>
                <button
                  onClick={() =>
                    token.isAuthenticated
                      ? handleReplying({ cancel: false, toParent: true })
                      : navigate("?auth=login")
                  }
                  className={`flex-1 border-2 border-main-border bg-gray font-jetbrains font-extrabold uppercase shadow-none hover:bg-yellow sm:flex-none sm:shadow-sharp-r1 ${actionButtonSize}`}
                >
                  ↳ REPLY
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`flex border-3 ${showReplies || isReplying ? "" : "shadow-none sm:shadow-sharp-r1"}`}
        >
          <div className="flex-1">
            <div
              className={`flex items-center bg-gray border-b-2 ${commentPadding}`}
            >
              <Link to={`/profile/${author.publicId}`} className="flex group">
                <div
                  className={`${makeBackgroundTailwindColor(author.settings.avatarColor)} size-8 flex justify-center items-center text-center border-3`}
                >
                  {author.avatar ? (
                    <img src={author.avatar.url} className="size-full"></img>
                  ) : (
                    <span className="uppercase text-white font-extrabold block text-xs">
                      {author.username[0]}
                    </span>
                  )}
                </div>
                <div className="ml-2 flex items-center sm:ml-5">
                  <p className="flex items-center">
                    {author.name && (
                      <span className="mr-2 text-sm decoration-2 group-hover:underline group-hover:underline-offset-4 sm:mr-3 sm:text-lg">
                        {author.name}
                      </span>
                    )}
                    <span
                      className={`
                        font-jetbrains lowercase decoration-2 
                        ${author.name ? "text-gray contrast-5 text-xs font-extralight sm:text-sm" : "text-sm sm:text-lg"} 
                        group-hover:underline group-hover:underline-offset-5`}
                    >
                      {ui.username === author.username
                        ? "You"
                        : `@${author.username}`}
                    </span>
                  </p>
                </div>
              </Link>
              {deleteControl}
            </div>
            <div className={`${commentPadding} h-fit max-h-36 overflow-hidden text-sm sm:text-base`}>
              <CommentBody body={comment.body} />
            </div>
            <div
              className={`flex flex-col gap-2 border-t-2 bg-gray sm:flex-row sm:items-center sm:justify-between sm:gap-0 ${commentPadding}`}
            >
              {comment.replyCount !== 0 ? (
                <button
                  className={`order-2 w-full border-2 border-main-border font-jetbrains font-extrabold uppercase shadow-none hover:bg-light-blue sm:order-none sm:w-auto sm:shadow-sharp-r1 ${actionButtonSize}`}
                  onClick={() => handleShowReplies()}
                >
                  show replies · {comment.replyCount}
                </button>
              ) : (
                <button disabled={true} className="hidden sm:block"></button>
              )}

              <div className="order-1 flex w-full gap-2 sm:order-none sm:w-auto sm:gap-4">
                <button
                  disabled={isPendingMutation}
                  onClick={() => handleOnLike(comment._id)}
                  className={`
                    font-jetbrains font-extrabold uppercase border-2 border-main-border shadow-none sm:shadow-sharp-r1 ${actionButtonSize} flex-1 sm:flex-none
                    ${comment.viewerHasLiked ? "bg-pink text-white" : "hover:bg-yellow"}  
                  `}
                >
                  {isPendingMutation
                    ? "..."
                    : comment.viewerHasLiked
                      ? `liked · ${comment.likeCount}`
                      : `+ like · ${comment.likeCount}`}
                </button>
                <button
                  onClick={() =>
                    token.isAuthenticated
                      ? handleReplying({ cancel: false, toParent: true })
                      : navigate("?auth=login")
                  }
                  className={`flex-1 border-2 border-main-border font-jetbrains font-extrabold uppercase shadow-none hover:bg-yellow sm:flex-none sm:shadow-sharp-r1 ${actionButtonSize}`}
                >
                  ↳ REPLY
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
