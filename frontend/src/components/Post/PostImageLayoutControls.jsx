const imageSizes = [
  ["sm", "Small"],
  ["md", "Medium"],
  ["lg", "Large"],
  ["full", "Full width"],
];

const imageAlignments = [
  ["center", "Center"],
  ["left", "Wrap left"],
  ["right", "Wrap right"],
];

const optionClassName =
  "block border-2 border-main-border px-2 py-2 text-center font-jetbrains text-xs font-bold uppercase peer-checked:bg-black peer-checked:text-yellow peer-disabled:opacity-50 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2";

export default function PostImageLayoutControls({ layout, setLayout, namePrefix }) {
  return (
    <div className="grid min-w-0 gap-4">
      <fieldset className="min-w-0">
        <legend className="mb-2 font-archivo-black text-sm uppercase">Image size</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {imageSizes.map(([value, label]) => (
            <label key={value} className="relative min-w-0 cursor-pointer">
              <input
                type="radio"
                name={`${namePrefix}-size`}
                value={value}
                checked={layout.size === value}
                onChange={() =>
                  setLayout((current) => ({
                    size: value,
                    align: value === "full" ? "center" : current.align,
                  }))
                }
                className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0"
              />
              <span className={optionClassName}>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="mb-2 font-archivo-black text-sm uppercase">Text layout</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {imageAlignments.map(([value, label]) => (
            <label key={value} className="relative min-w-0 cursor-pointer has-[:disabled]:cursor-not-allowed">
              <input
                type="radio"
                name={`${namePrefix}-align`}
                value={value}
                checked={layout.align === value}
                disabled={layout.size === "full" && value !== "center"}
                onChange={() =>
                  setLayout((current) => ({ ...current, align: value }))
                }
                className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0"
              />
              <span className={optionClassName}>{label}</span>
            </label>
          ))}
        </div>
        <p className="mt-2 font-jetbrains text-xs">
          Text wraps on wider screens; images stay centered on phones.
        </p>
      </fieldset>
    </div>
  );
}
