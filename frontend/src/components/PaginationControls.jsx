const LeftIcon = (props) => (
  <div className="size-4 m-auto">
    <svg
      className="block size-full"
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      {...props}
    >
      <path
        fill="currentColor"
        d="m4.431 12.822l13 9A1 1 0 0 0 19 21V3a1 1 0 0 0-1.569-.823l-13 9a1.003 1.003 0 0 0 0 1.645"
      />
    </svg>
  </div>
);

const RightIcon = (props) => (
  <div className="size-4 m-auto">
    <svg
      className="block size-full"
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      {...props}
    >
      <path
        fill="currentColor"
        d="M5.536 21.886a1 1 0 0 0 1.033-.064l13-9a1 1 0 0 0 0-1.644l-13-9A1 1 0 0 0 5 3v18a1 1 0 0 0 .536.886"
      />
    </svg>
  </div>
);

export default function PaginationControls({
  currentPage = null,
  totalPages = null,
  handlePagination,
}) {
  const renderPageButtons = () => {
    const previousPage = Math.max(currentPage - 1, 0);
    const nextPage = Math.min(currentPage + 1, totalPages);

    const lastPage = totalPages;
    const firstPage = 1;

    return (
      <>
        {firstPage < previousPage && (
          <>
            <button
              className="bg-gray border-2 size-8"
              onClick={() =>
                handlePagination({ goNext: true, pageNumber: firstPage })
              }
            >
              {firstPage}
            </button>
            <span className="self-end">...</span>
          </>
        )}
        {totalPages >= 3 && currentPage === totalPages && (
          <button
            className="bg-gray border-2 size-8"
            onClick={() =>
              handlePagination({
                goPrevious: true,
                pageNumber: previousPage - 1,
              })
            }
          >
            {previousPage - 1}
          </button>
        )}
        {previousPage < currentPage && previousPage !== 0 && (
          <button
            className="bg-gray border-2 size-8"
            onClick={() =>
              handlePagination({ goPrevious: true, pageNumber: previousPage })
            }
          >
            {previousPage}
          </button>
        )}
        <button id="current-page-button" className="border-2 size-8 bg-yellow">
          {currentPage}
        </button>
        {nextPage > currentPage && nextPage <= totalPages && (
          <button
            className="bg-gray border-2 size-8"
            onClick={() => handlePagination({ goNext: true, currentPage })}
          >
            {nextPage}
          </button>
        )}
        {totalPages >= 3 && currentPage === 1 && (
          <button
            className="bg-gray border-2 size-8"
            onClick={() =>
              handlePagination({ goNext: true, pageNumber: nextPage + 1 })
            }
          >
            {nextPage + 1}
          </button>
        )}
        {nextPage < lastPage && (
          <>
            <span className="self-end">...</span>
            <button
              className="bg-gray border-2 size-8"
              onClick={() =>
                handlePagination({ goNext: true, pageNumber: lastPage })
              }
            >
              {lastPage}
            </button>
          </>
        )}
      </>
    );
  };

  return (
    <div className="m-auto font-extrabold">
      <div className="flex gap-2 justify-around">
        <button
          disabled={!(currentPage > 1)}
          className="bg-gray border-2 size-8 disabled:opacity-50"
          onClick={() => handlePagination({ goPrevious: true, currentPage })}
        >
          <LeftIcon />
        </button>
        {renderPageButtons()}
        <button
          disabled={!(currentPage < totalPages)}
          className="bg-gray border-2 size-8 disabled:opacity-50"
          onClick={() => handlePagination({ goNext: true, currentPage })}
        >
          <RightIcon />
        </button>
      </div>
    </div>
  );
}
