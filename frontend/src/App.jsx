import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router";
import { Provider } from "react-redux";

import { queryClient } from "./utils/http";
import { router } from "./router/router";
import store from "./store/index";

export default function App() {
  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router}></RouterProvider>
      </QueryClientProvider>
    </Provider>
  );
}
