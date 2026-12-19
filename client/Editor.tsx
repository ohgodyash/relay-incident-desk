import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { Trash2, X } from "lucide-react";
import {
  reportSchema,
  services,
  severities,
  statuses,
  type Incident,
  type Status,
} from "../shared/incidents.ts";
import { api } from "./api";

type Props = {
  item: Incident | null;
  onClose: () => void;
  onSave: (result: Incident | null) => void;
};

export function Editor({ item, onClose, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const fields = new FormData(event.currentTarget);
    const input = reportSchema.safeParse({
      title: fields.get("title"),
      owner: fields.get("owner"),
      service: fields.get("service"),
      severity: fields.get("severity"),
      description: fields.get("description"),
    });
    if (!input.success) {
      setError(input.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      const result = item
        ? await api.update(item.id, {
            ...input.data,
            status: fields.get("status") as Status,
            note: String(fields.get("note") ?? ""),
            version: item.version,
          })
        : await api.create(input.data);
      onSave(result);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!item || busy) return;
    setBusy(true);
    try {
      await api.remove(item);
      onSave(null);
    } catch (err) {
      setBusy(false);
      setConfirming(false);
      setError((err as Error).message);
    }
  }

  return (
    <dialog
      aria-labelledby="editor-title"
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        if (busy) return;
        if (confirming) setConfirming(false);
        else onClose();
      }}
    >
      <div className="editor-top">
        <h2 id="editor-title">{item ? item.id : "New incident"}</h2>
        <button
          className="icon"
          aria-label="Close"
          onClick={onClose}
          disabled={busy}
        >
          <X size={20} />
        </button>
      </div>

      <form onSubmit={submit}>
        <fieldset disabled={busy || confirming} className="fields">
          <label className="wide">
            Title
            <input
              name="title"
              required
              minLength={5}
              maxLength={100}
              defaultValue={item?.title}
              placeholder="Describe what went wrong"
            />
          </label>
          <label>
            Service
            <select name="service" defaultValue={item?.service}>
              {services.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Severity
            <select name="severity" defaultValue={item?.severity ?? "Medium"}>
              {severities.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className={item ? "" : "wide"}>
            Owner
            <input
              name="owner"
              placeholder="Unassigned"
              maxLength={60}
              defaultValue={item?.owner}
            />
          </label>
          {item && (
            <label>
              Status
              <select name="status" defaultValue={item.status}>
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          )}
          <label className="wide">
            Description
            <textarea
              name="description"
              rows={3}
              maxLength={1500}
              placeholder="Who is affected and what are they seeing?"
              defaultValue={item?.description}
            />
          </label>
          {item && (
            <label className="wide">
              Add an update
              <textarea
                name="note"
                rows={2}
                maxLength={1000}
                placeholder="What changed since the last update?"
              />
            </label>
          )}
        </fieldset>

        {item && (
          <section className="timeline">
            <h3>Activity</h3>
            {item.history
              .slice()
              .reverse()
              .map((entry, index) => (
                <article key={item.version - index}>
                  <strong>{entry.summary}</strong>
                  <time dateTime={entry.at}>
                    {new Date(entry.at).toLocaleString()}
                  </time>
                  {entry.note && <p>{entry.note}</p>}
                </article>
              ))}
          </section>
        )}

        <div className="actions">
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {confirming ? (
            <>
              <p role="alert">
                Permanently delete this report and its entire history?
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                Keep incident
              </button>
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={remove}
              >
                {busy ? "Deleting…" : "Confirm delete"}
              </button>
            </>
          ) : (
            <>
              {item && (
                <button
                  type="button"
                  className="delete"
                  disabled={busy}
                  onClick={() => {
                    setConfirming(true);
                    setError("");
                  }}
                >
                  <Trash2 size={16} />
                  Delete
                </button>
              )}
              <button type="button" disabled={busy} onClick={onClose}>
                Cancel
              </button>
              <button className="primary" disabled={busy} type="submit">
                {busy ? "Saving…" : item ? "Save changes" : "Create incident"}
              </button>
            </>
          )}
        </div>
      </form>
    </dialog>
  );
}
