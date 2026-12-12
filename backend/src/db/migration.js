import User from "../models/user.js";
import Post from "../models/post.js";

export async function markExistingUsersEmailVerified() {
  const now = new Date();
  // This function is intentionally not called at server startup: run it once
  // against the intended database after checking the selected account policy.
  // Run once before enforcing verification for old accounts. $ne excludes
  // newly signed-up users, whose emailVerificationRequired is explicitly true.
  // MongoDB matches missing fields with emailVerifiedAt: null as well.
  const result = await User.updateMany(
    { emailVerificationRequired: { $ne: true }, emailVerifiedAt: null },
    { $set: { emailVerificationRequired: true, emailVerifiedAt: now } },
  );
  return result.modifiedCount;
}

import { createExcerpt } from "../util/markdownParser.js";
import { createSlug } from "../models/post.js";

const defaultSettings = {
  theme: "light",
  emailNotifications: true,
  profileVisibility: "private",
  avatarColor: "black",
};

export const updateUsersWithMissingData = async (
  userObject = { type: null, defaultValue: null },
) => {
  if (!userObject.type) throw new Error("Make sure type");

  const validTypes = ["settings", "bio"];

  if (!validTypes.includes(userObject.type))
    throw new Error("Not a valid type for user schema");

  const lookupValue =
    userObject.type === "settings"
      ? {
          $or: [
            { [userObject.type]: { $exists: false } },
            { [userObject.type]: defaultSettings },
          ],
        }
      : {
          [userObject.type]: {
            $exists: false,
          },
        };

  if (!defaultValue) throw new Error("Make sure a value is set");

  const result = await User.updateMany(
    lookupValue,
    {
      $set: {
        [userObject.type]: userObject.defaultValue,
      },
    },
    {
      runValidators: true,
    },
  );

  console.log(`Updated ${result.modifiedCount} users.`);
};

export async function backfillPostMissingData({ type = null }) {
  const validTypes = ["excerpt", "slug"];

  if (!validTypes.includes(type))
    throw new Error("Not a valid type for user schema");

  const posts = await Post.find({
    $or: [{ [type]: { $exists: false } }, { [type]: null }, { [type]: "" }],
  });

  // ADDED: Use for...of so every asynchronous save is awaited.
  for (const post of posts) {
    if (type === "excerpt") post.excerpt = createExcerpt(post.content, 100);
    if (type === "slug") {
      const titleSlug = createSlug(post.title) || "post";

      // The ObjectId remains the same throughout the post's lifetime.
      post.slug = `${titleSlug}-${post._id.toString()}`;
    }
    await post.save();
  }

  console.log(`Generated ${type}s for ${posts.length} posts.`);
}
