import type { Db } from "mongodb";
import type { Incident } from "../shared/incidents.ts";

export interface IncidentStore {
  list(): Promise<Incident[]>;
  find(id: string): Promise<Incident | null>;
  insert(report: Incident): Promise<void>;
  replace(report: Incident, expectedVersion: number): Promise<boolean>;
  remove(id: string, expectedVersion: number): Promise<boolean>;
}

export async function mongoStore(db: Db): Promise<IncidentStore> {
  const records = db.collection<Incident>("incidents");
  await records.createIndex({ id: 1 }, { unique: true });
  await records.createIndex({ updatedAt: -1 });
  const projection = { _id: 0 };
  return {
    list: () =>
      records
        .find<Incident>({}, { projection })
        .sort({ updatedAt: -1 })
        .toArray(),
    find: (id) => records.findOne<Incident>({ id }, { projection }),
    async insert(report) {
      await records.insertOne({ ...report });
    },
    async replace(report, expectedVersion) {
      const result = await records.replaceOne(
        { id: report.id, version: expectedVersion },
        report,
      );
      return result.matchedCount === 1;
    },
    async remove(id, expectedVersion) {
      const result = await records.deleteOne({ id, version: expectedVersion });
      return result.deletedCount === 1;
    },
  };
}
