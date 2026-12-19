import { severities, type Incident, type Status } from "../shared/incidents.ts";

export type Filter = Status | "All" | "Active";
export type Sort = "Last updated" | "Highest severity" | "Oldest report";
export type Criteria = {
  search: string;
  filter: Filter;
  service: string;
  severity: string;
  sort: Sort;
};
export const initial: Criteria = {
  search: "",
  filter: "All",
  service: "",
  severity: "",
  sort: "Last updated",
};

export function matchesStatus(incident: Incident, filter: Filter) {
  if (filter === "All") return true;
  if (filter === "Active") return incident.status !== "Resolved";
  return incident.status === filter;
}

export function selectRows(incidents: Incident[], criteria: Criteria) {
  const query = criteria.search.trim().toLowerCase();
  return incidents
    .filter((item) => {
      if (!matchesStatus(item, criteria.filter)) return false;
      if (criteria.service && item.service !== criteria.service) return false;
      if (criteria.severity && item.severity !== criteria.severity)
        return false;
      return [
        item.id,
        item.title,
        item.service,
        item.owner,
        item.description,
      ].some((field) => field.toLowerCase().includes(query));
    })
    .sort((a, b) => {
      if (criteria.sort === "Oldest report")
        return a.createdAt.localeCompare(b.createdAt);
      if (criteria.sort === "Highest severity") {
        const rank =
          severities.indexOf(a.severity) - severities.indexOf(b.severity);
        if (rank) return rank;
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export function age(iso: string, now: number) {
  const minutes = Math.floor((now - Date.parse(iso)) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes + "m ago";
  if (minutes < 1440) return Math.floor(minutes / 60) + "h ago";
  return Math.floor(minutes / 1440) + "d ago";
}
