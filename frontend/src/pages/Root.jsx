import { Outlet, useSearchParams } from "react-router";

import Header from "../components/Header/Header";
import AuthPage from "./Auth";

export default function RootLayout() {
  const [searchParams] = useSearchParams();
  const authMode = searchParams.get("auth");

  return (
    <>
      <Header className={`min-h-fit z-50`} />
      <main className="bg-main min-h-svh px-4 pt-32 sm:px-8 flex">
        <Outlet />
      </main>

      {["login", "signup", "reauth"].includes(authMode) && (
        <AuthPage mode={authMode} />
      )}
    </>
  );
}
