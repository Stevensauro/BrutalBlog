import { flip, shift } from "@floating-ui/dom";
import { ReactRenderer } from "@tiptap/react";

import DropdownList from "./DropdownList.jsx";

import { api } from "../../utils/axios-instance";

// Inside export default:
export default {
  char: "@",
  debounce: 200,
  items: async ({ query, signal }) => {
    const { data } = await api.get("/user/comment/mentions", {
      params: { q: query },
      signal,
    });
    return data.usersAt;
  },

  placement: "top-start",

  offset: { mainAxis: 8 },

  flip: false,

  floatingUi: {
    strategy: "fixed",
    middleware: [flip({ padding: 8 }), shift({ padding: 8 })],
  },

  // Dismiss the popup when clicking outside it (and outside the editor).
  dismissOnOutsideClick: true,

  render: () => {
    let component;
    let unmount = null;

    return {
      onStart: (props) => {
        component = new ReactRenderer(DropdownList, {
          props,
          editor: props.editor,
        });

        // Managed positioning: the plugin mounts the element into the container,
        // keeps it anchored to the cursor, and repositions it on scroll/resize.
        unmount = props.mount(component.element);
      },

      onUpdate(props) {
        component.updateProps(props);
      },

      onKeyDown(props) {
        if (props.event.key === "Escape") {
          component.destroy();

          return true;
        }

        return component.ref?.onKeyDown(props);
      },

      onExit() {
        unmount?.();
        component.destroy();
      },
    };
  },
};
