import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useSelector } from "react-redux";

import { api } from "../utils/axios-instance";

export default function useQueryPosts({
  types = [],
  page = 1,
  search = "",
  tag = "",
  sort = "newest",
  feed = "all",
  POSTS_PAGE_SIZE,
}) {
  const viewer = useSelector((state) => state.ui.publicId) ?? "guest";

  return useQuery({
    queryKey: [
      "posts",
      {
        types,
        feed,
        viewer,
        page,
        search,
        tag,
        sort,
      },
    ],
    queryFn: async () => {
      const params = {
        type: types.join(","),
        feed,
        page,
        limit: POSTS_PAGE_SIZE,
        search,
        tag: tag.join(","),
        sort,
      };

      const response = await api.get("/post/all", {
        params,
      });

      return response.data;
    },
    placeholderData: keepPreviousData,
  });
}
