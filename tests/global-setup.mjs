import { prepareTestDatabase } from "../scripts/prepare-test-db.mjs";

export default async function setup() {
  await prepareTestDatabase();
}
