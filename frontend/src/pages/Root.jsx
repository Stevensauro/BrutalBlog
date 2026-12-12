import { Outlet, useSearchParams } from "react-router";

import Header from "../components/Header/Header";
import AuthPage from "./Auth";

export default function RootLayout() {
  const [searchParams] = useSearchParams();
  const authMode = searchParams.get("auth");

  return (
    <>
      <Header className={`min-h-fit z-50`} />
      <div className="min-h-svh bg-main">
        <main className="mx-auto flex min-h-svh w-full max-w-[90rem] px-4 pt-32 sm:px-8">
          <Outlet />
        </main>
      </div>

      {["login", "signup", "reauth"].includes(authMode) && (
        <AuthPage mode={authMode} />
      )}
    </>
  );
}
