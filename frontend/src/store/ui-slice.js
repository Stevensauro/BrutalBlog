import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  publicId: null,
  username: null,
  avatar: null,
  avatarColor: null,
};

const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    setState: (state, action) => {
      return action.payload;
    },
    setUsername: (state, action) => {
      state.username = action.payload.username;
    },
    setAvatar: (state, action) => {
      state.avatar = action.payload.avatar;
    },
    clearState: () => {
      return { ...initialState };
    },
  },
});

export const uiActions = uiSlice.actions;
export default uiSlice.reducer;
