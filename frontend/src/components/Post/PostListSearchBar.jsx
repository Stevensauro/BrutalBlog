export default function PostListSearchBar({
  isSearchActive,
  handleSearchBar,
  search,
  ref,
}) {
  return (
    <div
      className={`grid w-[calc(100%+0.5rem)] overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out ${
        isSearchActive ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div className={`min-h-0 `}>
        <div className="pr-2 pb-2">
          <input
            ref={ref}
            onChange={handleSearchBar}
            defaultValue={search}
            type="text"
            placeholder={"Search posts, authors, or keywords..."}
            className={`
            text-lg! mt-4 px-3 py-3 block w-full border-3 border-main-border bg-white focus:outline-none focus:ring-pink focus:border-pink sm:text-sm shadow-sharp-r1
            `}
          />
        </div>
      </div>
    </div>
  );
}
