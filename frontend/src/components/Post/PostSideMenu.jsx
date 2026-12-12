import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { Link, useLocation, useNavigate } from "react-router";

import { api } from "../../utils/axios-instance";
import { makeBackgroundTailwindColor } from "../../utils/ui";

export default function PostSideMenu() {
  const navigate = useNavigate();
  const location = useLocation();
  const viewerPublicId = useSelector((state) => state.ui.publicId);
  const panelRef = useRef(null);
  const triggerRef = useRef(null);
  const closeButtonRef = useRef(null);
  const searchButtonRef = useRef(null);
  const searchInputRef = useRef(null);
  const resultsRef = useRef(null);
  const loadMoreRef = useRef(null);
  const closeTimerRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useLayoutEffect(() => {
    const header = document.getElementById("site-header");
    const trigger = triggerRef.current;
    if (!header || !trigger) return;

    // The fixed header can wrap on phones. Measure its real bottom instead of guessing its height.
    const positionTrigger = () => {
      trigger.style.top = `calc(${header.getBoundingClientRect().bottom}px + 1rem)`;
    };
    positionTrigger();
    const observer = new ResizeObserver(positionTrigger);
    observer.observe(header, { box: "border-box" });
    return () => observer.disconnect();
  }, []);

  // Debounce typing so user search does not request on every keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Clear the input and its debounced query so a new search starts blank.
  const resetSearch = useCallback(() => {
    setIsSearchOpen(false);
    setSearch("");
    setDebouncedSearch("");
  }, []);

  // Delay native hiding until the slide-out finishes; the popover itself is
  // absent from the top layer when closed, so it cannot cover the trigger.
  const closeMenu = useCallback((restoreFocus = true) => {
    setIsOpen(false);
    resetSearch();
    window.clearTimeout(closeTimerRef.current);
    if (restoreFocus) triggerRef.current?.focus();

    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 0
      : 300;
    closeTimerRef.current = window.setTimeout(() => {
      if (panelRef.current?.matches(":popover-open")) {
        panelRef.current.hidePopover();
      }
    }, delay);
  }, [resetSearch]);

  useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);

  // Manual popovers are non-modal, so explicitly support Escape and outside
  // pointer presses while leaving the rest of the page interactive.
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      closeMenu();
    };
    const handlePointerDown = (event) => {
      if (
        !panelRef.current?.contains(event.target) &&
        !triggerRef.current?.contains(event.target)
      ) {
        closeMenu(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isOpen, closeMenu]);

  const searchTerm = search.trim();
  const searchIsReady =
    isOpen &&
    isSearchOpen &&
    searchTerm.length >= 2 &&
    searchTerm === debouncedSearch;

  // Each term has its own cached pages. The server cursor selects the next page.
  const {
    data: searchPages,
    isPending: isSearchPending,
    isError: isSearchError,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: ["users", "search", "pages", debouncedSearch],
    initialPageParam: null,
    queryFn: async ({ pageParam, signal }) => {
      const response = await api.get("/user/search", {
        params: { q: debouncedSearch, cursor: pageParam ?? undefined },
        signal,
      });
      return response.data;
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: searchIsReady,
    staleTime: 30_000,
  });
  const users = searchPages?.pages.flatMap((page) => page.users) ?? [];

  // Watch the drawer's scroll area, not the page behind it. The same button
  // can load manually or retry if the next page failed.
  useEffect(() => {
    const root = resultsRef.current;
    const target = loadMoreRef.current;
    if (
      !searchIsReady ||
      !root ||
      !target ||
      !hasNextPage ||
      isFetching ||
      isSearchError ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          void fetchNextPage({ cancelRefetch: false });
        }
      },
      { root, rootMargin: "0px 0px 80px 0px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [searchIsReady, debouncedSearch, hasNextPage, isFetching, isSearchError, fetchNextPage]);

  const isFeedPage = location.pathname === "/post";
  const activeFeed = isFeedPage
    ? new URLSearchParams(location.search).get("feed") ?? "all"
    : null;

  const openMenu = () => {
    window.clearTimeout(closeTimerRef.current);
    if (!panelRef.current?.matches(":popover-open")) {
      panelRef.current?.showPopover();
    }
    // Paint the off-screen popover first, then slide it into view.
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setIsOpen(true);
        window.requestAnimationFrame(() => closeButtonRef.current?.focus());
      });
    });
  };

  const openSearch = () => {
    setIsSearchOpen(true);
    window.requestAnimationFrame(() => searchInputRef.current?.focus());
  };

  const cancelSearch = () => {
    resetSearch();
    // Wait for the navigation buttons to render before restoring focus.
    window.requestAnimationFrame(() => searchButtonRef.current?.focus());
  };

  const chooseFeed = (selectedFeed) => {
    if (selectedFeed === "following" && !viewerPublicId) {
      // The backend requires a viewer for Following; open login in place.
      const params = new URLSearchParams(location.search);
      params.set("auth", "login");
      navigate(location.pathname + "?" + params.toString() + location.hash);
      closeMenu();
      return;
    }

    // Retain post filters when changing feeds, but start on the first page.
    const params = new URLSearchParams(isFeedPage ? location.search : "");
    params.delete("auth");
    params.set("feed", selectedFeed);
    params.set("page", "1");
    navigate("/post?" + params.toString());
    closeMenu();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openMenu}
        aria-label="Open post navigation"
        aria-controls="post-side-menu"
        aria-expanded={isOpen}
        // Offset the mobile square by half its width; keep the full desktop button visible.
        className="fixed -left-4.5 top-32 z-40 flex size-9 items-center justify-center border-3 border-main-border bg-yellow p-0 text-black shadow-none hover:bg-pink hover:text-white focus-visible:outline-3 focus-visible:outline-offset-2 sm:left-1 sm:size-8 sm:shadow-sharp-r1"
      >
        {/* Push the icon into the visible half on mobile and center it on desktop. */}
        <svg
          aria-hidden="true"
          className="ml-auto size-4 shrink-0 sm:ml-0 sm:size-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="square"
        >
          <path d="M4 6H20 M4 12H20 M4 18H20" />
        </svg>
      </button>

      {/* A manual popover floats above the header and is truly hidden when closed. */}
      <aside
        ref={panelRef}
        id="post-side-menu"
        popover="manual"
        aria-labelledby="post-side-menu-title"
        aria-hidden={!isOpen}
        // The entire full-height panel slides, so no empty popover box is exposed.
        style={{ top: 0, bottom: 0, left: 0, right: "auto", height: "100dvh", maxHeight: "100dvh", transform: isOpen ? "translateX(0)" : "translateX(-100%)" }}
        className={
          "fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-[min(20rem,88vw)] max-w-none overflow-hidden border-r-3 border-main-border bg-main p-0 transition-transform duration-300 ease-in-out motion-reduce:transition-none " +
          (isOpen
            ? "pointer-events-auto"
            : "pointer-events-none")
        }
      >
        <nav
          aria-label="Post navigation"
          className="flex h-full min-h-0 w-full flex-col overflow-y-auto"
        >
          <div className="flex shrink-0 items-center justify-between border-b-3 border-main-border bg-yellow px-4 py-4">
            <h2
              id="post-side-menu-title"
              className="font-archivo-black text-2xl uppercase"
            >
              Explore
            </h2>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => closeMenu()}
              aria-label="Close post navigation"
              // Keep the close control compact on mobile and roomier on wider screens.
              className="flex size-7 items-center justify-center border-2 border-main-border bg-pink font-archivo-black text-base leading-none text-white hover:bg-black focus-visible:outline-3 focus-visible:outline-offset-2 sm:size-9 sm:text-lg"
            >
              ×
            </button>
          </div>

          {/* Search replaces the navigation options until it is canceled. */}
          {!isSearchOpen ? (
            <div className="flex flex-col gap-2 p-4 font-archivo-black uppercase">
              <button
                type="button"
                onClick={() => chooseFeed("all")}
                aria-current={activeFeed === "all" ? "page" : undefined}
                className={
                  "border-2 border-main-border px-3 py-2.5 text-left hover:bg-yellow hover:text-black focus-visible:outline-3 focus-visible:outline-offset-2 " +
                  (activeFeed === "all" ? "bg-pink text-white" : "bg-white")
                }
              >
                All posts
              </button>
              <button
                type="button"
                onClick={() => chooseFeed("following")}
                aria-current={activeFeed === "following" ? "page" : undefined}
                className={
                  "border-2 border-main-border px-3 py-2.5 text-left hover:bg-yellow hover:text-black focus-visible:outline-3 focus-visible:outline-offset-2 " +
                  (activeFeed === "following" ? "bg-pink text-white" : "bg-white")
                }
              >
                Following
              </button>
              <button
                ref={searchButtonRef}
                type="button"
                onClick={openSearch}
                className="border-2 border-main-border bg-white px-3 py-2.5 text-left hover:bg-yellow hover:text-black focus-visible:outline-3 focus-visible:outline-offset-2"
              >
                Search users
              </button>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col px-4 py-4">
              <div className="shrink-0">
                <button
                  type="button"
                  onClick={cancelSearch}
                  className="mb-3 block border-2 border-main-border bg-pink px-3 py-1.5 font-archivo-black text-sm text-white hover:bg-black focus-visible:outline-3 focus-visible:outline-offset-2"
                >
                  Cancel search
                </button>
                <label htmlFor="post-menu-user-query" className="font-jetbrains text-sm font-bold">
                  Name or username
                </label>
                <input
                  ref={searchInputRef}
                  id="post-menu-user-query"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  maxLength={40}
                  autoComplete="off"
                  placeholder="Search people..."
                  className="mt-2 w-full border-2 border-main-border bg-white px-3 py-2 font-jetbrains text-sm focus-visible:outline-3 focus-visible:outline-offset-2"
                />
              </div>

              {searchTerm.length < 2 ? (
                <p className="mt-3 font-jetbrains text-xs">Type at least 2 characters.</p>
              ) : !searchIsReady || isSearchPending ? (
                <p role="status" className="mt-3 font-jetbrains text-xs">
                  Searching...
                </p>
              ) : isSearchError && !searchPages ? (
                <p role="alert" className="mt-3 font-jetbrains text-xs">
                  Search unavailable. Please try again.
                </p>
              ) : users.length === 0 ? (
                <p role="status" className="mt-3 font-jetbrains text-xs">
                  No matching users.
                </p>
              ) : (
                <ul
                  key={debouncedSearch}
                  ref={resultsRef}
                  aria-label="Matching users"
                  tabIndex={0}
                  className="mt-3 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 [&>li]:shrink-0"
                >
                  {/* Keep rows from shrinking so the gap stays even as results load. */}
                  {users.map((user) => (
                    <li key={user.publicId}>
                      <Link
                        to={"/profile/" + user.publicId}
                        onClick={() => closeMenu()}
                        className="flex min-w-0 items-center gap-2 border-2 border-main-border bg-white p-2 hover:bg-yellow focus-visible:outline-3 focus-visible:outline-offset-2"
                      >
                        <span
                          className={
                            makeBackgroundTailwindColor(user.avatarColor) +
                            " flex size-9 shrink-0 items-center justify-center border-2 border-main-border font-archivo-black text-white"
                          }
                        >
                          {user.avatar?.url ? (
                            <img src={user.avatar.url} alt="" className="size-full object-cover" />
                          ) : (
                            user.username[0]?.toUpperCase()
                          )}
                        </span>
                        <span className="flex min-w-0 flex-col">
                          {user.name && (
                            <span className="truncate font-archivo font-bold">{user.name}</span>
                          )}
                          <span className="truncate font-jetbrains text-xs">
                            @{user.username}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                  {hasNextPage ? (
                    <li>
                      <button
                        ref={loadMoreRef}
                        type="button"
                        aria-disabled={isFetching}
                        onClick={() => {
                          if (!isFetching) void fetchNextPage({ cancelRefetch: false });
                        }}
                        className="w-full border-2 border-main-border px-2 py-1.5 font-jetbrains text-xs hover:bg-yellow focus-visible:outline-2 aria-disabled:opacity-60"
                      >
                        <span aria-live="polite">
                          {isFetchingNextPage
                            ? "Loading users…"
                            : isFetchNextPageError
                              ? "Retry loading users"
                              : "Load more users"}
                        </span>
                      </button>
                    </li>
                  ) : null}
                </ul>
              )}
            </div>
          )}
        </nav>
      </aside>
    </>
  );
}
