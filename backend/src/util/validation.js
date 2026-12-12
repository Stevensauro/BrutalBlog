// CODEX PROPOSED: Reusable request-validation middleware
import { body, matchedData, validationResult } from "express-validator";

export function handleValidationErrors(req, res, next) {
  const result = validationResult(req);

  if (!result.isEmpty()) {
    const errors = result.array({ onlyFirstError: true }).map((error) => ({
      field: error.path,
      message: error.msg,
    }));

    return res.status(422).json({
      message: "Please check the information provided.",
      errors,
    });
  }

  // Contains only fields declared in the validation rules.
  req.validatedBody = matchedData(req, {
    locations: ["body"],
  });

  return next();
}

export const validateLogin = [
  body("email")
    .isString()
    .withMessage("Email must be text.")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("Email is required.")
    .isEmail()
    .withMessage("Please enter a valid email address.")
    .normalizeEmail(),

  body("password")
    .isString()
    .withMessage("Password must be text.")
    .bail()
    .notEmpty()
    .withMessage("Password is required."),

  handleValidationErrors,
];

export const validateVerificationToken = [
  body("token")
    .isString()
    .withMessage("Verification token is required.")
    .bail()
    // 32 random bytes encoded as base64url are exactly 43 characters.
    .matches(/^[A-Za-z0-9_-]{43}$/)
    .withMessage("Invalid verification link."),
  handleValidationErrors,
];

export const validateResendVerification = [
  body("email")
    .isString()
    .withMessage("Email must be text.")
    .bail()
    .trim()
    .isEmail()
    .withMessage("Please enter a valid email address.")
    .normalizeEmail(),
  handleValidationErrors,
];

export const validateReauth = [
  body("password")
    .isString()
    .withMessage("Password must be text.")
    .bail()
    .notEmpty()
    .withMessage("Password is required."),

  handleValidationErrors,
];

export const validateSignup = [
  body("username")
    .isString()
    .withMessage("Username must be text.")
    .bail()
    .trim()
    .isLength({ min: 3, max: 20 })
    .withMessage("Username must be between 3 and 20 characters."),

  body("email")
    .isString()
    .withMessage("Email must be text.")
    .bail()
    .trim()
    .isEmail()
    .withMessage("Please enter a valid email address.")
    .normalizeEmail(),

  body("password")
    .isString()
    .withMessage("Password must be text.")
    .bail()
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters."),

  handleValidationErrors,
];

export const validatePrivacySettings = [
  body("profileVisibility")
    .optional()
    .isIn(["public", "private"])
    .withMessage("Profile visibility must be public or private."),

  body("emailNotifications")
    .optional()
    .isBoolean({ strict: true })
    .withMessage("Email notifications must be true or false."),

  handleValidationErrors,
];

export const validateProfileSettings = [
  body("name")
    .optional()
    .isString()
    .withMessage("Name must be part of the settings object")
    .trim(),

  body("username")
    .isString()
    .withMessage("Usename must be part of the settings object")
    .trim(),

  // Profile saves must not silently accept an email; that has its own flow.
  body("email")
    .not()
    .exists()
    .withMessage("Change your email separately using the confirmation option."),

  body("hobbies").isArray().withMessage("Hobbies must be an array.").bail(),

  body("favouriteTopics")
    .isArray()
    .withMessage("Favourite Topics must be an array.")
    .bail(),

  body("bio")
    .optional()
    .isString()
    .withMessage("Bio must be text.")
    .bail()
    .trim(),

  body("avatarColor")
    .isString()
    .withMessage("Avatar color must be text.")
    .bail()
    .trim(),

  handleValidationErrors,
];

export const validateEmailChange = [
  body("email")
    .isString()
    .withMessage("Email must be text.")
    .bail()
    .trim()
    .isEmail()
    .withMessage("Enter a valid email.")
    .bail()
    .normalizeEmail(),
  handleValidationErrors,
];

export const validateNewPassword = [
  body("currentPassword")
    .isString()
    .withMessage("Password must be text.")
    .bail()
    .notEmpty()
    .withMessage("Password is required."),
  body("newPassword")
    .isString()
    .withMessage("New password must be text.")
    .bail()
    .notEmpty()
    .withMessage("New password is required.")
    .isLength({ min: 8 })
    .withMessage("New password must be at least 8 characters."),
  body("confirmNewPassword")
    .isString()
    .withMessage("Confirm new password must be text.")
    .bail()
    .notEmpty()
    .withMessage("Confirm new password is required.")
    .isLength({ min: 8 })
    .withMessage("Confirm new password must be at least 8 characters."),

  handleValidationErrors,
];
