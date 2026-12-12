import { useState, useRef, useEffect } from "react";

import { getYouTubeVideoId } from "../../utils/markdown.js";

import PostToolbarPopoverMenu from "./PostToolbarPopoverMenu.jsx";

export default function PostToolbar({
  setContent,
  isPreview,
  setIsPreview,
  onOpenMedia,
  onOpenImageUrl,
  imageCount,
  canUploadImages,
  isMediaOpen,
  isUploadingImages,
}) {
  const [hideToolbar, setHideToolbar] = useState(false);
  const [hideVideoToolbar, setHideVideoToolbar] = useState(true);
  const [videoError, setVideoError] = useState(null);

  const inputRef = useRef(null);

  function insertYouTubeVideo(sharedUrl) {
    const videoId = getYouTubeVideoId(sharedUrl);

    if (!videoId) {
      // Show this beside your video URL input.
      setVideoError("Please enter a valid YouTube URL!!");
      return;
    }

    const directive = `\n::youtube{videoId="${videoId}"}`;

    // ADDED: Insert the normalized directive into the Markdown.
    setContent((currentContent) => currentContent + directive);

    setVideoError(null);
  }

  const handleVideoInsertion = (evt) => {
    if (evt.key === "Enter" || evt.type === "click") {
      setVideoError(null);

      insertYouTubeVideo(inputRef.current.value);
    }
  };

  const handleOnChange = () => {
    if (videoError) {
      setVideoError(null);
      inputRef.current.value = "";
    }
  };

  const handleOnCancel = () => {
    inputRef.current.value = "";
    if (videoError) setVideoError(null);
    setHideVideoToolbar(true);
  };

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.value = videoError;
    }
  }, [videoError]);

  useEffect(() => {
    if (hideVideoToolbar && inputRef.current) {
      inputRef.current.value = "";
    }
  }, [hideVideoToolbar]);

  return (
    <div id="toolbar-container" className="group sticky z-50 top-[6.5rem] sm:top-[5.2rem] w-full bg-gray">
      <button
        onClick={() => (
          setHideToolbar(!hideToolbar),
          setHideVideoToolbar(true)
        )}
        className="font-jetbrains uppercase font-bold text-[.65rem] flex items-center px-3 py-2 border-x-3 border-y-2 w-full cursor-pointer"
      >
        <span className="contrast-10">
          {hideToolbar ? "▼ show toolbar" : "▲ hide toolbar"}
        </span>
      </button>
      {!hideToolbar && (
        <div
          id="toolbar"
          className="flex flex-wrap gap-2 px-3 py-2 border-x-3 border-b-2 justify-between"
        >
          {/* Each auto-popover has its own target, so another menu opens in one click. */}
          <PostToolbarPopoverMenu type="heading" setContent={setContent} />
          <PostToolbarPopoverMenu type="style" setContent={setContent} />
          <PostToolbarPopoverMenu
            type="insert"
            setContent={setContent}
            onOpenImageUrl={onOpenImageUrl}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setHideVideoToolbar(true)}
              popoverTarget="toolbar-heading-popover"
              className="cursor-pointer uppercase font-bold font-jetbrains px-3 py-1.5 text-xs border-2 [anchor-name:--toolbar-heading-trigger] group-has-[#toolbar-heading-popover:popover-open]:bg-black group-has-[#toolbar-heading-popover:popover-open]:text-yellow"
            >
              headings
            </button>
            <button
              type="button"
              onClick={() => setHideVideoToolbar(true)}
              popoverTarget="toolbar-style-popover"
              className="uppercase font-bold font-jetbrains px-3 py-1.5 text-xs border-2 [anchor-name:--toolbar-style-trigger] cursor-pointer group-has-[#toolbar-style-popover:popover-open]:bg-black group-has-[#toolbar-style-popover:popover-open]:text-yellow"
            >
              styles
            </button>
            <button
              type="button"
              onClick={() => setHideVideoToolbar(true)}
              popoverTarget="toolbar-insert-popover"
              className="uppercase font-bold font-jetbrains px-3 py-1.5 text-xs border-2 [anchor-name:--toolbar-insert-trigger] cursor-pointer group-has-[#toolbar-insert-popover:popover-open]:bg-black group-has-[#toolbar-insert-popover:popover-open]:text-yellow"
            >
              insert
            </button>
            <button
              type="button"
              onClick={() => (
                setHideVideoToolbar(!hideVideoToolbar),
                videoError && setVideoError(null)
              )}
              className={`uppercase font-bold font-jetbrains px-3 py-1.5 text-xs border-2 cursor-pointer ${!hideVideoToolbar && "bg-black text-yellow"}`}
            >
              video
            </button>
            {/* Published edits can open the library but cannot upload new files. */}
            {onOpenMedia && (
              <button
                type="button"
                onClick={onOpenMedia}
                className={`uppercase font-bold font-jetbrains px-3 py-1.5 text-xs border-2 cursor-pointer ${isMediaOpen && "bg-black text-yellow"}`}
              >
                {canUploadImages
                  ? `${isUploadingImages ? "Uploading" : "Upload images"} ${imageCount}/25`
                  : `Post images (${imageCount})`}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setIsPreview(false)}
              aria-pressed={!isPreview}
              className={`uppercase font-bold font-jetbrains px-3 py-1.5 text-xs border-2 cursor-pointer ${!isPreview && "bg-black text-yellow"}`}
            >
              <span className="sm:hidden">Edit</span>
              <span className="hidden sm:inline">Split</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPreview(true)}
              aria-pressed={isPreview}
              className={`uppercase font-bold font-jetbrains px-3 py-1.5 text-xs border-2 cursor-pointer ${isPreview && "bg-black text-yellow"}`}
            >
              preview
            </button>
          </div>
        </div>
      )}
      {!hideVideoToolbar && (
        <div
          id="video-toolbar"
          className="flex flex-col items-stretch gap-2 border-x-3 border-b-2 bg-pink px-3 py-2 font-jetbrains uppercase sm:flex-row sm:items-center"
        >
          <label htmlFor="youtube-video-url" className="text-white">YouTube video</label>
          <input
            id="youtube-video-url"
            ref={inputRef}
            onChange={handleOnChange}
            onKeyDown={handleVideoInsertion}
            className={`min-w-0 w-full flex-1 border-2 px-3 py-2 focus:outline-0 ${videoError ? "text-red-600!" : null}`}
            type="text"
            placeholder="https://youtube.com/watch?v=..."
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={(evt) => handleVideoInsertion(evt)}
              className="w-fit border-2 border-main-border bg-yellow px-3 py-1 font-archivo-black uppercase hover:bg-black hover:text-yellow"
            >
              insert
            </button>
            <button
              type="button"
              onClick={() => handleOnCancel()}
              aria-label="Close YouTube video input"
              className="w-fit border-2 border-white! bg-pink px-3 py-1 font-bold text-white hover:bg-white hover:text-pink"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
