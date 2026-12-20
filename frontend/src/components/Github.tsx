import { FaGithub } from "react-icons/fa";

export default function Github({ link }: { link: string }) {
  return (
    <a
      className="icon-link-small"
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="View source on GitHub"
      title="View source on GitHub"
    >
      <FaGithub />
    </a>
  );
}
