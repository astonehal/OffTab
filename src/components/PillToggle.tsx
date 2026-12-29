import { useId } from 'react';

/** A choice of a few options. Native radio buttons, drawn as a pill in parts. */
export function PillToggle<T extends string>({
  caption,
  options,
  value,
  onChange,
}: {
  caption: string;
  options: readonly { value: T; text: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="pill-toggle" role="radiogroup" aria-labelledby={id}>
      <span id={id}>{caption}</span>
      <span className="pill-options">
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={id}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {/* The attribute lets the style keep room for the bold text. */}
            <span data-text={option.text}>{option.text}</span>
          </label>
        ))}
      </span>
    </div>
  );
}
