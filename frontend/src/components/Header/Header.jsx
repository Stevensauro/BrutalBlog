import "./Header.css";
import HeaderAuthNav from "./HeaderAuthNav";
import Logo from "./Logo";

export default function Header({className}) {

  return (
    <>
      <header id="site-header" className={`${className} bg-yellow flex flex-col items-center gap-1 px-3 pt-2 pb-1 sm:flex-row sm:justify-between sm:gap-2 sm:p-5 border-main-border border-b-3 fixed w-svw`}>
        <div className="font-archivo-black">
          <Logo />
        </div>
        <HeaderAuthNav/>
      </header>
    </>
  );
}
