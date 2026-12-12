import { useEffect, useImperativeHandle } from "react";

import {
  useEditor,
  EditorContent,
  mergeAttributes,
  useEditorState,
} from "@tiptap/react";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import Mention from "@tiptap/extension-mention";
import { CharacterCount, Placeholder } from "@tiptap/extensions";

import suggestion from "./suggetion";

const COMMENT_LIMIT = 2000;

export default function CommentEditor({
  ref,
  setCharacterCount,
  className,
  replyContent,
}) {
  // Extensions define allowed document nodes and editor behavior. Mentions
  // remain structured Tiptap nodes rather than only displayed @text.
  const editor = useEditor({
    extensions: [
      Document,
      Paragraph,
      Text,
      CharacterCount.configure({
        limit: COMMENT_LIMIT,
      }),
      Placeholder.configure({
        placeholder: "Write a comment here...",
      }),
      Mention.configure({
        // renderHTML controls the editing view; suggestion supplies matches
        // while typing, and the saved node keeps its id/label attributes.
        renderHTML({ options, node }) {
          return [
            "span",
            mergeAttributes({ class: "mention" }, options.HTMLAttributes),
            `${options.suggestion.char}${node.attrs.label ?? node.attrs.id}`,
          ];
        },
        suggestion,
      }),
    ],
    // A reply starts with its prepared mention; a new comment starts empty.
    content: replyContent || undefined,
    editorProps: {
      attributes: {
        // Keep the mobile editor compact without changing its desktop padding.
        class: `px-3 py-2 text-sm focus:outline-none min-h-20 max-h-38 overflow-y-auto overflow-x-hidden bg-main sm:px-5 sm:py-3 sm:text-base ${className}`,
      },
    },
  });

  // Expose the editor instance to CommentBox for editor.getJSON() on submit.
  useImperativeHandle(ref, () => editor, [editor]);

  // Subscribe to the derived character count instead of the entire editor state.
  const thisCharacterCount = useEditorState({
    editor,
    selector: ({ editor }) => editor?.storage.characterCount.characters() ?? 0,
  });

  // Keep the parent button/count display synchronized with editor changes.
  useEffect(() => {
    setCharacterCount(thisCharacterCount);
  }, [thisCharacterCount, setCharacterCount]);

  return (
    <>
      <EditorContent editor={editor} />
    </>
  );
}
