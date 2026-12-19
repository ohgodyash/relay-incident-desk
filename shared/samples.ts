import {
  openIncident,
  reviseIncident,
  type Incident,
  type Report,
  type Status,
} from "./incidents.ts";

type Example = [
  string,
  string,
  Report["service"],
  Report["severity"],
  Status,
  string,
  number,
  string,
  string,
];

// Fixed IDs make the fictional examples recognizable and reproducible.
const examples: Example[] = [
  [
    "73AC1208",
    "Elevated error rate on checkout",
    "Billing",
    "Critical",
    "Investigating",
    "Maya Chen",
    4,
    "Card payments intermittently return a 502 after authorization. Check for a charge before retrying.",
    "",
  ],
  [
    "FE30AB23",
    "Sign-in requests timing out",
    "Authentication",
    "High",
    "Identified",
    "Arjun Rao",
    16,
    "Customers see the sign-in screen for up to 30 seconds.",
    "We traced the delay to a connection pool reaching its limit.",
  ],
  [
    "21AB039C",
    "Delayed delivery of email alerts",
    "Notifications",
    "Medium",
    "Monitoring",
    "Sofia Reed",
    38,
    "The email queue is lagging behind by eight minutes.",
    "Two extra workers are draining the backlog. Watching delivery time.",
  ],
  [
    "B10FC849",
    "Read replica lag in Mumbai",
    "Database",
    "High",
    "Investigating",
    "",
    72,
    "Recent changes are missing from reads in ap-south-1.",
    "",
  ],
  [
    "001EC7AF",
    "Usage charts show stale data",
    "Dashboard",
    "Low",
    "Identified",
    "Maya Chen",
    133,
    "The hourly usage chart has stopped refreshing for a subset of accounts.",
    "A stale cache key was found in the rollup job.",
  ],
  [
    "7C4BBA14",
    "Intermittent 429s on public endpoints",
    "API gateway",
    "Medium",
    "Resolved",
    "Noah Patel",
    181,
    "Requests below the published quota were rate limited.",
    "Restored per-client limits and confirmed successful requests.",
  ],
  [
    "291F81C3",
    "Missing password reset messages",
    "Notifications",
    "High",
    "Resolved",
    "Sofia Reed",
    395,
    "The mail provider rejected reset messages.",
    "Sender verification restored. Tested the full reset flow.",
  ],
  [
    "CF315C19",
    "Slow account search",
    "Dashboard",
    "Low",
    "Monitoring",
    "Arjun Rao",
    523,
    "Search results take up to five seconds to appear.",
    "Added an index to the account lookup and checked query times.",
  ],
  [
    "02AE96C3",
    "Session refresh loop",
    "Authentication",
    "Medium",
    "Resolved",
    "Maya Chen",
    1500,
    "Sessions ended early on mobile browsers.",
    "Corrected the cookie path and verified renewal.",
  ],
  [
    "FDCF4A20",
    "Invoice exports stuck in queue",
    "Billing",
    "Medium",
    "Resolved",
    "Noah Patel",
    3120,
    "The export worker stopped processing invoices.",
    "Worker restarted and affected exports replayed.",
  ],
  [
    "BA4FA111",
    "Increased API latency in Europe",
    "API gateway",
    "High",
    "Resolved",
    "Arjun Rao",
    4280,
    "Response times increased after a routing change.",
    "Reverted the route and checked latency.",
  ],
  [
    "31711ADC",
    "Backup window exceeded",
    "Database",
    "Low",
    "Resolved",
    "Sofia Reed",
    5850,
    "A large import delayed the nightly backup.",
    "Verified the completed backup and rescheduled the import.",
  ],
];

export function sampleIncidents(now = Date.now()): Incident[] {
  const ago = (minutes: number) =>
    new Date(now - minutes * 60000).toISOString();
  return examples.map(
    (
      [id, title, service, severity, status, owner, minutes, description, note],
      index,
    ) => {
      const start =
        minutes + (status === "Investigating" ? 0 : 15 + 11 * index);
      const report = openIncident(
        { title, service, severity, owner, description },
        "INC-" + id,
        ago(start),
      );
      return note
        ? reviseIncident(report, { version: 1, status, note }, ago(minutes))
        : report;
    },
  );
}
