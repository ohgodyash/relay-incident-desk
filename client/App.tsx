import { useEffect, useState } from "react";
import {
  ArrowDownWideNarrow,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  ListFilter,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  services,
  severities,
  statuses,
  type Incident,
} from "../shared/incidents.ts";
import { api } from "./api";
import {
  age,
  initial,
  selectRows,
  matchesStatus,
  type Criteria,
  type Sort,
} from "./queue.ts";
import { Severity, State, StatusMark } from "./Badges";
import { Editor } from "./Editor";

const PAGE_SIZE = 8;
export function App() {
  const [data, setData] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<Incident | "new" | null>(null);
  const [criteria, setCriteria] = useState(initial);
  const [page, setPage] = useState(0);
  const [now, setNow] = useState(Date.now);

  async function refresh() {
    setLoading(true);
    setFailure("");
    try {
      setData(await api.list());
      setNow(Date.now());
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 3200);
    return () => clearTimeout(timer);
  }, [message]);

  const rows = selectRows(data, criteria);
  const last = Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1);
  const current = Math.min(page, last);
  const offset = current * PAGE_SIZE;
  const active = data.filter((item) => item.status !== "Resolved").length;
  const critical = data.filter(
    (item) => item.status !== "Resolved" && item.severity === "Critical",
  ).length;
  const filtered = Boolean(
    criteria.service ||
    criteria.severity ||
    criteria.search ||
    criteria.filter !== "All",
  );

  function filter(patch: Partial<Criteria>) {
    setCriteria((old) => ({ ...old, ...patch }));
    setPage(0);
  }

  function finish(result: Incident | null) {
    if (!selected) return;
    const creating = selected === "new";
    const id = creating ? result?.id : selected.id;
    const next = data.filter((item) => item.id !== id);
    if (result) next.unshift(result);
    setData(next);
    if (!result) {
      setMessage("Incident deleted");
    } else if (creating) {
      filter(initial);
      setMessage("Incident reported");
    } else {
      const position = selectRows(next, criteria).findIndex(
        (item) => item.id === result.id,
      );
      if (position >= 0) {
        setPage(Math.floor(position / PAGE_SIZE));
        setMessage("Changes saved");
      } else {
        setMessage(
          "Changes saved. This incident no longer matches your filters.",
        );
      }
    }
    setSelected(null);
    setNow(Date.now());
  }

  return (
    <>
      <header>
        <div className="wrap nav">
          <div className="brand">
            <img width="32" height="32" src="/relay.svg" alt="" />
            Relay
          </div>
          <span className="nav-title">Incident desk</span>
          <button
            className="refresh"
            onClick={refresh}
            disabled={loading}
            aria-label="Refresh incidents"
          >
            <RefreshCw size={15} className={loading ? "spin" : ""} />
            {loading ? "Refreshing" : "Refresh"}
          </button>
        </div>
      </header>

      <main className="wrap">
        <div className="title-row">
          <div>
            <h1>Incidents</h1>
            <p>
              {failure
                ? "The latest data is unavailable."
                : loading && !data.length
                  ? "Loading reports…"
                  : active
                    ? active +
                      " active" +
                      (critical ? " · " + critical + " critical" : "")
                    : "No active incidents"}
            </p>
          </div>
          <button
            className="primary"
            onClick={() => setSelected("new")}
            disabled={loading || Boolean(failure)}
          >
            <Plus size={18} />
            New incident
          </button>
        </div>

        {failure && (
          <p className="error" role="alert">
            {failure}{" "}
            <button onClick={refresh} disabled={loading}>
              Retry
            </button>
          </p>
        )}

        <div className="summary" role="group" aria-label="Filter by status">
          {statuses.map((status) => (
            <button
              key={status}
              aria-pressed={criteria.filter === status}
              onClick={() =>
                filter({ filter: criteria.filter === status ? "All" : status })
              }
            >
              <span>
                <StatusMark status={status} />
                {status}
              </span>
              <strong>
                {(loading && !data.length) || (failure && !data.length)
                  ? "–"
                  : data.filter((i) => i.status === status).length}
              </strong>
            </button>
          ))}
        </div>

        <section
          className="list"
          aria-label="Incident queue"
          aria-busy={loading}
        >
          <div className="tools">
            <label className="search">
              <Search size={17} />
              <input
                type="search"
                aria-label="Search incidents"
                placeholder="Search incidents…"
                value={criteria.search}
                onChange={(e) => filter({ search: e.target.value })}
              />
            </label>
            <label className="pick">
              <ListFilter size={16} />
              <select
                aria-label="Status"
                value={criteria.filter}
                onChange={(e) =>
                  filter({ filter: e.target.value as Criteria["filter"] })
                }
              >
                <option value="All">All statuses</option>
                <option value="Active">Active</option>
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="pick">
              <select
                aria-label="Service"
                value={criteria.service}
                onChange={(e) => filter({ service: e.target.value })}
              >
                <option value="">All services</option>
                {services.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="pick">
              <select
                aria-label="Severity"
                value={criteria.severity}
                onChange={(e) => filter({ severity: e.target.value })}
              >
                <option value="">All severities</option>
                {severities.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="pick">
              <ArrowDownWideNarrow size={16} />
              <select
                aria-label="Sort incidents"
                value={criteria.sort}
                onChange={(e) => filter({ sort: e.target.value as Sort })}
              >
                <option>Last updated</option>
                <option>Highest severity</option>
                <option>Oldest report</option>
              </select>
            </label>
          </div>
          {filtered && (
            <div className="matches">
              {rows.length} of {data.length} incidents
              <button onClick={() => filter(initial)}>
                <X size={14} />
                Clear filters
              </button>
            </div>
          )}
          <div className="grid labels" aria-hidden="true">
            <span>Incident</span>
            <span>Severity</span>
            <span>Status</span>
            <span>Owner</span>
            <span>Updated</span>
          </div>
          {loading && !data.length ? (
            <div className="skeleton" aria-label="Loading reports" />
          ) : !rows.length ? (
            <div className="empty">
              <h2>
                {failure
                  ? "Reports unavailable"
                  : data.length
                    ? "No matching incidents"
                    : "No incidents yet"}
              </h2>
              {!failure &&
                (data.length ? (
                  <button onClick={() => filter(initial)}>Clear filters</button>
                ) : (
                  <button onClick={() => setSelected("new")}>
                    <CirclePlus size={17} />
                    Report the first incident
                  </button>
                ))}
            </div>
          ) : (
            rows.slice(offset, offset + PAGE_SIZE).map((item) => (
              <button
                key={item.id}
                className="grid row"
                onClick={() => setSelected(item)}
                disabled={loading || Boolean(failure)}
              >
                <span className="details">
                  <strong>{item.title}</strong>
                  <small>
                    {item.service} <span>·</span> {item.id}
                  </small>
                </span>
                <Severity value={item.severity} />
                <State value={item.status} />
                <span className="owner" title={item.owner}>
                  {item.owner || "Unassigned"}
                </span>
                <time
                  dateTime={item.updatedAt}
                  title={new Date(item.updatedAt).toLocaleString()}
                >
                  {age(item.updatedAt, now)}
                </time>
                <ChevronRight className="chevron" size={16} />
              </button>
            ))
          )}
          {rows.length > 0 && (
            <footer>
              <span>
                {offset + 1}–{Math.min(rows.length, offset + PAGE_SIZE)} of{" "}
                {rows.length} incidents
              </span>
              <button
                aria-label="Previous page"
                disabled={!current}
                onClick={() => setPage(current - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                aria-label="Next page"
                disabled={current === last}
                onClick={() => setPage(current + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </footer>
          )}
        </section>
      </main>
      {selected && (
        <Editor
          item={selected === "new" ? null : selected}
          onClose={() => setSelected(null)}
          onSave={finish}
        />
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </>
  );
}
