import { useNavigate, useRouteError } from "react-router";

import Modal from "../components/Modal";
import Header from "../components/Header/Header";

export default function ErrorPage() {
  const padding = "py-5 px-6";
  const borderHeader = "border-main-border border-3";
  const borderBody = "border-main-border border-3 border-t-0";

  const navigate = useNavigate();
  const error = useRouteError();

  let title = "An error occurred!";
  let message = "Something went wrong!";

  if (error.status === 500) {
    message = error.data.message;
  }

  if (error.status === 404) {
    title = "Not found!";
    message = "Could not find resource or page.";
  }

  const handleOnClose = () => {
    navigate("../");
  };

  return (
    <>
      <Header />
      <Modal tailscaleMaxWidth="md">
        <div
          id="modal-header"
          className={`${padding} ${borderHeader} font-archivo-black uppercase flex justify-between text-xl font-bold bg-pink text-modal-title`}
        >
          <h2>{title}</h2>
          <button
            className="hover:text-main-text hover:cursor-pointer"
            onClick={handleOnClose}
          >
            ✕
          </button>
        </div>
        <div d="modal-body" className={`${padding} ${borderBody}`}>
          <p>{message}</p>

          <button className="px-4 py-2 shadow-sharp-r1 uppercase font-extrabold tracking-tighter">
            Try Again?
          </button>
        </div>
      </Modal>
    </>
  );
}
