import { useSelector } from "react-redux";
import NotificationContainer from "../components/NotificationContainer";

export default function NotificationsPage() {
  const ui = useSelector((state) => state.ui);

  return <NotificationContainer loggedInPublicId={ui.publicId} isFullScreen />;
}
