import { Link, NavLink } from "react-router";
import { useSelector } from "react-redux";

import "./Settings.css";

export default function SettingsHeader() {
  const publicId = useSelector((state) => state.ui.publicId);

  const navButtonsClass = ({ isActive, isLast }) => {
    return `block min-w-0 border-2 px-1 py-2 text-center text-xs sm:px-4 sm:text-base ${
      isLast ? "" : "border-r-0"
    } ${isActive ? "bg-black text-yellow" : "hover:bg-yellow"}`;
  };

  return (
    <section className="font-archivo-black uppercase">
      {/* Title gets its own row on phones; the two links share the next row. */}
      <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap sm:gap-0">
        <h1 className="order-1 w-full text-4xl sm:order-2 sm:w-auto sm:pl-4">
          settings
        </h1>
        <Link
          className="order-2 block min-w-0 flex-1 border-2 px-2 py-2 text-center text-xs hover:bg-yellow sm:order-1 sm:flex-none sm:px-4 sm:text-base"
          to={"/post"}
        >
          <span className="hidden sm:inline" aria-hidden="true">← </span>Back
        </Link>
        <Link
          className="order-3 block min-w-0 flex-1 border-2 bg-light-blue px-2 py-2 text-center text-xs shadow-sharp-r1 hover:bg-button-hover hover:text-light-blue sm:ml-auto sm:flex-none sm:px-4 sm:text-base"
          to={`/profile/${publicId}`}
        >
          <span className="sm:hidden">view profile</span>
          <span className="hidden sm:inline">view my Profile</span>
          <span className="hidden sm:inline" aria-hidden="true"> →</span>
        </Link>
      </div>

      <nav className="my-5 sm:my-7" aria-label="Settings sections">
        <ul className="grid grid-cols-3 grid-rows-1 shadow-sharp-r1">
          <li>
            <NavLink className={navButtonsClass} to={"/settings/profile"}>
              profile
            </NavLink>
          </li>
          <li>
            <NavLink className={navButtonsClass} to={"/settings/security"}>
              security
            </NavLink>
          </li>
          <li>
            <NavLink
              className={({ isActive }) =>
                navButtonsClass({ isActive, isLast: true })
              }
              to={"/settings/privacy"}
            >
              privacy
            </NavLink>
          </li>
        </ul>
      </nav>
    </section>
  );
}
