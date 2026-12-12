export default function NotificationBell() {
  return (
    <div>
      <svg
        className="block size-full"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        style={{ opacity: "1" }}
        stroke="1"
      >
        <path
          fillRule="evenodd"
          d="M6.25 9a5.75 5.75 0 0 1 11.5 0v5.331l.164.288l1.215 2.131H4.871l1.215-2.131l.164-.288zM12 .75A8.25 8.25 0 0 0 3.75 9v4.669L1.634 17.38L.57 19.25h22.863l-1.066-1.87l-2.116-3.711V9A8.25 8.25 0 0 0 12 .75m-2 22.5h4v-2.5h-4z"
          clipRule="evenodd"
        />
      </svg>
    </div>
  );
}
