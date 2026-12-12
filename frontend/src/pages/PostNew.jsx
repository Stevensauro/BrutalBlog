import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { Link, useNavigate, useParams } from "react-router";

import PostMarkdownPreview from "../components/Post/PostMarkdownPreview.jsx";
import PostToolbar from "../components/Post/PostToolbar.jsx";
import PostTitle from "../components/Post/PostTitle.jsx";
import PostMarkdownEditor from "../components/Post/PostMarkdownEditor.jsx";
import PostMediaDialog from "../components/Post/PostMediaDialog.jsx";
import PostImageUrlDialog from "../components/Post/PostImageUrlDialog.jsx";
import { api } from "../utils/axios-instance.js";
import { queryClient } from "../utils/http.js";
import { buildPostImageMarkdown } from "../utils/markdown.js";

function PostEditor({ post, editPostId }) {
  const [content, setContent] = useState(post.content);
  const [title, setTitle] = useState(post.title);
  const [images, setImages] = useState(post.images ?? []);
  const [isPreview, setIsPreview] = useState(false);
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [imageUploadError, setImageUploadError] = useState(null);
  const [isMediaOpen, setIsMediaOpen] = useState(false);
  const [imageLayout, setImageLayout] = useState({ size: "md", align: "center" });
  const canUploadImages = !editPostId;

  const textareaRef = useRef(null);
  const selectionRef = useRef({ start: 0, end: 0 });
  const mediaDialogRef = useRef(null);
  const imageUrlDialogRef = useRef(null);

  const openMediaDialog = () => {
    // The native dialog keeps the media library separate from the writing area.
    if (!mediaDialogRef.current?.open) mediaDialogRef.current?.showModal();
    setIsMediaOpen(true);
  };

  const insertImages = (selectedImages, layout, description) => {
    const markdown = selectedImages
      .map(
        ({ url }, index) =>
          buildPostImageMarkdown({
            url,
            alt: description ?? `Describe image ${index + 1}`,
            size: layout.size,
            align: layout.align,
          }),
      )
      .join("\n\n");
    // A functional update keeps text typed while the upload was running.
    setContent((current) => `${current.trimEnd()}\n\n${markdown}`);
  };

  const imageDeletion = useMutation({
    mutationFn: async (image) => {
      // Check unsaved text here; the server checks the last saved version separately.
      if (content.includes(image.url)) {
        throw new Error("Remove this image from the Markdown and save before deleting it.");
      }
      const path = editPostId
        ? `/post/${editPostId}/images`
        : `/post/drafts/${post._id}/images`;
      const { data } = await api.delete(path, { data: { publicId: image.publicId } });
      return data;
    },
    onSuccess: (_data, image) => {
      setImages((current) => current.filter((item) => item.publicId !== image.publicId));
      void queryClient.invalidateQueries({
        queryKey: ["posts", editPostId ? "published-edit" : "draft"],
        refetchType: "none",
      });
    },
  });

  const handleImagesSelected = async (event) => {
    // Keep the layout chosen when the upload started, even if the dialog changes.
    const uploadLayout = imageLayout;
    const files = Array.from(event.target.files ?? []);
    event.target.value = ""; // Choosing the same file again must still trigger change.
    if (!canUploadImages || imageDeletion.isPending) return;
    if (files.length === 0) return;
    if (files.length > 5 || images.length + files.length > 25) {
      setImageUploadError("Choose up to five images at once, with 25 per draft.");
      return;
    }
    if (files.some((file) => file.size > 5 * 1024 * 1024)) {
      setImageUploadError("Each image must be 5 MB or smaller.");
      return;
    }

    setImageUploadError(null);
    setIsUploadingImages(true);
    const formData = new FormData();
    for (const file of files) formData.append("images", file);
    try {
      // The draft-scoped route records Cloudinary IDs on this user's draft.
      const { data } = await api.post(`/post/drafts/${post._id}/images`, formData);
      setImages((current) => [...current, ...data.images]);
      insertImages(data.images, uploadLayout);
    } catch (error) {
      setImageUploadError(
        error.response?.data?.message ?? "Could not upload images. Please try again.",
      );
    } finally {
      setIsUploadingImages(false);
    }
  };

  return (
    <>
      {/* Offset only the mobile page padding further to meet the fixed header. */}
      <section className="flex-1 -mx-4 -mt-8 min-w-0 sm:-mx-8 sm:-mt-9">
        <PostTitle
          draftId={post._id}
          editPostId={editPostId}
          initialTags={post.tags}
          initialType={post.type}
          content={content}
          setTitle={setTitle}
          title={title}
          isUploadingImages={isUploadingImages}
          isDeletingImage={imageDeletion.isPending}
        />
        <PostToolbar
          setContent={setContent}
          isPreview={isPreview}
          setIsPreview={setIsPreview}
          onOpenMedia={openMediaDialog}
          onOpenImageUrl={() => imageUrlDialogRef.current?.showModal()}
          imageCount={images.length}
          canUploadImages={canUploadImages}
          isMediaOpen={isMediaOpen}
          isUploadingImages={isUploadingImages}
        />
        {/* Phones use one pane at a time; larger screens keep the split view. */}
        <div className="flex h-fit min-w-0">
          <div className={`${isPreview ? "hidden" : "flex"} min-w-0 flex-1 flex-col sm:border-r-2`}>
            <div className="shrink-0 uppercase bg-black py-2 px-4 text-yellow font-jetbrains h-fit text-sm">
              markdown
            </div>
            <PostMarkdownEditor
              content={content}
              setContent={setContent}
              textareaRef={textareaRef}
              selectionRef={selectionRef}
            />
          </div>

          <div className={`${isPreview ? "block" : "hidden sm:block"} min-w-0 flex-1`}>
            <div className="bg-pink uppercase py-2 px-4 text-main font-jetbrains field-sizing-content text-sm">
              preview
            </div>
            <div className="p-6">
              <PostMarkdownPreview content={content} title={title} />
            </div>
          </div>
        </div>
        {/* Published posts can manage existing images without opening up new file uploads. */}
        <PostMediaDialog
          dialogRef={mediaDialogRef}
          images={images}
          imageLayout={imageLayout}
          setImageLayout={setImageLayout}
          onImagesSelected={canUploadImages ? handleImagesSelected : undefined}
          onInsertImage={(image) => insertImages([image], imageLayout)}
          onDeleteImage={imageDeletion.mutate}
          isUploadingImages={isUploadingImages}
          isDeletingImage={imageDeletion.isPending}
          imageUploadError={imageUploadError}
          imageDeleteError={imageDeletion.error?.response?.data?.message ?? imageDeletion.error?.message}
          imageCleanupFailed={imageDeletion.data?.imageCleanupFailed}
          onClose={() => setIsMediaOpen(false)}
        />
        <PostImageUrlDialog
          dialogRef={imageUrlDialogRef}
          onInsert={({ url, alt, layout }) => insertImages([{ url }], layout, alt)}
        />
      </section>
    </>
  );
}

