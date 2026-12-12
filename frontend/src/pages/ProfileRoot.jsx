import { Navigate, generatePath } from "react-router";
import { useSelector } from "react-redux";

export default function ProfileRootPage() {
  const publicId = useSelector((state) => state.ui.publicId);

  if (!publicId) {
    return <Navigate to="/auth?mode=login" replace />;
  }

  return (
    <Navigate
      to={generatePath("/profile/:publicId", {
        publicId,
      })}
      replace
    />
  );
}
