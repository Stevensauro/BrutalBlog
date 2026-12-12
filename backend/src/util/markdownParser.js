import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkDirective from "remark-directive";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import { SKIP, visit } from "unist-util-visit";

// Build the Markdown parser once; createExcerpt can reuse it for every post.
const markdownParser = unified()
  .use(remarkParse)
  .use(remarkDirective)
  .use(remarkFrontmatter)
  .use(remarkGfm);

// Set holds unique node types and makes .has(node.type) a membership check.
// These nodes should not contribute text (including text inside their children).
const skippedNodeTypes = new Set([
  "image",
  "imageReference",
  "code",
  "inlineCode",
  "html",
  "yaml",
  "toml",
  "leafDirective",
  "containerDirective",
  "textDirective",
  "table",
  "list"
]);

export function createExcerpt(markdown, maximumLength = 100) {
  if (typeof markdown !== "string") {
    return "";
  }

  const tree = markdownParser.parse(markdown);
  const textParts = [];

  visit(tree, (node) => {
    if (node.type === "heading" && node.depth === 1) {
      return SKIP;
    }

    // Returning SKIP tells the tree visitor not to descend into this node.
    if (skippedNodeTypes.has(node.type)) {
      return SKIP;
    }

    // Only text nodes contribute to the plain-text excerpt.
    if (node.type === "text") {
      textParts.push(node.value);
    }
  });

  const plainText = textParts.join(" ").replace(/\s+/g, " ").trim();
  // Array.from iterates Unicode code points, avoiding a split inside a surrogate pair.
  const characters = Array.from(plainText);

  if (characters.length <= maximumLength) {
    return plainText;
  }

  // Reserve one character for the ellipsis so the result fits maximumLength.
  return `${characters
    .slice(0, maximumLength - 1)
    .join("")
    .trimEnd()}…`;
}
