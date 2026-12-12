import { useDispatch, useSelector } from "react-redux";
import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import { api } from "../utils/axios-instance";
import { makeBackgroundTailwindColor, renderArrayValues } from "../utils/ui";
import { queryClient } from "../utils/http";

import Card from "../components/Card";
import { uiActions } from "../store/ui-slice";
import TrashIcon from "../components/Icons/TrashIcon";

// Partial input allows an unfinished entry (including one trailing space)
// while the user is still typing.
const partialPattern = /^(?:[A-Z0-9][a-zA-Z0-9]*(?: [a-zA-Z0-9]+)* ?)?$/;

// Completed hobby/topic entries cannot end with a space.
const completePattern = /^[A-Z0-9][a-zA-Z0-9]*(?: [a-zA-Z0-9]+)*$/;

const profileFieldNames = [
  "avatarColor",
  "name",
  "username",
  "bio",
  "email",
  "hobbies",
  "favouriteTopics",
];

// Express Validator and Mongoose can identify an entire field or one array item.
const matchesProfileField = (path, field) =>
  path === field ||
  path === `settings.${field}` ||
  path?.startsWith(`${field}.`) ||
  path?.startsWith(`${field}[`);

function FieldErrors({ field, errors }) {
  if (!errors.length) return null;

  return (
    <div
      id={`${field}-error`}
      role="alert"
      className="mt-2 text-sm text-red-600"
    >
      {errors.map(({ field: path, message }, index) => (
        <p key={`${path}-${index}`}>{message}</p>
      ))}
    </div>
  );
}

