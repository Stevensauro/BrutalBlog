import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";

import { queryClient } from "../../utils/http";
import { api } from "../../utils/axios-instance";
import { POST_IMAGE_SAMPLE_TEXT } from "../../utils/markdown.js";
import Modal from "../Modal.jsx";

const partialTagPattern =
  /^(?:[a-z][a-z0-9!?.+#]*(?:-[a-z][a-z0-9!?.+#]*)*-?)?$/i;

const completeTagPattern = /^[a-z][a-z0-9!?.+#]*(?:-[a-z][a-z0-9!?.+#]*)*$/i;

// Match the existing selected radio colors in the compact mobile type button.
const postTypeColors = {
  essay: "bg-black! text-white!",
  tutorial: "bg-pink! text-white!",
  rant: "bg-light-blue! text-white!",
  showcase: "bg-purple! text-white!",
};

export default function PostTitle({
  draftId,
  editPostId,
  initialTags,
  initialType,
  content,
  title,
  setTitle,
  isUploadingImages,
  isDeletingImage,
}) {
  const navigate = useNavigate();
  const inputTagsRef = useRef();

  const [tags, setTags] = useState(initialTags ?? []);
  // The desktop radios stay in the form; mobile choices update the same value.
  const [selectedType, setSelectedType] = useState(initialType ?? "");
  const [tagInput, setTagInput] = useState("");
  const [formFeedback, setFormFeedback] = useState(null);
  const [imageSampleError, setImageSampleError] = useState(null);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const entryLabel = editPostId ? "post" : "draft";
  const afterDeletePath = editPostId ? "/post" : "/post/drafts";
  const afterDeleteLabel = editPostId ? "Back to all posts" : "Back to your drafts";

  const renderTags = () =>
    tags.map((tag) => {
      const handleOnDeleteTag = (evt) => {
        return setTags(
          tags.filter(
            (tag) =>
              tag !== evt.currentTarget.parentNode.id.replace("tag-", ""),
          ),
        );
      };

      return (
        <p
          className="flex max-w-full min-w-0 gap-2 lowercase bg-black text-yellow py-1 px-2 mr-0 sm:mr-3 sm:max-w-none"
          id={`tag-${tag}`}
          key={tag}
        >
          {/* Wrap long tag text on phones without pushing its remove button away. */}
          <span className="min-w-0 wrap-anywhere sm:wrap-normal">#{tag}</span>
          <button
            type="button"
            onClick={handleOnDeleteTag}
            className="shrink-0 text-yellow! hover:text-red-600! bg-black! transition-none!"
          >
            ×
          </button>
        </p>
      );
    });

  const handleOnChange = () => {
    const nextValue = inputTagsRef.current.value
      .toLowerCase()
      .replace(/\s+/g, "-");

    // CHANGED: Ignore the update when it breaks the tag structure.
    if (!partialTagPattern.test(nextValue)) {
      return;
    }

    setTagInput(nextValue);
  };

  const handleOnKeyDown = (evt) => {
    const currentTag = inputTagsRef.current.value;

    const verifiedTag =
      currentTag[currentTag.length - 1] === "-"
        ? currentTag.slice(0, currentTag.length - 1)
        : currentTag;

    if (
      (currentTag[currentTag.length - 1] === "-" || currentTag.length === 0) &&
      evt.key === " "
    ) {
      return evt.preventDefault();
    }

    if (evt.key === "Enter" || evt.key === ",") {
      evt.preventDefault();
      if (verifiedTag.length >= 3) {
        if (tags.includes(verifiedTag))
          return (setTagInput(""), inputTagsRef.current.focus());

        if (!completeTagPattern.test(tagInput)) {
          return;
        }

        setTags([...tags, tagInput]);
        setTagInput("");
        inputTagsRef.current.focus();
      }
    }
  };

  const handleOnTitleChange = (evt) => {
    setTitle(`${evt.currentTarget.value}`);
  };

  const handleOnSubmit = (evt) => {
    evt.preventDefault();
    if (saveDisabled || showDeleteConfirmation) return;

    const intent = editPostId ? "update" : (evt.nativeEvent.submitter?.value ?? "publish");
    const formData = new FormData(evt.currentTarget);

    const data = Object.fromEntries(formData);

    data.tags = tags;
    data.content = content;

    setFormFeedback(null);
    setImageSampleError(null);
    // Sample wrap text can be saved in a draft but shouldn't appear in a public post.
    if (intent !== "save" && content.includes(POST_IMAGE_SAMPLE_TEXT)) {
      setImageSampleError(editPostId
        ? "Replace the sample text beside your image before saving."
        : "Replace the sample text beside your image before publishing.");
      return;
    }
    mutate({ postData: data, intent });
  };

  const { mutate, isPending, isError, error, variables } = useMutation({
    mutationFn: async ({ postData, intent }) => {
      // Edit the published document directly rather than republishing it as a draft.
      if (intent === "update") {
        const { data } = await api.patch(`/post/${encodeURIComponent(editPostId)}`, postData);
        return { data, intent };
      }

      // Save keeps the post private; publish validates and makes it public.
      const response = intent === "save"
        ? await api.patch(`/post/drafts/${draftId}`, postData)
        : await api.post(`/post/drafts/${draftId}/publish`, postData);
      return { data: response.data, intent };
    },
    onSuccess: async ({ data, intent }) => {
      if (intent === "save") {
        setFormFeedback("Draft saved. Save again after making changes.");
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["posts", "drafts"] }),
          queryClient.invalidateQueries({ queryKey: ["posts", "draft"] }),
        ]);
        return;
      }

      // Mark post and profile cards stale without refetching the editor being left.
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["posts"],
          refetchType: "none",
        }),
        queryClient.invalidateQueries({
          queryKey: ["user", "profile"],
          refetchType: "none",
        }),
      ]);
      if (intent === "update") {
        // The stable ID doesn't change, so clear just that detail page before returning.
        queryClient.removeQueries({ queryKey: ["posts", data.post._id], exact: true });
      }
      navigate(`/post/${encodeURIComponent(data.post._id)}`, { replace: intent === "update" });
    },
  });

  const deletion = useMutation({
    mutationFn: async () => {
      const path = editPostId ? `/post/${editPostId}` : `/post/drafts/${draftId}`;
      const { data } = await api.delete(path);
      return data;
    },
    onSuccess: ({ imageCleanupFailed }) => {
      // Drop deleted content from cache and mark the list/profile cards stale.
      if (editPostId) {
        queryClient.removeQueries({ queryKey: ["posts", editPostId], exact: true });
        queryClient.removeQueries({ queryKey: ["comments", editPostId] });
        void queryClient.invalidateQueries({ queryKey: ["posts"], refetchType: "none" });
        void queryClient.invalidateQueries({ queryKey: ["user", "profile"], refetchType: "none" });
        void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      } else {
        void queryClient.invalidateQueries({ queryKey: ["posts", "drafts"] });
      }
      if (!imageCleanupFailed) navigate(afterDeletePath, { replace: true });
    },
  });

  const saveDisabled = isPending || isUploadingImages || isDeletingImage || deletion.isPending || deletion.isSuccess;

  const closeDeleteConfirmation = () => {
    if (deletion.isPending) return;
    if (deletion.isSuccess) navigate(afterDeletePath, { replace: true });
    else setShowDeleteConfirmation(false);
  };

  return (
    <form onSubmit={handleOnSubmit} id="post-title">
      <div className="flex flex-col gap-3 bg-black p-4 sm:flex-row sm:items-center sm:justify-between">
        {/* The exit control stays beside the title; its colors override form-wide link colors. */}
        <div className="flex min-w-0 gap-3 sm:flex-1">
          <Link
            to={editPostId ? `/post/${encodeURIComponent(editPostId)}` : "/post/drafts"}
            aria-label={editPostId ? "Cancel editing post" : "Exit editor to drafts"}
            aria-disabled={editPostId ? isPending : undefined}
            onClick={editPostId && isPending ? (event) => event.preventDefault() : undefined}
            title="Exit editor"
            className={`flex shrink-0 items-center justify-center border-2 border-pink bg-pink! px-3 font-archivo-black leading-none text-white! hover:bg-white! hover:text-pink! focus-visible:outline-3 focus-visible:outline-offset-2 ${editPostId ? "text-sm" : "text-xl"}`}
          >
            {editPostId ? "Cancel" : "×"}
          </Link>
          <input
            className="min-w-0 flex-1 font-archivo-black text-black! px-4 border-yellow! border-2 focus:outline-0 focus:rounded-none focus:border-pink!"
            type="text"
            name="title"
            onChange={handleOnTitleChange}
            value={title}
            placeholder="Untitled post"
          />
        </div>
        <div className="flex flex-wrap gap-3 sm:shrink-0 sm:justify-end">
          {/* Published posts have one save action; draft actions stay unchanged. */}
          {editPostId ? (
            <button
              type="submit"
              value="update"
              disabled={saveDisabled}
              className="border-2 border-white! p-2 text-sm font-bold uppercase text-white hover:bg-white hover:text-black disabled:opacity-50"
            >
              {isPending ? "Saving..." : "Save changes"}
            </button>
          ) : (
            <>
              <button
                type="submit"
                value="save"
                disabled={saveDisabled}
                className="p-2 font-bold text-white hover:text-black hover:bg-white border-white! border-2 uppercase text-sm disabled:opacity-50"
              >
                {isPending && variables?.intent === "save" ? "Saving..." : "Save draft"}
              </button>
              <button
                type="submit"
                value="publish"
                disabled={saveDisabled}
                className="p-2 font-bold text-white hover:text-black hover:bg-white border-white! border-2 uppercase text-sm"
              >
                {isPending && variables?.intent === "publish" ? "Publishing..." : "Publish"}
              </button>
            </>
          )}
          <button
            type="button"
            disabled={saveDisabled}
            onClick={() => {
              deletion.reset();
              setShowDeleteConfirmation(true);
            }}
            className="border-2 border-pink! bg-transparent! p-2 text-sm font-bold uppercase text-pink! hover:bg-pink! hover:text-white! focus-visible:outline-3 focus-visible:outline-offset-2 disabled:opacity-50"
          >
            Delete {entryLabel}
          </button>
        </div>
      </div>
      {showDeleteConfirmation && (
        <Modal onClose={closeDeleteConfirmation}>
          <section aria-labelledby="delete-post-title" className="p-3 sm:p-5">
            <h2 id="delete-post-title" className="font-archivo-black text-xl uppercase">
              {deletion.isSuccess ? `${entryLabel} deleted` : `Delete this ${entryLabel}?`}
            </h2>
            {deletion.isSuccess ? (
              <p role="status" className="mt-3 font-jetbrains text-sm">
                The {entryLabel} was deleted, but Cloudinary cleanup could not be confirmed.
              </p>
            ) : (
              <p className="mt-3 font-jetbrains text-sm">
                {editPostId
                  ? "This permanently deletes the post, its comments and replies, and its uploaded images."
                  : "This permanently deletes the draft and its uploaded images."}
              </p>
            )}
            {deletion.isError && (
              <p role="alert" className="mt-3 font-jetbrains text-sm text-red-600">
                {deletion.error.response?.data?.message ?? `Could not delete the ${entryLabel}.`}
              </p>
            )}
            {/* Full-width actions stay reachable on narrow phones. */}
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
              <button
                type="button"
                disabled={deletion.isPending}
                onClick={closeDeleteConfirmation}
                className="border-2 border-main-border bg-main px-3 py-2 font-archivo-black text-sm uppercase hover:bg-yellow focus-visible:outline-3 focus-visible:outline-offset-2"
              >
                {deletion.isSuccess ? afterDeleteLabel : "Cancel"}
              </button>
              {!deletion.isSuccess && (
                <button
                  type="button"
                  disabled={deletion.isPending}
                  onClick={() => deletion.mutate()}
                  className="border-2 border-main-border bg-pink px-3 py-2 font-archivo-black text-sm uppercase text-white hover:bg-black focus-visible:outline-3 focus-visible:outline-offset-2 disabled:opacity-50"
                >
                  {deletion.isPending ? "Deleting..." : `Delete ${entryLabel}`}
                </button>
              )}
            </div>
          </section>
        </Modal>
      )}
      {formFeedback && <p role="status" className="border-x-3 px-3 py-2 font-jetbrains text-xs">{formFeedback}</p>}
      {imageSampleError && (
        <p role="alert" className="border-x-3 px-3 py-2 font-jetbrains text-xs text-red-600">
          {imageSampleError}
        </p>
      )}
      {isError && (
        <div role="alert" className="border-x-3 px-3 py-2 font-jetbrains text-xs text-red-600">
          <p>{error.response?.data?.message ?? "Could not save the post."}</p>
          {error.response?.data?.errors?.map(({ field, message }) => (
            <p key={field}>{field}: {message}</p>
          ))}
        </div>
      )}
      <div
        id="post-type-and-tags"
        className="font-jetbrains uppercase border-3 border-b-0"
      >
        <fieldset
          onKeyDown={(evt) => {
            // Prevent Enter on a radio from submitting, but allow keyboard use
            // of the mobile popover button and the other radio keys.
            if (evt.key === "Enter" && evt.target.type === "radio") {
              evt.preventDefault();
            }
          }}
          id="post-type"
          className="text-xs flex items-center py-2 px-3 border-b-3"
        >
          <legend className="sr-only">Blog type</legend>
          <p className="mr-3">type: </p>
          {/* The compact button reflects the selected radio's form value. */}
          <button
            type="button"
            popoverTarget="draft-post-type-popover"
            className={`border-2 border-main-border px-3 py-1 font-bold capitalize [anchor-name:--draft-post-type-trigger] sm:hidden ${postTypeColors[selectedType] ?? "bg-main! text-main-text!"}`}
          >
            {selectedType || "Choose type"} <span aria-hidden="true">▾</span>
          </button>
          <div className="hidden gap-3 items-center sm:flex">
            <label
              className="
                    transition-all
                    cursor-pointer
                    border-2
                    border-main-border
                    px-3
                    py-1
                    opacity-60
                    scale-95
                    has-checked:scale-100
                    has-checked:opacity-100
                    has-checked:bg-black
                    has-checked:text-white
                    has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2
                  "
            >
              <input
                className="sr-only"
                type="radio"
                name="type"
                value="essay"
                checked={selectedType === "essay"}
                onChange={() => setSelectedType("essay")}
              />
              Essay
            </label>

            <label
              className="
                    transition-all
                    cursor-pointer
                    border-2
                    border-main-border
                    px-3
                    py-1
                    opacity-60
                    scale-95
                    has-checked:scale-100
                    has-checked:opacity-100
                    has-checked:bg-pink
                    has-checked:text-white
                    has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2
                  "
            >
              <input
                className="sr-only"
                type="radio"
                name="type"
                value="tutorial"
                checked={selectedType === "tutorial"}
                onChange={() => setSelectedType("tutorial")}
              />
              Tutorial
            </label>

            <label
              className="
                    transition-all
                    cursor-pointer
                    border-2
                    border-main-border
                    px-3
                    py-1
                    opacity-60
                    scale-95
                    has-checked:scale-100
                    has-checked:opacity-100
                    has-checked:bg-light-blue
                    has-checked:text-white
                    has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2
                  "
            >
              <input
                className="sr-only"
                type="radio"
                name="type"
                value="rant"
                checked={selectedType === "rant"}
                onChange={() => setSelectedType("rant")}
              />
              Rant
            </label>
            <label
              className="
                    transition-all
                    cursor-pointer
                    border-2
                    border-main-border
                    px-3
                    py-1
                    opacity-60
                    scale-95
                    has-checked:scale-100
                    has-checked:opacity-100
                    has-checked:bg-purple
                    has-checked:text-white
                    has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2
                  "
            >
              <input
                className="sr-only"
                type="radio"
                name="type"
                value="showcase"
                checked={selectedType === "showcase"}
                onChange={() => setSelectedType("showcase")}
              />
              Showcase
            </label>
          </div>
          {/* Native popover keeps the type list above the editor on phones. */}
          <div
            id="draft-post-type-popover"
            popover="auto"
            className="fixed inset-auto m-0 min-w-44 max-w-[calc(100vw-2rem)] translate-y-1 border-3 border-main-border bg-main p-2 shadow-sharp-r1 [position-anchor:--draft-post-type-trigger] top-[anchor(bottom)] left-[anchor(left)] sm:hidden"
          >
            <div className="grid gap-2">
              {Object.keys(postTypeColors).map((type) => (
                <button
                  key={type}
                  type="button"
                  popoverTarget="draft-post-type-popover"
                  popoverTargetAction="hide"
                  aria-pressed={selectedType === type}
                  onClick={() => setSelectedType(type)}
                  className={`border-2 border-main-border px-3 py-2 text-left font-bold capitalize ${postTypeColors[type]}`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>
        </fieldset>
        <div id="post-tags" className="flex flex-wrap items-center gap-y-2 px-3 py-3 text-xs sm:flex-nowrap sm:gap-y-0">
          <p className="mr-3">tags: </p>
          {/* Selected tags wrap below the input only on mobile. */}
          {tags.length > 0 && (
            <div className="order-3 flex w-full flex-wrap gap-2 sm:order-none sm:w-auto sm:flex-nowrap sm:gap-0">
              {renderTags()}
            </div>
          )}
          <input
            minLength={3}
            ref={inputTagsRef}
            value={tagInput}
            disabled={tags.length === 5}
            className="order-2 min-w-0 flex-1 bg-main! outline-0 sm:order-none sm:flex-none"
            placeholder={
              tags.length === 5
                ? "max 5 tags"
                : tags.length >= 1
                  ? "+ add tag"
                  : "javascript, css, design"
            }
            onChange={handleOnChange}
            onKeyDown={handleOnKeyDown}
          />
        </div>
      </div>
    </form>
  );
}
