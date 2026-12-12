import { useState } from "react";

import PostImageLayoutControls from "./PostImageLayoutControls.jsx";

export default function PostImageUrlDialog({ dialogRef, onInsert }) {
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [layout, setLayout] = useState({ size: "md", align: "center" });
  const [error, setError] = useState(null);

  const handleSubmit = (event) => {
    event.preventDefault();

    let imageUrl;
    try {
      imageUrl = new URL(url.trim());
      if (imageUrl.protocol !== "https:") throw new Error("Use HTTPS.");
    } catch {
      setError("Enter a valid HTTPS image URL.");
      return;
    }

    const alt = description.trim();
    if (!alt) {
      setError("Describe the image before inserting it.");
      return;
    }

    try {
      // The same insertion path handles uploaded and externally hosted images.
      onInsert({ url: imageUrl.href, alt, layout });
      dialogRef.current?.close();
      setDescription("");
      setUrl("");
      setLayout({ size: "md", align: "center" });
      setError(null);
    } catch {
      setError("Could not insert this image. Check its URL and try again.");
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="post-image-url-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="fixed inset-0 m-auto w-[min(94vw,42rem)] max-w-none max-h-[90svh] overflow-hidden border-3 border-main-border bg-main p-0 text-main-border shadow-sharp-r2 backdrop:bg-black/70"
    >
      <form onSubmit={handleSubmit} className="flex max-h-[90svh] min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 bg-black px-4 py-3 text-yellow">
          <h2 id="post-image-url-title" className="font-archivo-black text-xl uppercase">
            Insert image URL
          </h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="border-2 border-yellow px-3 py-1 font-jetbrains text-xs font-bold uppercase hover:bg-yellow hover:text-black focus-visible:outline-3 focus-visible:outline-offset-2"
          >
            Close
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="grid gap-4 font-jetbrains text-sm">
            <label className="grid gap-1" htmlFor="post-image-url-input">
              Image URL
              <input
                id="post-image-url-input"
                type="url"
                required
                placeholder="https://example.com/photo.jpg"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setError(null);
                }}
                className="min-w-0 border-2 border-main-border bg-white px-3 py-2 text-black focus-visible:outline-3 focus-visible:outline-offset-2"
              />
            </label>
            <label className="grid gap-1" htmlFor="post-image-description-input">
              Description (alt text)
              <input
                id="post-image-description-input"
                type="text"
                required
                maxLength={160}
                placeholder="A cat sleeping on a sofa"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setError(null);
                }}
                className="min-w-0 border-2 border-main-border bg-white px-3 py-2 text-black focus-visible:outline-3 focus-visible:outline-offset-2"
              />
            </label>
          </div>

          <div className="mt-4 min-w-0 border-2 border-main-border bg-gray p-3">
            <PostImageLayoutControls
              layout={layout}
              setLayout={setLayout}
              namePrefix="post-image-url"
            />
          </div>

          {error && <p role="alert" className="mt-3 font-jetbrains text-xs text-red-600">{error}</p>}
          <p className="mt-3 font-jetbrains text-xs">
            External images load from their original site and may disappear if that URL changes.
          </p>
        </div>

        <footer className="flex shrink-0 justify-end gap-2 border-t-2 p-4">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="border-2 border-main-border px-4 py-2 font-archivo-black text-sm uppercase hover:bg-gray focus-visible:outline-3 focus-visible:outline-offset-2"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="border-2 border-main-border bg-black px-4 py-2 font-archivo-black text-sm uppercase text-yellow hover:bg-pink hover:text-white focus-visible:outline-3 focus-visible:outline-offset-2"
          >
            Insert image
          </button>
        </footer>
      </form>
    </dialog>
  );
}
