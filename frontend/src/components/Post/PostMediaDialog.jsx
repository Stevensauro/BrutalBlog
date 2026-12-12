import { useRef, useState } from "react";

import PostImageLayoutControls from "./PostImageLayoutControls.jsx";
import TrashIcon from "../Icons/TrashIcon.jsx";

export default function PostMediaDialog({
  dialogRef,
  images,
  imageLayout,
  setImageLayout,
  onImagesSelected,
  onInsertImage,
  onDeleteImage,
  isUploadingImages,
  isDeletingImage,
  imageUploadError,
  imageDeleteError,
  imageCleanupFailed,
  onClose,
}) {
  const fileInputRef = useRef(null);
  const deleteImageTriggerRef = useRef(null);
  const deleteCancelRef = useRef(null);
  const [selectedPublicId, setSelectedPublicId] = useState(null);
  const [confirmImageId, setConfirmImageId] = useState(null);
  const selectedIndex = images.findIndex((image) => image.publicId === selectedPublicId);
  const previewIndex = selectedIndex >= 0 ? selectedIndex : images.length - 1;
  const selectedImage = images[previewIndex] ?? null;
  const isConfirmingDelete = Boolean(selectedImage && selectedImage.publicId === confirmImageId);
  const isBusy = isUploadingImages || isDeletingImage;

  const handleInsert = () => {
    if (!selectedImage) return;
    onInsertImage(selectedImage, previewIndex);
    dialogRef.current?.close();
  };

  // The native modal keeps the image library out of the writing layout.
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="post-media-title"
      onClose={() => {
        setConfirmImageId(null);
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="fixed inset-0 m-auto h-[min(90svh,48rem)] w-[min(94vw,62rem)] max-w-none overflow-hidden border-3 border-main-border bg-main p-0 text-main-border shadow-sharp-r2 backdrop:bg-black/70"
    >
      {/* A definite height lets the body scroll without the dialog clipping its controls. */}
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 bg-black px-4 py-3 text-yellow">
          <div>
            <h2 id="post-media-title" className="font-archivo-black text-xl uppercase">Post images</h2>
            <p className="font-jetbrains text-xs">
              {onImagesSelected ? `${images.length}/25 images in this draft` : `${images.length} uploaded images`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="border-2 border-yellow px-3 py-1 font-jetbrains text-xs font-bold uppercase hover:bg-yellow hover:text-black focus-visible:outline-3 focus-visible:outline-offset-2"
          >
            Close
          </button>
        </header>

        {/* Only this inner body scrolls; the dialog frame and header stay fixed. */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-archivo-black text-sm uppercase">Library</h3>
              {onImagesSelected && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jfif"
                    multiple
                    hidden
                    onChange={onImagesSelected}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isBusy || images.length >= 25}
                    className="border-2 bg-yellow px-3 py-1.5 font-jetbrains text-xs font-bold uppercase hover:bg-pink hover:text-white focus-visible:outline-3 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isUploadingImages ? "Uploading..." : "Upload images"}
                  </button>
                </>
              )}
            </div>

            {imageUploadError && (
              <p role="alert" className="mb-3 border-2 border-red-600 px-3 py-2 font-jetbrains text-xs text-red-600">
                {imageUploadError}
              </p>
            )}

            {images.length === 0 ? (
              <p className="border-2 border-dashed p-4 font-jetbrains text-sm">
                {onImagesSelected ? "No images yet. Upload up to five at a time." : "No uploaded images on this post."}
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {images.map((image, index) => (
                  <button
                    key={image.publicId}
                    type="button"
                    onClick={() => {
                      setSelectedPublicId(image.publicId);
                      setConfirmImageId(null);
                    }}
                    aria-label={`Preview image ${index + 1}`}
                    aria-pressed={index === previewIndex}
                    className={`aspect-square overflow-hidden border-3 focus-visible:outline-3 focus-visible:outline-offset-2 ${index === previewIndex ? "border-pink" : "border-main-border hover:border-pink"}`}
                  >
                    <img src={image.url} alt="" loading="lazy" className="size-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative flex min-h-56 min-w-0 flex-col border-2 bg-gray p-3">
            {selectedImage ? (
              <>
                <img
                  src={selectedImage.url}
                  alt={`Preview of post image ${previewIndex + 1}`}
                  className="max-h-[40svh] w-full flex-1 object-contain"
                />
                {/* Put the trash action on the active upload, like the avatar preview. */}
                <button
                  ref={deleteImageTriggerRef}
                  type="button"
                  onClick={() => {
                    setConfirmImageId(selectedImage.publicId);
                    requestAnimationFrame(() => deleteCancelRef.current?.focus());
                  }}
                  disabled={isBusy || isConfirmingDelete}
                  aria-label="Delete selected image"
                  title="Delete selected image"
                  className="absolute right-2 top-2 grid size-10 place-items-center border-2 border-main-border bg-pink text-white hover:bg-black focus-visible:outline-3 focus-visible:outline-offset-2 disabled:opacity-50"
                >
                  <TrashIcon props={{ "aria-hidden": true }} />
                </button>
              </>
            ) : (
              <p className="m-auto px-3 text-center font-jetbrains text-sm">Select an image to preview it here.</p>
            )}
          </div>
          </div>

          {/* Full-width controls keep every option inside the same visible border. */}
          <div className="mt-4 min-w-0 border-2 border-main-border bg-gray p-3">
            <PostImageLayoutControls
              layout={imageLayout}
              setLayout={setImageLayout}
              namePrefix="post-media-image"
            />
            {selectedImage && (
              <button
                type="button"
                onClick={handleInsert}
                disabled={isDeletingImage || isConfirmingDelete}
                className="mt-4 border-2 bg-black px-4 py-2 font-archivo-black text-sm uppercase text-yellow hover:bg-pink hover:text-white focus-visible:outline-3 focus-visible:outline-offset-2 disabled:opacity-50"
              >
                Insert into post
              </button>
            )}
            {/* Confirm in the media dialog so no second modal competes for focus. */}
            {isConfirmingDelete && (
              <div className="mt-3 border-2 border-pink p-3">
                <p className="font-jetbrains text-xs">Permanently delete this upload? Its link may stop working anywhere else you used it.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    ref={deleteCancelRef}
                    type="button"
                    onClick={() => {
                      setConfirmImageId(null);
                      requestAnimationFrame(() => deleteImageTriggerRef.current?.focus());
                    }}
                    className="border-2 border-main-border bg-main px-3 py-1 font-archivo-black text-sm hover:bg-yellow focus-visible:outline-3 focus-visible:outline-offset-2"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      onDeleteImage(selectedImage);
                      setConfirmImageId(null);
                    }}
                    className="border-2 border-main-border bg-pink px-3 py-1 font-archivo-black text-sm text-white hover:bg-black focus-visible:outline-3 focus-visible:outline-offset-2 disabled:opacity-50"
                  >
                    Delete image
                  </button>
                </div>
              </div>
            )}
            {isDeletingImage && <p role="status" className="mt-2 font-jetbrains text-xs">Deleting image...</p>}
            {imageDeleteError && <p role="alert" className="mt-2 font-jetbrains text-xs text-red-600">{imageDeleteError}</p>}
            {imageCleanupFailed && (
              <p role="status" className="mt-2 font-jetbrains text-xs">Image removed from the library, but Cloudinary cleanup could not be confirmed.</p>
            )}
          </div>

          {images.length > 0 && onImagesSelected && (
            <p className="mt-3 font-jetbrains text-xs">New uploads are inserted automatically. Select an existing image to insert it again.</p>
          )}
        </div>
      </div>
    </dialog>
  );
}
