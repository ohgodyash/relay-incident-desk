import { CircleCheck, CircleDashed, CircleDot, ScanEye } from "lucide-react";
import { severities, type Status, type Incident } from "../shared/incidents.ts";

export function StatusMark({ status }: { status: Status }) {
  const Icon = {
    Investigating: CircleDashed,
    Identified: CircleDot,
    Monitoring: ScanEye,
    Resolved: CircleCheck,
  }[status];
  return (
    <Icon className={status} size={16} strokeWidth={2.3} aria-hidden="true" />
  );
}

export function State({ value }: { value: Status }) {
  return (
    <span className={"state " + value}>
      <StatusMark status={value} />
      {value}
    </span>
  );
}

export function Severity({ value }: { value: Incident["severity"] }) {
  const rank = severities.length - severities.indexOf(value);
  return (
    <span className="severity">
      <svg
        className={value}
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 16 16"
      >
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={i * 4}
            y={11 - i * 3}
            width="3"
            height={4 + i * 3}
            rx="0.8"
            fill={i < rank ? "currentColor" : "#dddfe5"}
          />
        ))}
      </svg>
      {value}
    </span>
  );
}
