import type { CSSProperties } from "react";

interface YesNoProps {
  className?: string;
  style?: CSSProperties;
  styleYes?: CSSProperties;
  styleNo?: CSSProperties;
}

export default function YesNo({ className = "", style, styleYes,styleNo }: YesNoProps) {
  return (
    <span
      className={className}
      aria-label="yes/no"
      style={{
        display: "inline-grid",
        placeItems: "center",
        verticalAlign: "baseline",
        ...style,
      }}
    >
      <span aria-hidden="true" style={{ gridArea: "1 / 1", ...styleYes }}>
        yes
      </span>
      <span aria-hidden="true" style={{ gridArea: "1 / 1", ...styleNo }}>
        no
      </span>
    </span>
  );
}
