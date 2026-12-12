import { authActions } from "./auth-slice";
import { uiActions } from "./ui-slice";

import { api } from "../utils/axios-instance";
import { queryClient } from "../utils/http";

export const logout = () => {
  return async (dispatch) => {
    try {
      return await api.post("/auth/logout");
    } finally {
      // ADDED: Stop requests belonging to the previous user.
      await queryClient.cancelQueries();

      // ADDED: Remove all cached queries and mutations.
      queryClient.resetQueries();

      // Existing Redux authentication cleanup.
      dispatch(authActions.clearCredentials());
      dispatch(uiActions.clearState());
    }
  };
};
