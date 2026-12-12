import { useMutation, useQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { Link, useNavigate } from "react-router";

import { api } from "../utils/axios-instance.js";
import { queryClient } from "../utils/http.js";

export default function PostDraftsPage() {
  const navigate = useNavigate();
  const publicId = useSelector((state) => state.ui.publicId);
  const { mutate: createDraft, isPending: isCreatingDraft, error: createDraftError } = useMutation({
    mutationFn: async () => {
      const { data } = await api.post("/post/drafts");
      return data.draft;
    },
    onSuccess: (draft) => {
      queryClient.invalidateQueries({ queryKey: ["posts", "drafts"] });
      navigate(`/post/drafts/${draft._id}/edit`);
    },
  });
  const { data: drafts = [], isPending, isError } = useQuery({
    // Keep private draft cache data separate across signed-in accounts.
    queryKey: ["posts", "drafts", publicId],
    queryFn: async () => {
      const { data } = await api.get("/post/drafts");
      return data.drafts;
    },
    enabled: Boolean(publicId),
  });

  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b-3 pb-4">
        <h1 className="font-archivo-black text-3xl uppercase">Your drafts</h1>
        <button type="button" disabled={isCreatingDraft} onClick={() => createDraft()} className="border-2 bg-yellow px-4 py-2 font-archivo-black text-sm uppercase shadow-sharp-r1 hover:bg-pink hover:text-white disabled:opacity-50">
          {isCreatingDraft ? "Creating..." : "+ New post"}
        </button>
      </div>

      {createDraftError ? <p role="alert" className="mb-3 font-jetbrains text-red-600">Could not create a draft.</p> : null}
      {isPending ? <p className="font-jetbrains">Loading drafts...</p> : null}
      {isError ? <p role="alert" className="font-jetbrains text-red-600">Could not load drafts.</p> : null}
      {!isPending && !isError && drafts.length === 0 ? (
        <p className="border-2 border-dashed p-6 font-jetbrains">No drafts yet. Start a post and it will appear here.</p>
      ) : null}

      {!isPending && !isError ? (
        <ul className="grid gap-3">
          {drafts.map((draft) => (
            <li key={draft._id}>
              <Link
                to={`/post/drafts/${draft._id}/edit`}
                className="flex flex-wrap items-center justify-between gap-2 border-2 bg-main px-4 py-3 shadow-sharp-r1 hover:bg-yellow focus-visible:outline-3 focus-visible:outline-offset-2"
              >
                <span className="font-archivo-black uppercase">{draft.title || "Untitled draft"}</span>
                <span className="font-jetbrains text-xs uppercase">
                  {draft.type || "No type"} · Updated {new Date(draft.updatedAt).toLocaleDateString()}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
