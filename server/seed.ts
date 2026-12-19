import { client } from "./config.ts";
import { mongoStore } from "./store.ts";
import { sampleIncidents } from "../shared/samples.ts";

try {
  await client.connect();
  const db = client.db();
  await mongoStore(db);
  const items = db.collection("incidents");
  if (await items.findOne({}, { projection: { _id: 1 } })) {
    console.log(
      "Skipped sample data because this collection already contains incidents.",
    );
  } else {
    const result = await items.insertMany(sampleIncidents());
    console.log("Inserted " + result.insertedCount + " example incidents.");
  }
} catch {
  console.error("Could not add samples. Check MongoDB and MONGODB_URI.");
  process.exitCode = 1;
} finally {
  await client.close();
}
