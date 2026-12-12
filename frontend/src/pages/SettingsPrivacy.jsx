import { useQuery, useMutation } from "@tanstack/react-query";

import { api } from "../utils/axios-instance";
import { queryClient } from "../utils/http";

import Card from "../components/Card";

export default function SettingsPrivacyPage() {
  // Load existing values before rendering the uncontrolled switch inputs.
  const {
    data: settings,
    isPending: isPendingQuery,
    isError: isErrorQuery,
  } = useQuery({
    queryKey: ["settings", "privacy"],

    queryFn: async () => {
      const response = await api.get(`/user/me/settings/privacy`);
      return response.data.settings;
    },
  });

  // PATCH saves the two settings; invalidating both keys refreshes this form
  // and profile visibility data used elsewhere.
  const {
    mutate,
    isPending: isPendingMutation,
    isError: isErrorMutation,
    error,
  } = useMutation({
    mutationFn: async (settings) => {
      const response = await api.patch(`/user/me/settings/privacy`, settings);

      return response.data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["settings", "privacy"],
        }),

        // A visibility change can affect what profile/relationship views show.
        queryClient.invalidateQueries({
          queryKey: ["user", "profile"],
        }),
      ]);
    },
  });

  const handleOnSubmit = (evt) => {
    evt.preventDefault();

    // FormData omits unchecked checkboxes, so .has() maps each switch to an
    // explicit boolean/visibility value for the API.
    const formData = new FormData(evt.target);

    const settings = {
      // Unchecked checkboxes are absent from FormData
      profileVisibility: formData.has("profileVisibility")
        ? "public"
        : "private",

      emailNotifications: formData.has("emailNotifications"),
    };

    mutate(settings);
  };

  return (
    <form
      className="grid gap-y-8 mb-10"
      onSubmit={handleOnSubmit}
      method="PATCH"
      action="/settings/privacy"
    >
      <Card compactMobile headerBgColor="black" heading={"visibility"} bodyFont={"archivo"}>
        {isPendingQuery ? (
          <p>Loading settings...</p>
        ) : !isErrorQuery ? (
          <ul>
            <li className="mb-4 flex items-start gap-2 sm:items-stretch sm:gap-0">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="uppercase font-extrabold">public profile</span>
                <span className="text-gray contrast-5 text-sm font-extralight">
                  Anyone can see your followers, following, hobbies, and favourite topics.
                </span>
              </div>
              <label className="relative inline-flex shrink-0 cursor-pointer items-center">
                <input
                  name="profileVisibility"
                  id="profile-visibility"
                  value="profileVisibility"
                  defaultChecked={settings.profileVisibility === "public"}
                  type="checkbox"
                  role="switch"
                  className="peer sr-only"
                  aria-labelledby="public-profile-label"
                  aria-describedby="public-profile-description"
                />

                {/* Visual switch track and square slider. */}
                <span
                  aria-hidden="true"
                  className="
              relative
              h-8
              w-16
              border-3
              border-main-border
              bg-gray
              shadow-sharp-r1
              transition-colors
              before:absolute
              before:left-1
              before:top-1
              before:size-5
              before:border-2
              before:border-main-border
              before:bg-black
              before:content-['']
              before:transition-transform
              peer-checked:bg-yellow
              peer-checked:before:translate-x-8
              peer-focus-visible:outline-3
              peer-focus-visible:outline-offset-3
              peer-focus-visible:outline-pink
              peer-disabled:cursor-not-allowed
              peer-disabled:opacity-50
              motion-reduce:before:transition-none
            "
                />
              </label>
            </li>
            <li className="mb-4 flex items-start gap-2 sm:items-stretch sm:gap-0">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="uppercase font-extrabold">
                  email notifications
                </span>
                <span className="text-gray contrast-5 text-sm font-extralight">
                  Get notified by email when there's any activity related to you.
                </span>
              </div>
              <label className="relative inline-flex shrink-0 cursor-pointer items-center">
                <input
                  name="emailNotifications"
                  id="email-notifications"
                  value="emailNotifications"
                  defaultChecked={settings.emailNotifications}
                  type="checkbox"
                  role="switch"
                  className="peer sr-only"
                  aria-labelledby="email-notifications-label"
                  aria-describedby="email-notifications-description"
                />

                {/* Visual switch track and square slider. */}
                <span
                  aria-hidden="true"
                  className="
                  relative
                  h-8
                  w-16
                  border-3
                  border-main-border
                  bg-gray
                  shadow-sharp-r1
                  transition-colors
                  before:absolute
                  before:left-1
                  before:top-1
                  before:size-5
                  before:border-2
                  before:border-main-border
                  before:bg-black
                  before:content-['']
                  before:transition-transform
                  peer-checked:bg-yellow
                  peer-checked:before:translate-x-8
                  peer-focus-visible:outline-3
                  peer-focus-visible:outline-offset-3
                  peer-focus-visible:outline-pink
                  peer-disabled:cursor-not-allowed
                  peer-disabled:opacity-50
                  motion-reduce:before:transition-none
                "
                />
              </label>
            </li>
          </ul>
        ) : (
          <p>Could not load your privacy settings.</p>
        )}
      </Card>
      <Card compactMobile headerBgColor="black" bodyFont={"jetbrains"} bodyClass={"bg-gray"}>
        <span className={"text-gray contrast-5 font-extralight"}>
          We don't sell your data. We don't run ads. Your posts belong to you.
          Delete your account anytime to remove everything.
        </span>
      </Card>
      <button
        type="submit"
        disabled={isPendingMutation}
        className="py-2 uppercase bg-pink! text-white! font-extrabold border-main-border border-3 shadow-sharp-r1 hover:bg-black!"
      >
        {isPendingMutation ? "saving..." : "save privacy settings"}
      </button>
      {isErrorMutation && (
        <span role="alert">
          {error?.response?.data?.message ?? "Could not save privacy settings. Please try again."}
        </span>
      )}
    </form>
  );
}
