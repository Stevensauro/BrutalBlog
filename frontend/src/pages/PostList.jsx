import { useSearchParams, replace } from "react-router";

import PostCardList from "../components/Post/PostCardList.jsx";
import useQueryPosts from "../hooks/useQueryPosts.js";
import PaginationControls from "../components/PaginationControls.jsx";

import { resetWindowOnClick } from "../utils/ui.jsx";
import { useRef, useState } from "react";
import PostListSearchBar from "../components/Post/PostListSearchBar.jsx";
import PostListFilter from "../components/Post/PostListSearchFilter.jsx";

export const SearchIcon = (props) => (
  <div className="w-fit h-fit m-auto">
    <svg
      className="block size-full"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      {...props}
    >
      <path
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0-14 0m18 11l-6-6"
      />
    </svg>
  </div>
);

export const FilterIcon = (props) => (
  <div className="w-fit h-fit m-auto">
    <svg
      className="block size-full"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      {...props}
    >
      <path
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        d="M4 4h16v2.172a2 2 0 0 1-.586 1.414L15 12v7l-6 2v-8.5L4.52 7.572A2 2 0 0 1 4 6.227z"
      />
    </svg>
  </div>
);

export default function PostListPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const POSTS_PAGE_SIZE = 5;

  const searchInputRef = useRef();
  const buffers = useRef();

  // URL parameters make page/search state shareable; changing one changes
  // the query key below, so TanStack caches each filter/page separately.
  const page = Math.max(
    1,
    Number.parseInt(searchParams.get("page"), POSTS_PAGE_SIZE) || 1,
  );

  const types = searchParams.getAll("type");
  const search = searchParams.get("search")?.trim() ?? "";
  const tag = searchParams.getAll("tag");
  const sort = searchParams.get("sort") ?? "newest";
  const feed = searchParams.get("feed") ?? "all";

  const isFiltering = Boolean(
    types.length > 0 || sort !== "newest" || tag.length > 0 || search || false,
  );

  const [isSearchActive, setIsSearchActive] = useState(search || false);
  const [isFilterActive, setIsFilterActive] = useState(
    types.length > 0 || sort !== "newest" || tag.length > 0 || false,
  );

  const handlePagination = ({
    goNext = false,
    goPrevious = false,
    pageNumber = null,
    currentPage,
  }) => {
    if (!goNext && !goPrevious) return;

    const nextPage = pageNumber ?? currentPage + (goNext ? 1 : -1);

    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("page", String(nextPage));
      return next;
    });

    resetWindowOnClick();
  };

  const handleSearchBar = (evt) => {
    const userInput = evt.currentTarget.value;

    if (buffers?.current?.searchBar) {
      clearTimeout(buffers.current.searchBar);
    }

    const timerId = setTimeout(() => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        next.set("page", String(1));
        next.set("search", userInput.trim());
        return next;
      });
    }, 1000);

    buffers.current = { searchBar: timerId };
    /**
     * 

     */
  };

  const handleRemoveFilters = () => {
    if (buffers.current?.searchBar) {
      clearTimeout(buffers.current.searchBar);
      buffers.current.searchBar = null;
    }

    if (searchInputRef.current) searchInputRef.current.value = "";
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete("tag");
      next.delete("type");
      next.set("sort", "newest");
      next.set("search", "");
      next.set("page", "1");
      return next;
    });
  };
  // Include the viewer because follow-status fields can differ by account.
  // queryFn sends the URL filters; the backend identifies the viewer from auth.
  const { data, isPending } = useQueryPosts({
    types,
    feed,
    page,
    tag,
    search,
    sort,
    POSTS_PAGE_SIZE,
  });

  const pagination = data?.result?.pagination;

  return (
    <>
      <div className="flex-1">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1
              className={
                "uppercase font-bold font-archivo-black " +
                // "Following" needs a smaller mobile size to fit narrow screens.
                (feed === "following" ? "text-4xl sm:text-6xl" : "text-6xl")
              }
            >
              {feed === "following" ? "Following" : "All posts"}
            </h1>
            <div className="h-1.5 w-31 bg-pink mt-2"></div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {isFiltering && (
              <button
                className="px-3 py-2 border-2 font-bold border-pink text-pink uppercase hover:text-white hover:bg-pink"
                onClick={handleRemoveFilters}
              >
                remove filters
              </button>
            )}

            <button
              className="size-10 hover:text-pink"
              onClick={() => setIsSearchActive((preValue) => !preValue)}
            >
              <SearchIcon />
            </button>
            <button
              className="size-10 hover:text-pink"
              onClick={() => setIsFilterActive((preValue) => !preValue)}
            >
              <FilterIcon />
            </button>
          </div>
        </div>
        <PostListSearchBar
          ref={searchInputRef}
          search={search}
          isSearchActive={isSearchActive}
          handleSearchBar={handleSearchBar}
        />
        <PostListFilter
          isFilterActive={isFilterActive}
          searchParams={searchParams}
          setSearchParams={setSearchParams}
        />
        <div id="post-list" className="grid gap-y-8 pb-8 pt-8">
          {!isPending && (
            <PaginationControls
              currentPage={page}
              totalPages={pagination.totalPages}
              handlePagination={handlePagination}
            />
          )}
          <PostCardList
            isPending={isPending}
            data={data}
            searchData={{ page, search, tag, sort }}
          />
          {!isPending && (
            <PaginationControls
              currentPage={page}
              totalPages={pagination.totalPages}
              handlePagination={handlePagination}
            />
          )}
        </div>
      </div>
    </>
  );
}

export function loader({ request }) {
  const url = new URL(request.url);
  const params = url.searchParams;
  let changed = false;

  const rawPage = params.get("page");
  if (
    !/^[1-9]\d*$/.test(rawPage ?? "") ||
    !Number.isSafeInteger(Number(rawPage))
  ) {
    params.set("page", "1");
    changed = true;
  }

  if (!["all", "following"].includes(params.get("feed"))) {
    params.set("feed", "all");
    changed = true;
  }

  if (changed) return replace(url.pathname + url.search);
  return null;
}
