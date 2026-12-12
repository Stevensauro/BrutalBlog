import { Fragment } from "react";
import { Link } from "react-router";

export default function CommentBody({ body, replyToCommentId }) {
  // Older malformed comments may predate server validation; keep the thread usable.
  if (
    !Array.isArray(body?.content) ||
    body.content.some(
      (paragraph) =>
        paragraph?.type !== "paragraph" ||
        (paragraph.content !== undefined && !Array.isArray(paragraph.content)),
    )
  ) {
    return <p>Comment unavailable.</p>;
  }

  return body.content.map((paragraph, i) => (
    <p key={i}>
      {i === 0 && replyToCommentId && (
        <>
          <a href={`#${replyToCommentId}`} className="font-semibold underline">
            ↳ In reply to
          </a>{" "}
        </>
      )}
      {paragraph.content?.length ? (
        paragraph.content?.map((node, j) =>
          node?.type === "mention" &&
          typeof node.attrs?.id === "string" &&
          typeof node.attrs?.label === "string" ? (
            <Link key={j} to={`/profile/${node.attrs.id}`} className="mention">
              @{node.attrs.label}
            </Link>
          ) : node?.type === "text" && typeof node.text === "string" ? (
            <Fragment key={j}>{node.text}</Fragment>
          ) : null,
        )
      ) : (
        <br />
      )}
    </p>
  ));
}
