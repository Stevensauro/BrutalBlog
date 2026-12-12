import { Outlet, redirect } from "react-router";
import SettingsHeader from "../components/Settings/SettingsHeader";

export default function SettingsRootPage() {
  return (
    <div className="flex-1">
      <SettingsHeader />
      <Outlet />
    </div>
  );
}

export function loader({ pattern }) {
  if (pattern === "/settings") return redirect("/settings/profile");
}
