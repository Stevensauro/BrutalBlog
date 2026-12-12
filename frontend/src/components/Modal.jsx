import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export default function Modal({ children, onClose, labelledBy, tailscaleMaxWidth = "sm", compactOnMobile = false }) {
  const dialog = useRef();

  let maxWidth;

  switch (tailscaleMaxWidth) {
    case "md":
      maxWidth = "w-md max-w-md";
      break;
    case "lg":
      maxWidth = "w-lg max-w-lg";
      break;
    case "xl":
      maxWidth = "w-xl max-w-xl";
      break;

    default:
      maxWidth = "w-sm max-w-sm";
      break;
  }

  // Every shared dialog keeps a phone gutter and scrolls when taller than the viewport.
  const viewportLayout =
    "max-sm:w-[calc(100vw_-_1.5rem)] max-h-[calc(100dvh_-_1.5rem)] overflow-y-auto";
  // Auth dialogs alone opt out of the sharp shadow on phones.
  const mobileShadow = compactOnMobile ? "max-sm:shadow-none" : "";

  useEffect(() => {
    // Using useEffect to sync the Modal component with the DOM Dialog API
    // This code will open the native <dialog> via it's built-in API whenever the <Modal> component is rendered
    const modal = dialog.current;
    modal.showModal();

    return () => {
      modal.close(); // needed to avoid error being thrown
    };
  }, []);

  // Cleanup also calls close(), so only treat user cancellation as dismissal.
  // labelledBy gives screen readers the visible heading as the dialog name.
  return createPortal(
    <dialog
      id="page-modal"
      ref={dialog}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        if (onClose) {
          event.preventDefault();
          onClose();
        }
      }}
      className={`${maxWidth} ${viewportLayout} ${mobileShadow} self-center justify-self-center shadow-sharp-r2 bg-main border-main-border border-t-3 border-b-3 text-main-text`}
    >
      <div>{children}</div>
    </dialog>,
    document.getElementById("modal"),
  );
}
