import { useNavigate } from "react-router";

export default function Logo() {
  const navigate = useNavigate();

  return (
    <p
      id="logo-text"
      onClick={() => navigate("/post?page=1")}
      className="text-logo uppercase text-3xl font-extrabold tracking-tighter hover:underline underline-offset-4 decoration-4"
    >
      brutal<span className="text-pink">blog</span>
    </p>
  );
}
