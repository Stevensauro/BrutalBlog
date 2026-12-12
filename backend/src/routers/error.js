import mongoose from "mongoose";

function handleMongooseErrors({ error, res }) {
  if (error instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(error.errors).map((fieldError) => ({
      field: fieldError.path,
      message: fieldError.message,
    }));

    return res.status(422).json({
      message: "Please check the information provided.",
      errors,
    });
  }

  // `unique: true` creates an index; it is not a Mongoose validator.
  if (error?.code === 11000) {
    const field = Object.keys(error.keyPattern ?? {})[0];
    const message =
      field === "email"
        ? "Email is already in use."
        : field === "username"
          ? "Username is already in use."
          : "Account information is already in use.";

    return res.status(409).json({
      message,
      // Known duplicate fields use the same { field, message } shape as 422s.
      ...(field === "email" || field === "username"
        ? { errors: [{ field, message }] }
        : {}),
    });
  }
}

export default function errorHandler(error, req, res, next) {
  const hasMongooseError =  handleMongooseErrors({ error, res });

  if(hasMongooseError){
    return hasMongooseError
  }

  const status = error.status ?? 500;

  // Keep unexpected error details in server logs, not in the client response.
  if (status === 500) {
    console.error("Unhandled backend error:", {
      method: req.method,
      route: req.route?.path,
      name: error.name,
      message: error.message,
      code: error.code ?? error.http_code,
      stack: error.stack,
    });
  }

  return res.status(status).json({
    message:
      status === 500
        ? "Something went wrong. Please try again."
        : error.message,
  });
}
