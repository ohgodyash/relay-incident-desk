import { z } from "zod";

export const services = [
  "API gateway",
  "Authentication",
  "Billing",
  "Dashboard",
  "Database",
  "Notifications",
] as const;
export const severities = ["Critical", "High", "Medium", "Low"] as const;
export const statuses = [
  "Investigating",
  "Identified",
  "Monitoring",
  "Resolved",
] as const;

export const incidentId = z
  .string()
  .regex(/^INC-[A-F0-9]{8}$/, "Invalid incident ID.");
export const versionSchema = z.int().positive();
export const reportSchema = z.strictObject({
  title: z
    .string()
    .trim()
    .min(5, "Use at least 5 characters for the title.")
    .max(100),
  service: z.enum(services),
  severity: z.enum(severities),
  owner: z.string().trim().max(60),
  description: z.string().trim().max(1500),
});
export const changeSchema = z.strictObject({
  version: versionSchema,
  ...reportSchema.partial().shape,
  status: z.enum(statuses).optional(),
  note: z.string().trim().max(1000).optional(),
});
export type Report = z.infer<typeof reportSchema>;
export type Change = z.infer<typeof changeSchema>;
export type Status = (typeof statuses)[number];
export type Activity = { at: string; summary: string; note: string };
export type Incident = Report & {
  id: string;
  status: Status;
  createdAt: string;
  updatedAt: string;
  version: number;
  history: Activity[];
};

export class IncidentError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function openIncident(
  report: Report,
  id = "INC-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
  at = new Date().toISOString(),
): Incident {
  return {
    ...reportSchema.parse(report),
    id,
    status: "Investigating",
    version: 1,
    createdAt: at,
    updatedAt: at,
    history: [{ at, summary: "Incident reported", note: "" }],
  };
}

export function checkVersion(incident: Incident, version: number) {
  if (incident.version !== version)
    throw new IncidentError(
      409,
      "This incident has changed. Refresh the list and try again.",
    );
}

// The caller also checks the version at write time to close the read/write race.
export function reviseIncident(
  previous: Incident,
  input: Change,
  at = new Date().toISOString(),
): Incident {
  const { version, note = "", ...changes } = changeSchema.parse(input);
  checkVersion(previous, version);
  const next = { ...previous, ...changes };
  const updates: string[] = [];
  if (previous.status !== next.status)
    updates.push(previous.status + " → " + next.status);
  if (previous.severity !== next.severity)
    updates.push("Severity set to " + next.severity);
  if (previous.service !== next.service)
    updates.push("Moved to " + next.service);
  if (previous.owner !== next.owner)
    updates.push(next.owner ? "Assigned to " + next.owner : "Owner removed");
  if (
    previous.title !== next.title ||
    previous.description !== next.description
  )
    updates.push("Report edited");
  if (!updates.length && !note)
    throw new IncidentError(422, "Change a field or add an update.");
  const event = { at, summary: updates.join(" · ") || "Note added", note };
  return {
    ...next,
    updatedAt: at,
    version: version + 1,
    history: [...previous.history, event],
  };
}