export default function SettingsProfilePage() {
  const ui = useSelector((state) => state.ui);
  const hobbiesInputRef = useRef();
  const topicsInputRef = useRef();
  const emailInputRef = useRef(null);
  const dispatch = useDispatch();

  const [avatarColor, setAvatarColor] = useState(ui.avatarColor);
  const [avatarProgress, setAvatarProgress] = useState(0);

  // null means "use fetched settings"; a local array means the user has edited
  // the chips and should see those edits before submitting.
  const [hobbies, setHobbies] = useState(null);
  const [hobbiesInput, setHobbiesInput] = useState("");

  const [topics, setTopics] = useState(null);
  const [topicsInput, setTopicsInput] = useState("");

  // The GET response fills the form after loading; this query has its own
  // cache key so profile settings do not overwrite privacy settings.
  const {
    data: settings,
    isPending: isPendingQuery,
    isError: isErrorQuery,
  } = useQuery({
    queryKey: ["settings", "profile"],

    queryFn: async () => {
      const response = await api.get(`/user/me/settings/profile`);
      return response.data.settings;
    },
  });

  // PATCH sends the edited settings. A successful response updates global
  // header/profile UI immediately, then invalidates cached settings/profile data.
  const {
    mutate: formMutate,
    isPending: isPendingFormMutation,
    isError: isErrorFormMutation,
    error: formError,
  } = useMutation({
    mutationFn: async (settings) => {
      const response = await api.patch(`/user/me/settings/profile`, settings);

      return response.data;
    },
    onSuccess: async ({ settings }) => {
      const { publicId, avatarColor, avatar, username } = settings;
      // Preserve the stable publicId when replacing header/user UI fields.
      dispatch(uiActions.setState({ publicId, username, avatar, avatarColor }));

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["settings", "profile"],
        }),

        // The profile page may display fields changed by these settings.
        queryClient.invalidateQueries({
          queryKey: ["user", "profile"],
        }),
      ]);
    },
  });

  const {
    mutate: requestEmailChange,
    data: emailChangeData,
    isPending: isPendingEmailChange,
    isError: isErrorEmailChange,
    error: emailChangeError,
    reset: resetEmailChange,
  } = useMutation({
    mutationFn: async (email) => {
      const response = await api.post("/user/me/email-change", { email });
      return response.data;
    },
    onSuccess: async () => {
      // The current login email stays put; refresh only the pending address.
      await queryClient.invalidateQueries({ queryKey: ["settings", "profile"] });
    },
  });

  const {
    mutate: avatarMutate,
    isPending: isPendingAvatarMutation,
    isError: isErrorAvatarMutation,
    error: avatarError,
  } = useMutation({
    mutationFn: async (file) => {
      // Multer's upload.single("avatar") expects this exact field name.
      const formData = new FormData();
      formData.append("avatar", file);

      const response = await api.patch("/user/me/avatar", formData, {
        // This tracks the file travelling from the browser to your backend.
        onUploadProgress: ({ loaded, total }) => {
          if (total) setAvatarProgress(Math.round((loaded / total) * 100));
        },
      });

      return response.data.avatar;
    },
    onSuccess: async (avatar) => {
      // Update the header immediately, then refresh cached profile data.
      dispatch(uiActions.setAvatar({ avatar }));

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["settings", "profile"] }),
        queryClient.invalidateQueries({ queryKey: ["user", "profile"] }),
      ]);
    },
  });

  const {
    mutate: deleteAvatarMutate,
    isPending: isPendingDeleteAvatarMutation,
    isError: isErrorDeleteAvatarMutation,
    error: avatarDeleteError,
  } = useMutation({
    mutationFn: async () => {
      // Multer's upload.single("avatar") expects this exact field name.
      const response = await api.delete("/user/me/avatar");

      return response.data.avatar;
    },
    onSuccess: async (avatar) => {
      // Update the header immediately, then refresh cached profile data.
      dispatch(uiActions.setAvatar({ avatar }));

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["settings", "profile"] }),
        queryClient.invalidateQueries({ queryKey: ["user", "profile"] }),
      ]);
    },
  });

  const handleOnChange = ({ inputType }) => {
    if (!inputType)
      throw new Error("make sure to set the input type to hobbies or topics");

    const rawValue =
      inputType === "hobbies"
        ? hobbiesInputRef.current.value
        : topicsInputRef.current.value;

    const nextValue = rawValue.replace(/(^| )[a-z]/g, (match) =>
      match.toUpperCase(),
    );

    // Ignore an intermediate value that does not fit the allowed entry shape.
    if (!partialPattern.test(nextValue)) {
      return;
    }

    inputType === "hobbies"
      ? setHobbiesInput(nextValue)
      : setTopicsInput(nextValue);
  };

  const handleOnKeyDown = (evt, { inputType }) => {
    if (!inputType)
      throw new Error("make sure to set the input type to hobbies or topics");

    const currentValues =
      inputType === "hobbies" ? displayedHobbies : displayedTopics;

    const currentValue =
      inputType === "hobbies"
        ? hobbiesInputRef.current.value
        : topicsInputRef.current.value;

    const verifiedValue =
      currentValue[currentValue.length - 1] === " "
        ? currentValue.slice(0, currentValue.length - 1)
        : currentValue;

    const normalizedValue = verifiedValue.toLowerCase();

    if (
      (currentValue[currentValue.length - 1] === " " ||
        currentValue.length === 0) &&
      evt.key === " "
    ) {
      return evt.preventDefault();
    }

    if (evt.key === "Enter" || evt.key === ",") {
      evt.preventDefault();
      if (verifiedValue.length >= 2) {
        if (
          currentValues.some((value) => value.toLowerCase() === normalizedValue)
        ) {
          // Keep your existing duplicate-handling behavior.
          return inputType === "hobbies"
            ? (setHobbiesInput(""), hobbiesInputRef.current.focus())
            : (setTopicsInput(""), topicsInputRef.current.focus());
        }

        if (!completePattern.test(verifiedValue)) {
          return;
        }

        if (inputType === "hobbies") {
          return (
            setHobbies([...displayedHobbies, verifiedValue]),
            setHobbiesInput(""),
            hobbiesInputRef.current.focus()
          );
        }

        setTopics([...displayedTopics, verifiedValue]);
        setTopicsInput("");
        topicsInputRef.current.focus();
      }
    }
  };

  const handleOnSubmit = (evt) => {
    evt.preventDefault();

    // FormData includes named form controls; chip arrays live in React state,
    // so add them explicitly to the request body before mutating.
    const formData = new FormData(evt.target);

    const settings = Object.fromEntries(formData);

    settings.hobbies = displayedHobbies;
    settings.favouriteTopics = displayedTopics;

    formMutate(settings);
  };

  const handlePreventEnterOnInput = (evt) => {
    return evt.key === "Enter" ? evt.preventDefault() : null;
  };

  const handleRequestEmailChange = () => {
    if (isPendingEmailChange) return;
    requestEmailChange(emailInputRef.current?.value ?? "");
  };

  const handleOnAvatarChange = (evt) => {
    const input = evt.currentTarget;
    const file = input.files?.[0];
    if (!file || isPendingAvatarMutation) return;

    setAvatarProgress(0);
    avatarMutate(file); // This starts the separate avatar request.
    input.value = ""; // Allows selecting the same file again after an error.
  };

  const handleOnDeleteAvatar = () => {
    if (!ui.avatar?.publicId) return;
    deleteAvatarMutate();
  };

  // Local edits take priority; otherwise show fe0tched values or an empty list.
  const displayedHobbies = hobbies ?? settings?.hobbies ?? [];
  const displayedTopics = topics ?? settings?.favouriteTopics ?? [];

  // 422 validation and 409 duplicate responses now share field-level errors.
  const formErrors = Array.isArray(formError?.response?.data?.errors)
    ? formError.response.data.errors
    : [];
  const errorsFor = (field) =>
    formErrors.filter((error) => matchesProfileField(error.field, field));
  const generalErrors = formErrors.filter(
    (error) =>
      !profileFieldNames.some((field) =>
        matchesProfileField(error.field, field),
      ),
  );
  const emailChangeErrors = Array.isArray(emailChangeError?.response?.data?.errors)
    ? emailChangeError.response.data.errors
    : [];
  const emailFieldErrors = emailChangeErrors.filter((error) =>
    matchesProfileField(error.field, "email"),
  );

  return (
    <form
      className="grid gap-y-8 mb-10"
      onSubmit={handleOnSubmit}
      method="PATCH"
      action="/settings/privacy"
    >
      {isPendingQuery ? (
        <p>Loading settings...</p>
      ) : !isErrorQuery ? (
        <>
          <Card
            compactMobile
            headerBgColor="black"
            heading={"profile picture"}
            bodyFont={"archivo"}
          >
            <div className="flex flex-col">
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-0">
                <div className="relative">
                  {ui.avatar?.url && (
                    <button
                      className="absolute -top-3 right-3.5 z-30 bg-pink! hover:bg-black! hover:text-pink!"
                      aria-label="remove-avatar"
                      onClick={handleOnDeleteAvatar}
                      disabled={isPendingDeleteAvatarMutation}
                    >
                      {isPendingDeleteAvatarMutation ? (
                        <span>...</span>
                      ) : (
                        <TrashIcon />
                      )}
                    </button>
                  )}

                  <label
                    id="user-profile-box"
                    htmlFor="avatar-upload"
                    className={`${makeBackgroundTailwindColor(avatarColor)}
                    group relative mr-0 flex size-20 shrink-0 cursor-pointer sm:mr-6
                    items-center justify-center overflow-hidden border-3 border-main-border
                    text-center has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2`}
                  >
                    <input
                      id="avatar-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,.jfif"
                      className="sr-only"
                      aria-label="Upload profile picture"
                      onChange={handleOnAvatarChange}
                    />
                    {ui.avatar?.url ? (
                      <img
                        src={ui.avatar.url}
                        alt=""
                        className="size-full object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="text-4xl font-extrabold text-white uppercase"
                      >
                        {ui.username?.[0] ?? "?"}
                      </span>
                    )}
                    <span
                      aria-hidden="true"
                      className={`absolute inset-0 flex items-center justify-center bg-black/60
                    text-xs font-bold text-white transition-opacity
                    ${
                      isPendingAvatarMutation
                        ? "opacity-100"
                        : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                    }`}
                    >
                      {isPendingAvatarMutation
                        ? avatarProgress < 100
                          ? `Uploading ${avatarProgress}%`
                          : "Processing..."
                        : ui.avatar?.url
                          ? "Change"
                          : "Upload"}
                    </span>
                  </label>
                </div>
                <span className="text-gray contrast-1 font-light">
                  Choose a color for your avatar or{" "}
                  <b>
                    <i>upload a picture</i>
                  </b>
                </span>
              </div>
              {isErrorAvatarMutation && (
                <p role="alert">
                  {avatarError?.response?.data?.message ??
                    "Avatar upload failed."}
                </p>
              )}
              {isErrorDeleteAvatarMutation && (
                <p role="alert">
                  {avatarDeleteError?.response?.data?.message ??
                    "Could not remove profile picture."}
                </p>
              )}
              <fieldset
                onKeyDown={(evt) => evt.preventDefault()}
                id="post-type"
                aria-invalid={errorsFor("avatarColor").length > 0}
                aria-describedby={
                  errorsFor("avatarColor").length
                    ? "avatarColor-error"
                    : undefined
                }
                className="text-xs flex items-center mt-5"
              >
                <legend className="sr-only">Blog type</legend>
                {/* Let avatar colors move to another row instead of widening the card. */}
                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                  <label
                    className="
                    transition-all
                    cursor-pointer
                    border-2
                    border-main-border
                    size-8
                    bg-black
                    hover:scale-115
                    has-checked:scale-115
                    has-checked:border-pink!
                    has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2
                  "
                  >
                    <input
                      className="sr-only"
                      onClick={(evt) => setAvatarColor(evt.currentTarget.value)}
                      type="radio"
                      name="avatarColor"
                      defaultChecked={settings.avatarColor === "black"}
                      value="black"
                    />
                  </label>
                  <label
                    className="
                    transition-all
                    cursor-pointer
                    border-2
                    border-main-border
                    size-8
                    bg-pink
                    hover:scale-115
                    has-checked:scale-115
                    has-checked:border-pink!
                    has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2
                  "
                  >
                    <input
                      className="sr-only"
                      onClick={(evt) => setAvatarColor(evt.currentTarget.value)}
                      type="radio"
                      name="avatarColor"
                      defaultChecked={settings.avatarColor === "pink"}
                      value="pink"
                    />
                  </label>
                  <label
                    className="
                    transition-all
                    cursor-pointer
                    border-2
                    border-main-border
                    size-8
                    bg-light-blue
                    hover:scale-115
                    has-checked:scale-115
                    has-checked:border-pink!
                    has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2
                  "
                  >
                    <input
                      onClick={(evt) => setAvatarColor(evt.currentTarget.value)}
                      className="sr-only"
                      defaultChecked={settings.avatarColor === "light-blue"}
                      type="radio"
                      name="avatarColor"
                      value="light-blue"
                    />
                  </label>
                  <label
                    className="
                    transition-all
                    cursor-pointer
                    border-2
                    border-main-border
                    size-8
                    bg-yellow
                    hover:scale-115
                    has-checked:scale-115
                    has-checked:border-pink!
                    has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2
                  "
                  >
                    <input
                      onClick={(evt) => setAvatarColor(evt.currentTarget.value)}
                      className="sr-only"
                      type="radio"
                      name="avatarColor"
                      defaultChecked={settings.avatarColor === "yellow"}
                      value="yellow"
                    />
                  </label>
                  <label
                    className="
                    transition-all
                    cursor-pointer
                    border-2
                    border-main-border
                    size-8
                    bg-purple
                    hover:scale-115
                    has-checked:scale-115
                    has-checked:border-pink!
                    has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2
                  "
                  >
                    <input
                      onClick={(evt) => setAvatarColor(evt.currentTarget.value)}
                      className="sr-only"
                      type="radio"
                      name="avatarColor"
                      defaultChecked={settings.avatarColor === "purple"}
                      value="purple"
                    />
                  </label>
                  <label
                    className="
                    transition-all
                    cursor-pointer
                    border-2
                    border-main-border
                    size-8
                    bg-green
                    hover:scale-115
                    has-checked:scale-115
                    has-checked:border-pink!
                    has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2
                  "
                  >
                    <input
                      onClick={(evt) => setAvatarColor(evt.currentTarget.value)}
                      className="sr-only"
                      type="radio"
                      name="avatarColor"
                      defaultChecked={settings.avatarColor === "green"}
                      value="green"
                    />
                  </label>
                  <label
                    className="
                    transition-all
                    cursor-pointer
                    border-2
                    border-main-border
                    size-8
                    bg-orange
                    hover:scale-115
                    has-checked:scale-115
                    has-checked:border-pink!
                    has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2
                  "
                  >
                    <input
                      onClick={(evt) => setAvatarColor(evt.currentTarget.value)}
                      className="sr-only"
                      type="radio"
                      name="avatarColor"
                      defaultChecked={settings.avatarColor === "orange"}
                      value="orange"
                    />
                  </label>
                  <label
                    className="
                    transition-all
                    cursor-pointer
                    border-2
                    border-main-border
                    size-8
                    bg-dark-blue
                    hover:scale-115
                    has-checked:scale-115
                    has-checked:border-pink!
                    has-focus-visible:outline-2
                    has-focus-visible:outline-offset-2
                  "
                  >
                    <input
                      onClick={(evt) => setAvatarColor(evt.currentTarget.value)}
                      className="sr-only"
                      type="radio"
                      name="avatarColor"
                      defaultChecked={settings.avatarColor === "dark-blue"}
                      value="dark-blue"
                    />
                  </label>
                </div>
              </fieldset>
              <FieldErrors
                field="avatarColor"
                errors={errorsFor("avatarColor")}
              />
            </div>
          </Card>
          <Card
            compactMobile
            headerBgColor="black"
            heading={"display info"}
            bodyFont={"jetbrains"}
          >
            <div className="grid min-w-0 gap-4">
              <div className="flex flex-col flex-1">
                <label
                  htmlFor="name"
                  className="uppercase text-xs font-bold tracking-widest mb-1.5"
                >
                  Name
                </label>
                <input
                  placeholder="No name set yet"
                  onKeyDown={handlePreventEnterOnInput}
                  defaultValue={settings.name}
                  type="text"
                  name="name"
                  id="name"
                  aria-invalid={errorsFor("name").length > 0}
                  aria-describedby={
                    errorsFor("name").length ? "name-error" : undefined
                  }
                  autoCorrect={"false"}
                  className="border-main-border min-w-0 w-full border-2 p-2 font-archivo text-xl text-black!"
                />
                <FieldErrors field="name" errors={errorsFor("name")} />
              </div>
              <div className="flex flex-col flex-1">
                <label
                  htmlFor="username"
                  className="uppercase text-xs font-bold tracking-widest mb-1.5"
                >
                  username
                </label>
                <input
                  onKeyDown={handlePreventEnterOnInput}
                  defaultValue={settings.username}
                  type="text"
                  name="username"
                  id="username"
                  aria-invalid={errorsFor("username").length > 0}
                  aria-describedby={
                    errorsFor("username").length ? "username-error" : undefined
                  }
                  autoCorrect={"false"}
                  className="border-main-border min-w-0 w-full border-2 p-2 font-archivo text-xl text-black!"
                />
                <FieldErrors field="username" errors={errorsFor("username")} />
              </div>
              <div className="flex flex-col flex-1">
                <label
                  htmlFor="bio"
                  className="uppercase text-xs font-bold tracking-widest mb-1.5"
                >
                  bio
                </label>
                <textarea
                  defaultValue={settings.bio}
                  placeholder="Tell them about yourself!"
                  type="text"
                  rows={3}
                  name="bio"
                  id="bio"
                  aria-invalid={errorsFor("bio").length > 0}
                  aria-describedby={
                    errorsFor("bio").length ? "bio-error" : undefined
                  }
                  autoCorrect={"false"}
                  spellCheck={"true"}
                  className="border-main-border min-w-0 w-full border-2 p-2 font-archivo bg-white text-xl text-black! resize-none"
                />
                <FieldErrors field="bio" errors={errorsFor("bio")} />
              </div>
              <div className="flex flex-col flex-1">
                <label
                  htmlFor="email"
                  className="uppercase text-xs font-bold tracking-widest mb-1.5"
                >
                  new email
                </label>
                <input
                  key={settings.pendingEmail ?? settings.email}
                  ref={emailInputRef}
                  onKeyDown={(evt) => {
                    if (evt.key === "Enter") {
                      evt.preventDefault();
                      handleRequestEmailChange();
                    }
                  }}
                  onChange={() => {
                    if (isErrorEmailChange || emailChangeData) resetEmailChange();
                  }}
                  defaultValue={settings.pendingEmail ?? ""}
                  placeholder="Enter a new email address"
                  type="email"
                  id="email"
                  aria-invalid={emailFieldErrors.length > 0}
                  aria-describedby={
                    emailFieldErrors.length ? "email-error" : undefined
                  }
                  autoCorrect={"false"}
                  className="border-main-border min-w-0 w-full border-2 p-2 font-archivo text-xl text-black!"
                />
                <FieldErrors field="email" errors={emailFieldErrors} />
                <p className="mt-2 text-sm">Current login email: {settings.email}</p>
                {settings.pendingEmail && !emailChangeData && (
                  <p role="status" className="mt-2 text-sm">
                    Change requested for {settings.pendingEmail}. If the link expired, request another one. Your current email still works.
                  </p>
                )}
                {emailChangeData && (
                  <p role="status" className="mt-2 text-sm">
                    {emailChangeData.message}
                  </p>
                )}
                {isErrorEmailChange && emailFieldErrors.length === 0 && (
                  <div role="alert" className="mt-2 text-sm text-red-600">
                    <p>
                      {emailChangeError?.response?.data?.message ??
                        "Could not request the email change. Please try again."}
                    </p>
                    {emailChangeError?.response?.data?.code === "REAUTH_REQUIRED" && (
                      <Link to="?auth=reauth" className="underline font-bold">
                        Confirm your password
                      </Link>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleRequestEmailChange}
                  disabled={isPendingEmailChange}
                  className="mt-3 w-full border-2 border-main-border bg-yellow! px-3 py-2 text-center font-archivo text-sm font-extrabold uppercase text-black! hover:bg-pink! disabled:opacity-50 sm:w-fit sm:text-base"
                >
                  {isPendingEmailChange ? "Sending..." : "Send confirmation email"}
                </button>
              </div>
            </div>
          </Card>
          <Card
            compactMobile
            headerBgColor="black"
            heading={"hobbies"}
            bodyFont={"archivo"}
          >
            <div className="flex flex-col gap-4">
              <ul className="flex flex-wrap gap-3 ">
                {renderArrayValues(displayedHobbies, setHobbies, "yellow")}
              </ul>
              <input
                ref={hobbiesInputRef}
                onChange={() => handleOnChange({ inputType: "hobbies" })}
                onKeyDown={(evt) =>
                  handleOnKeyDown(evt, { inputType: "hobbies" })
                }
                placeholder="Add hobby, press Enter or use a comma to add one"
                type="text"
                value={hobbiesInput}
                name="hobbies"
                id="hobbies"
                aria-invalid={errorsFor("hobbies").length > 0}
                aria-describedby={
                  errorsFor("hobbies").length ? "hobbies-error" : undefined
                }
                autoCorrect={"true"}
                spellCheck={"true"}
                className="border-main-border min-w-0 w-full border-2 p-2 font-archivo text-xl text-black!"
              />
              <FieldErrors field="hobbies" errors={errorsFor("hobbies")} />
            </div>
          </Card>
          <Card
            compactMobile
            headerBgColor="pink"
            headerTextColor="white"
            heading={"favourite topics"}
            bodyFont={"archivo"}
          >
            <div className="flex flex-col gap-4">
              <ul className="flex flex-wrap gap-3 ">
                {renderArrayValues(displayedTopics, setTopics, "pink")}
              </ul>
              <input
                ref={topicsInputRef}
                onChange={() => handleOnChange({ inputType: "topics" })}
                onKeyDown={(evt) =>
                  handleOnKeyDown(evt, { inputType: "topics" })
                }
                placeholder="Add topic, press Enter or use a comma to add one"
                type="text"
                value={topicsInput}
                name="favouriteTopics"
                id="favouriteTopics"
                aria-invalid={errorsFor("favouriteTopics").length > 0}
                aria-describedby={
                  errorsFor("favouriteTopics").length
                    ? "favouriteTopics-error"
                    : undefined
                }
                autoCorrect={"true"}
                spellCheck={"true"}
                className="border-main-border min-w-0 w-full border-2 p-2 font-archivo text-xl text-black!"
              />
              <FieldErrors
                field="favouriteTopics"
                errors={errorsFor("favouriteTopics")}
              />
            </div>
          </Card>
          <button
            type="submit"
            disabled={isPendingFormMutation}
            className="py-2 uppercase bg-pink! text-white! font-extrabold border-main-border border-3 shadow-sharp-r1 hover:bg-black!"
          >
            {isPendingFormMutation ? "saving..." : "save profile settings"}
          </button>
          {isErrorFormMutation &&
            (formErrors.length === 0 || generalErrors.length > 0) && (
              <div role="alert" className="text-sm text-red-600">
                {generalErrors.length > 0
                  ? generalErrors.map(({ field, message }, index) => (
                      <p key={`${field}-${index}`}>{message}</p>
                    ))
                  : (formError?.response?.data?.message ??
                    "Could not save profile settings. Please try again.")}
              </div>
            )}
        </>
      ) : (
        <p>Could not load your privacy settings.</p>
      )}
    </form>
  );
}
