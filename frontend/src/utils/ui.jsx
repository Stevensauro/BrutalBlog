export const makeBackgroundTailwindColor = (color) => {
  switch (color) {
    case "black":
      return "bg-black";

    case "pink":
      return "bg-pink";

    case "light-blue":
      return "bg-light-blue";

    case "dark-blue":
      return "bg-dark-blue";

    case "yellow":
      return "bg-yellow";

    case "purple":
      return "bg-purple";

    case "green":
      return "bg-green";

    case "orange":
      return "bg-orange";

    default:
      return null;
  }
};

export const resetWindowOnClick = () => {
  return window.scrollTo({
    top: 0,
    left: 0,
    behavior: "auto",
  });
};

export const renderArrayValues = (arr, setArrFunc, color) => {
  let containerConfig = "";
  let buttonConfig = "";

  switch (color) {
    case "yellow":
      containerConfig = "bg-yellow border-main-border";
      buttonConfig = "hover:text-red-600!";
      break;

    case "pink":
      containerConfig = "text-pink border-pink!";
      buttonConfig = "text-pink! hover:text-black!";
      break;

    default:
      break;
  }

  const mappedValues = arr.map((value) => {
    const handleOnDeleteTag = (evt) => {
      if (setArrFunc)
        return setArrFunc(
          arr.filter(
            (filteredValue) =>
              filteredValue !== evt.currentTarget.parentNode.id,
          ),
        );

      return null;
    };

    return (
      <li
        id={value}
        key={value}
        className={`p-2 border-2 text-sm font-bold ${containerConfig}`}
      >
        <span className={setArrFunc ? "mr-2" : ""}>{value}</span>
        {setArrFunc && (
          <button
            type="button"
            onClick={handleOnDeleteTag}
            className={`${buttonConfig} bg-transparent! transition-none!`}
          >
            ×
          </button>
        )}
      </li>
    );
  });

  return mappedValues;
};

export const renderNotificationTypeTag = ({ type, className }) => {
  let containerConfig = "uppercase font-jetbrains";
  let textContet = "";

  if(
    type === "follow_request" ||
    type === "started_following" ||
    type === "new_follower"
  ){     
      containerConfig = containerConfig + " bg-yellow";
      textContet = "follow";
  }

  if(
    type === "new_comment"
  ){     
      containerConfig = containerConfig + " bg-light-blue";
      textContet = "comment";
  }

  if(
    type === "comment_reply"
  ){     
      containerConfig = containerConfig + " bg-purple";
      textContet = "reply";
  }

  if(
    type === "comment_like"
  ){     
      containerConfig = containerConfig + " bg-black text-yellow";
      textContet = "like";
  }

  if(
    type === "mention"
  ){     
      containerConfig = containerConfig + " bg-pink text-white";
      textContet = "mention";
  }

  return (
    <span className={`${className} ${containerConfig}`}>{textContet}</span>
  );
};

export const timePassed = ({ createdAt }) => {
  const startDate = new Date(createdAt);
  const seconds = Math.floor(
    Math.floor((Date.now() - startDate.valueOf()) / 1000),
  );

  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const months = Math.floor(days / 30);
  const years = Math.floor(months / 12);

  if (months >= 12) {
    return months < 24 ? `${years} year` : `${years} years`;
  }

  if (days >= 31) {
    return days < 61 ? `${months} month` : `${months} months`;
  }

  if (hours >= 24) {
    return hours < 48 ? `yesterday` : `${days} days`;
  }

  if (hours >= 1) {
    return `${hours} hr`;
  }

  if (minutes >= 1) {
    return `${minutes} min`;
  }

  return `${seconds} sec`;
};
