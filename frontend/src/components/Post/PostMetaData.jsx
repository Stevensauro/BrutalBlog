export default function PostMetaData({ post, isCard }) {
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  const postTypeBg = (type) => {
    switch (type) {
      case "essay":
        return "bg-black";
      case "rant":
        return "bg-pink";
      case "tutorial":
        return "bg-light-blue";
      case "showcase":
        return "bg-purple text-white!";

      default:
        break;
    }
  };

  const date = new Date(post.createdAt);

  const [month, day, year] = [
    date.getMonth(),
    date.getDate(),
    date.getFullYear(),
  ];

  const renderedTags = post.tags.map((tag, idx) => {
    const randomNum = parseInt(idx * tag, 10);
    return isCard ? (
      <span
        className={`border border-gray contrast-10 font-light text-gray px-1.5 py-0.5 text-[0.6rem] ${idx - 1 !== post.tags.length ? "mr-2" : ""}`}
        key={post.author.username + tag + idx + randomNum}
      >
        #{tag}
      </span>
    ) : (
      <span
        className={`border-2 border-main-border font-medium text-black px-1.5 py-0.5 text-[0.6rem] ${idx - 1 !== post.tags.length ? "mr-2" : ""}`}
        key={post.author.username + tag + idx + randomNum}
      >
        #{tag}
      </span>
    );
  });

  return (
    <div className="font-jetbrains">
      <span
        className={`text-main text-[.7rem] ${postTypeBg(post.type)} uppercase px-2 py-1 mr-2`}
      >
        {post.type}
      </span>
      <span className="text-[.7rem] text-gray font-extralight contrast-5 mr-2">
        {`${monthNames[month]} ${day}, ${year}`}
      </span>
      {/* On phones, tags form their own wrapping row; desktop keeps them inline. */}
      {renderedTags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-y-2 sm:mt-0 sm:inline">
          {renderedTags}
        </div>
      )}
    </div>
  );
}
