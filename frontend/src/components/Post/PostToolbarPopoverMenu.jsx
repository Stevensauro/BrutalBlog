const headings = [
  { label: "h1", markdown: "# h1" },
  { label: "h2", markdown: "## h2" },
  { label: "h3", markdown: "### h3" },
];

const fontStyle = [
  { label: "bold", markdown: "**bold**" },
  { label: "italized", markdown: "_italicized_" },
  { label: "strikethrough", markdown: "~~strikethrough~~" },
];

const insert = [
  { label: "divider", markdown: "---\n\n" },
  { label: "quote", markdown: "> quote here" },
  { label: "list", markdown: "- item 1\n- item 2" },
  { label: "code", markdown: "`console.log('hi')`" },
  {
    label: "code block",
    markdown:
      "```js\n//you can change the color coding by specifying the language type; Instead of js you can use cpp or python for example\n```",
  },
  {
    label: "image URL",
    action: "imageUrl",
  },
  {
    label: "url",
    markdown: "[Visit google](https://google.com)",
  },
  {
    label: "table",
    markdown: `| Header 1 | Header 2 | Header 3|
| ----------- | ----------- | ----------- |
| Cell 1   | Cell 2 | Cell 3 | 
| Cell 4 | Cell 5 | Cell 6 |`,
  },
];

export default function PostToolbarPopoverMenu({ type, setContent, onOpenImageUrl }) {
  // Separate auto-popover IDs let another toolbar menu open with one click.
  const popoverId = `toolbar-${type}-popover`;
  let toolbarTrigger = "";

  const renderButtons = () => {
    switch (type) {
      case "heading":
        return headings.map(({ label, markdown }) => (
          <li className="border-b-2" key={markdown}>
            <button
              type="button"
              onClick={() => setContent((current) => current + "\n\n" + markdown)}
              className={`px-1 py-1 w-full hover:cursor-pointer uppercase`}
              popoverTarget={popoverId}
              popoverTargetAction="hide"
            >
              {label}
            </button>
          </li>
        ));

      case "style":
        return fontStyle.map(({ label, markdown }) => (
          <li className="border-b-2" key={markdown}>
            <button
              type="button"
              onClick={() => setContent((current) => current + "\n\n" + markdown)}
              className={`px-1 py-1 w-full hover:cursor-pointer uppercase`}
              popoverTarget={popoverId}
              popoverTargetAction="hide"
            >
              {label}
            </button>
          </li>
        ));

      case "insert":
        return insert.map(({ label, markdown, action }) => (
          <li className="border-b-2" key={label}>
            <button
              type="button"
              onClick={(event) => {
                if (action === "imageUrl") {
                  // Close this popover before opening the separate image URL modal.
                  event.currentTarget.closest("[popover]")?.hidePopover();
                  onOpenImageUrl();
                  return;
                }
                setContent((current) => current + "\n\n" + markdown);
              }}
              className={`px-1 py-1 w-full hover:cursor-pointer uppercase`}
              popoverTarget={action ? undefined : popoverId}
              popoverTargetAction={action ? undefined : "hide"}
            >
              {label}
            </button>
          </li>
        ));

      default:
        break;
    }
  };

  switch (type) {
    case "heading":
      toolbarTrigger = "[position-anchor:--toolbar-heading-trigger]";
      break;

    case "style":
      toolbarTrigger = "[position-anchor:--toolbar-style-trigger]";
      break;

    case "insert":
      toolbarTrigger = "[position-anchor:--toolbar-insert-trigger]";
      break;

    default:
      break;
  }

  return (
    <div
      id={popoverId}
      popover="auto"
      className={`
        font-jetbrains
        font-bold
        text-sm
        fixed
        inset-auto
        z-50
        m-0
        translate-y-2
        shadow-sharp-r1
        ${toolbarTrigger}
        top-[anchor(bottom)]
        left-[anchor(left)]
      `}
    >
      <ul className="min-w-16 w-fit border-3 bg-gray" autoFocus>
        {renderButtons(type)}
      </ul>
    </div>
  );
}
