export default function PostMarkdownEditor({
  content,
  setContent,
  textareaRef,
  selectionRef,
}) {


  const rememberSelection = () => {
    const textarea = textareaRef.current;

    if (!textarea) {
      return;
    }

    selectionRef.current = {
      start: textarea.selectionStart,
      end: textarea.selectionEnd,
    };
  };

  const handleOnKeyDown = (evt) => {
    if (evt.ctrlKey) {
      if (
        evt.key === "ArrowLeft" ||
        evt.key === "ArrowRight" ||
        evt.key === "ArrowDown" ||
        evt.key === "ArrowUp" ||
        RegExp(/[a|A|c|C|x|X|v|V|z|Z]/).test(evt.key)
      ) {
        return;
      }
      evt.preventDefault();
      if (selectionRef.current) {
        const { start, end } = selectionRef.current;
        const selectedText = textareaRef.current.value.slice(start, end);

        if (evt.key === "b") {
          const replacement = `**${selectedText}**`;

          const updatedContent =
            content.slice(0, start) + replacement + content.slice(end);

          return setContent(updatedContent);
        }

        if (evt.key === "i") {
          const replacement = `_${selectedText}_`;

          const updatedContent =
            content.slice(0, start) + replacement + content.slice(end);

          return setContent(updatedContent);
        }

        if (evt.key === "s") {
          const replacement = `~~${selectedText}~~`;

          const updatedContent =
            content.slice(0, start) + replacement + content.slice(end);

          return setContent(updatedContent);
        }
      }
    }
  };

  return (
    <textarea
      ref={textareaRef}
      onKeyDown={handleOnKeyDown}
      onSelect={rememberSelection}
      className="min-h-[60svh] flex-1 p-3 w-full resize-none overflow block font-jetbrains text-sm outline-none"
      name="content"
      value={content}
      autoComplete={"on"}
      wrap="soft"
      onChange={(evt) => setContent(evt.target.value)}
    />
  );
}
