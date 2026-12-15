import { useEffect, useRef, useState } from "react";

interface OrderNumberInputProps {
  position: number;
  max: number;
  ariaLabel: string;
  className?: string;
  onCommit: (nextPosition: number) => void;
}

export default function OrderNumberInput({
  position,
  max,
  ariaLabel,
  className = "",
  onCommit,
}: OrderNumberInputProps) {
  const [value, setValue] = useState(String(position));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setValue(String(position));
  }, [position]);

  const commit = () => {
    const parsed = Number.parseInt(value.trim(), 10);
    if (!Number.isFinite(parsed)) {
      setValue(String(position));
      return;
    }
    const clamped = Math.max(1, Math.min(max, parsed));
    setValue(String(clamped));
    if (clamped !== position) {
      onCommit(clamped);
    }
  };

  const digits = Math.max(2, String(max).length);

  return (
    <div
      className={`art-order-field ${className}`.trim()}
      title={`Position ${position} of ${max} — type a number and press Enter`}
      draggable={false}
      onClick={(e) => {
        e.stopPropagation();
        inputRef.current?.focus();
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onDragStart={(e) => e.stopPropagation()}
    >
      <input
        ref={inputRef}
        type="number"
        min={1}
        max={max}
        step={1}
        inputMode="numeric"
        className="art-order-input"
        style={{ width: `${digits + 0.6}ch` }}
        value={value}
        aria-label={ariaLabel}
        draggable={false}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            e.preventDefault();
            setValue(String(position));
            e.currentTarget.blur();
          }
        }}
      />
      <span className="art-order-total" aria-hidden="true">
        /{max}
      </span>
    </div>
  );
}