function StartDraftPage() {
  const navigate = useNavigate();
  const { mutate, isPending, error } = useMutation({
    mutationFn: async () => {
      const { data } = await api.post("/post/drafts");
      return data.draft;
    },
    onSuccess: (draft) => {
      queryClient.invalidateQueries({ queryKey: ["posts", "drafts"] });
      navigate(`/post/drafts/${draft._id}/edit`);
    },
  });

  return (
    <section className="mx-auto max-w-xl border-3 bg-main p-6 shadow-sharp-r1">
      <h1 className="font-archivo-black text-2xl uppercase">Start a post</h1>
      <p className="my-4 font-jetbrains text-sm">Create a private draft, then add text and images before publishing.</p>
      <button type="button" disabled={isPending} onClick={() => mutate()} className="border-2 bg-yellow px-4 py-2 font-archivo-black uppercase disabled:opacity-50">
        {isPending ? "Creating draft..." : "Create draft"}
      </button>
      <Link to="/post/drafts" className="ml-4 font-jetbrains text-sm underline">View drafts</Link>
      {error && <p role="alert" className="mt-4 text-red-600">Could not create a draft.</p>}
    </section>
  );
}

export default function PostNewPage() {
  const { draftId, postId } = useParams();
  const publicId = useSelector((state) => state.ui.publicId);
  const { data: post, isPending, isError } = useQuery({
    // Owner-only editor data is separate from the public post and scoped to the account.
    queryKey: postId
      ? ["posts", "published-edit", publicId, postId]
      : ["posts", "draft", publicId, draftId],
    queryFn: async ({ signal }) => {
      const path = postId
        ? `/post/${encodeURIComponent(postId)}/edit`
        : `/post/drafts/${encodeURIComponent(draftId)}`;
      const { data } = await api.get(path, { signal });
      return postId ? data.post : data.draft;
    },
    enabled: Boolean((draftId || postId) && publicId),
  });

  if (!draftId && !postId) return <StartDraftPage />;
  if (isPending) {
    return <p className="font-jetbrains">{postId ? "Loading post..." : "Loading draft..."}</p>;
  }
  // Don't discard unsaved edits if a background refresh fails after the editor opened.
  if (isError && postId && !post) {
    return (
      <p role="alert" className="font-jetbrains">
        Could not open this post for editing.{" "}
        <Link to={`/post/${encodeURIComponent(postId)}`} className="underline">Back to post</Link>
      </p>
    );
  }
  if (isError && !postId) return <p role="alert" className="font-jetbrains">Draft not found. <Link to="/post/drafts" className="underline">View your drafts</Link></p>;

  return <PostEditor key={`${publicId}:${post._id}`} post={post} editPostId={postId} />;
}
