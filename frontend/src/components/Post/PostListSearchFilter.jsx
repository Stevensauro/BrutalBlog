import { useEffect, useState } from "react";
import { useRef } from "react";

const POST_TYPES = ["essay", "tutorial", "rant", "showcase"];
const POST_SORT = ["newest", "oldest"];

const partialTagPattern =
  /^(?:[a-z][a-z0-9!?.+#]*(?:-[a-z][a-z0-9!?.+#]*)*-?)?$/i;

const completeTagPattern = /^[a-z][a-z0-9!?.+#]*(?:-[a-z][a-z0-9!?.+#]*)*$/i;

export default function PostListFilter({
  isFilterActive,
  searchParams,
  setSearchParams,
}) {
  // For ?type=essay&type=rant, this is ["essay", "rant"].
  const selectedTypes = searchParams.getAll("type");
  const selectedTags = searchParams.getAll("tag");
  const selectedSort = searchParams.get("sort") || "newest";

  const sortPopoverRef = useRef();
  const typesPopoverRef = useRef();
  const inputTagsRef = useRef();

  const [tagInput, setTagInput] = useState("");

  function toggleType(type) {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      const types = new Set(previous.getAll("type"));

      if (types.has(type)) {
        types.delete(type);
      } else {
        types.add(type);
      }

      next.delete("type");
      for (const option of POST_TYPES) {
        if (types.has(option)) next.append("type", option);
      }

      next.set("page", "1");
      return next;
    });
  }

  function toggleSort(sort) {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("sort", sort);
      next.set("page", "1");
      return next;
    });
  }

  function addTag(value) {
    const tag = value.replace(/-$/, "");
    if (tag.length < 3 || !completeTagPattern.test(tag)) return;

    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      const existing = next.getAll("tag");

      if (!existing.includes(tag) && existing.length < 5) {
        next.append("tag", tag);
        next.set("page", "1");
      }
      return next;
    });
    setTagInput("");
  }

  function removeTag(tag) {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      const remaining = next.getAll("tag").filter((value) => value !== tag);

      next.delete("tag");
      remaining.forEach((value) => next.append("tag", value));
      next.set("page", "1");
      return next;
    });
  }

  const renderTags = () =>
    selectedTags.map((tag) => {
      const handleOnDeleteTag = () => removeTag(tag);

      return (
        <p
          className="flex gap-2 lowercase bg-black text-yellow py-3 px-4 mr-3"
          id={`tag-${tag}`}
          key={tag}
        >
          #{tag}
          <button
            type="button"
            onClick={handleOnDeleteTag}
            className="text-yellow! hover:text-red-600! bg-black! transition-none!"
          >
            ×
          </button>
        </p>
      );
    });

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
        if (selectedTags.includes(verifiedTag))
          return (setTagInput(""), inputTagsRef.current.focus());

        if (!completeTagPattern.test(tagInput)) {
          return;
        }

        addTag(tagInput);
        setTagInput("");
        inputTagsRef.current.focus();
      }
    }
  };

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

  useEffect(
    () =>
      document.addEventListener("scroll", () => {
        if (sortPopoverRef.current) sortPopoverRef.current.hidePopover();

        if (typesPopoverRef.current) typesPopoverRef.current.hidePopover();
      }),
    [sortPopoverRef, typesPopoverRef],
  );

  return (
    <div
      className={`grid w-[calc(100%+0.5rem)] overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out ${
        isFilterActive ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div className={`min-h-0`}>
        {/* Mobile gives tags a full row; desktop keeps the original control order. */}
        <div className="grid grid-cols-2 gap-3 pr-2 pb-2 pt-4 sm:flex sm:gap-4 sm:pt-0">
          <button
            type="button"
            popoverTarget="post-sort"
            className="order-2 shrink-0 self-stretch px-4 border-3 border-main-border bg-gray font-jetbrains text-sm font-bold uppercase shadow-sharp-r1 hover:bg-yellow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink [anchor-name:--post-sort-trigger] sm:order-none sm:mt-4"
          >
            sort
          </button>

          <input
            id="post-tags"
            minLength={3}
            ref={inputTagsRef}
            value={tagInput}
            disabled={selectedTags.length === 5}
            className={`
            order-1 col-span-2 min-w-0 text-lg! px-3 py-3 block w-full border-3 border-main-border bg-white focus:outline-none focus:ring-pink focus:border-pink shadow-sharp-r1 sm:order-none sm:col-auto sm:mt-4 sm:text-sm
            `}
            placeholder={
              selectedTags.length === 5
                ? "max 5 tags"
                : selectedTags.length >= 1
                  ? "+ add tag"
                  : "tags: javascript, css, design, etc"
            }
            onChange={handleOnChange}
            onKeyDown={handleOnKeyDown}
          />

          <button
            type="button"
            popoverTarget="post-types"
            className="order-3 shrink-0 self-stretch px-4 border-3 border-main-border bg-gray font-jetbrains text-sm font-bold uppercase shadow-sharp-r1 hover:bg-yellow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink [anchor-name:--post-types-trigger] sm:order-none sm:mt-4"
          >
            Post types {selectedTypes.length > 0 && `(${selectedTypes.length})`}{" "}
            ▾
          </button>

          <div
            ref={typesPopoverRef}
            id="post-types"
            popover="auto"
            className="fixed inset-auto m-0 -z-10 min-w-48 max-w-[calc(100vw-2rem)] translate-y-2 border-3 border-main-border bg-gray p-3 font-jetbrains text-sm shadow-sharp-r1 [position-anchor:--post-types-trigger] top-[anchor(bottom)] right-[anchor(right)]"
          >
            <fieldset className="grid gap-1">
              <legend className="mb-2 font-archivo-black text-xs uppercase">
                Show post types
              </legend>

              {POST_TYPES.map((type) => (
                <label
                  key={type}
                  className="flex cursor-pointer items-center gap-2 px-2 py-1 hover:bg-yellow"
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-pink"
                    checked={selectedTypes.includes(type)}
                    onChange={() => toggleType(type)}
                  />
                  <span className="capitalize">{type}</span>
                </label>
              ))}
            </fieldset>
          </div>

          <div
            ref={sortPopoverRef}
            id="post-sort"
            popover="auto"
            className="fixed inset-auto -z-10 m-0 min-w-48 max-w-[calc(100vw-2rem)] translate-y-2 border-3 border-main-border bg-gray p-3 font-jetbrains text-sm shadow-sharp-r1 [position-anchor:--post-sort-trigger] top-[anchor(bottom)] left-[anchor(left)]"
          >
            <fieldset className="grid gap-1">
              <legend className="mb-2 font-archivo-black text-xs uppercase">
                Sort options
              </legend>

              {POST_SORT.map((sort) => (
                <label
                  key={sort}
                  className="flex cursor-pointer items-center gap-2 px-2 py-1 hover:bg-yellow"
                >
                  <input
                    type="radio"
                    className="size-4 accent-pink"
                    checked={selectedSort.includes(sort)}
                    onChange={() => toggleSort(sort)}
                  />
                  <span className="capitalize">{sort}</span>
                </label>
              ))}
            </fieldset>
          </div>
        </div>
        {selectedTags.length > 0 && (
          <div className="flex mt-4">{renderTags()}</div>
        )}
      </div>
    </div>
  );
}
