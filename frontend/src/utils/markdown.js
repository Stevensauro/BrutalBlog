import { visit } from "unist-util-visit";

const youtubeIdPattern = /^[A-Za-z0-9_-]{11}$/;
const imageSizes = new Set(["sm", "md", "lg", "full"]);
const imageAlignments = new Set(["center", "left", "right"]);
export const POST_IMAGE_SAMPLE_TEXT =
  "Replace this sample paragraph with your own text. It wraps beside the image.";

// Both image dialogs use the same Markdown template and wrap-ending marker.
export function buildPostImageMarkdown({ url, alt, size = "md", align = "center" }) {
  const imageUrl = new URL(url);
  if (imageUrl.protocol !== "https:") throw new Error("Image URL must use HTTPS.");

  const safeSize = imageSizes.has(size) ? size : "md";
  const safeAlign =
    safeSize === "full" ? "center" : imageAlignments.has(align) ? align : "center";
  const safeAlt = String(alt ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]");
  const imageDirective = `::image[${safeAlt}]{src=${JSON.stringify(imageUrl.href)} size=${safeSize} align=${safeAlign}}`;

  if (safeAlign === "center") return imageDirective;
  return `${imageDirective}\n\n${POST_IMAGE_SAMPLE_TEXT}\n\n::image-end`;
}

// Render only our known image layout options, never user-provided CSS classes.
export function remarkPostImage() {
  return (tree) => {
    visit(tree, "leafDirective", (node) => {
      if (node.name === "image-end") {
        // This invisible block clears a preceding left/right floated image.
        node.data = { hName: "div", hProperties: { dataImageEnd: "true" } };
        node.children = [];
        return;
      }
      if (node.name !== "image") return;

      const { src, size, align } = node.attributes ?? {};
      let imageUrl;
      try {
        imageUrl = new URL(src);
        if (imageUrl.protocol !== "https:") throw new Error("Unsupported image URL.");
      } catch {
        node.data = { hName: "p" };
        node.children = [{ type: "text", value: "Invalid image URL." }];
        return;
      }

      const safeSize = imageSizes.has(size) ? size : "md";
      const safeAlign =
        safeSize === "full" ? "center" : imageAlignments.has(align) ? align : "center";

      node.data = {
        hName: "img",
        hProperties: {
          src: imageUrl.href,
          alt: node.children.map((child) => child.value ?? "").join(""),
          dataImageSize: safeSize,
          dataImageAlign: safeAlign,
        },
      };
      node.children = [];
    });
  };
}

export function getYouTubeVideoId(value) {
  if (typeof value !== "string") {
    return null;
  }

  try {
    const url = new URL(value.trim());
    const hostname = url.hostname.toLowerCase();

    let videoId = null;

    // ADDED: https://youtu.be/VIDEO_ID
    if (hostname === "youtu.be") {
      videoId = url.pathname.split("/").filter(Boolean)[0];
    }

    // ADDED: Standard YouTube hosts.
    if (
      hostname === "youtube.com" ||
      hostname === "www.youtube.com" ||
      hostname === "m.youtube.com" ||
      hostname === "music.youtube.com"
    ) {
      // https://youtube.com/watch?v=VIDEO_ID
      if (url.pathname === "/watch") {
        videoId = url.searchParams.get("v");
      } else {
        // Supports /shorts/, /embed/, and /live/.
        const match = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/);

        videoId = match?.[1] ?? null;
      }
    }

    // ADDED: Validate the extracted value.
    return youtubeIdPattern.test(videoId ?? "") ? videoId : null;
  } catch {
    return null;
  }
}

export default function remarkYouTube() {
  return (tree) => {
    visit(tree, "leafDirective", (node) => {
      if (node.name !== "youtube") {
        return;
      }

      const videoId = node.attributes?.videoId;

      // ADDED: Never accept an arbitrary iframe URL.
      if (!youtubeIdPattern.test(videoId ?? "")) {
        node.data = {
          hName: "p",
        };

        node.children = [
          {
            type: "text",
            value: "Invalid YouTube video.",
          },
        ];

        return;
      }

      // ADDED: Construct the trusted embed URL ourselves.
      node.data = {
        hName: "iframe",
        hProperties: {
          src: `https://www.youtube-nocookie.com/embed/${videoId}`,
          title: "Embedded YouTube video",
          loading: "lazy",
          allowFullScreen: true,
          referrerPolicy: "strict-origin-when-cross-origin",
          sandbox: "allow-scripts allow-same-origin allow-presentation",
          allow:
            "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
        },
      };

      node.children = [];
    });
  };
}
