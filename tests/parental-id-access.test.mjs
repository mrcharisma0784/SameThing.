import assert from "node:assert/strict";
import test from "node:test";
import { getParentIdIfReviewing } from "../src/lib/parental-id.server.ts";

const USER_ID = "e20a235c-d2be-4be8-a714-e083049d64e4";

function mockDb(statusReplies, downloadReply = null) {
  let statusQueries = 0;
  let downloads = 0;
  const db = {
    from(table) {
      assert.equal(table, "parental_consents");
      const query = {
        select() {
          return query;
        },
        eq(column, value) {
          if (column === "user_id") assert.equal(value, USER_ID);
          if (column === "status") assert.equal(value, "review");
          return query;
        },
        async maybeSingle() {
          statusQueries += 1;
          return statusReplies.shift();
        },
      };
      return query;
    },
    storage: {
      from(bucket) {
        assert.equal(bucket, "parent-ids");
        return {
          async download(path) {
            assert.equal(path, `${USER_ID}.jpg`);
            downloads += 1;
            return downloadReply ?? { data: new Blob(["private-id"]), error: null };
          },
        };
      },
    },
  };
  return {
    db,
    get statusQueries() {
      return statusQueries;
    },
    get downloads() {
      return downloads;
    },
  };
}

const state = (status) => ({
  data: status === "review" ? { user_id: USER_ID } : null,
  error: null,
});

test("does not download an ID photo when the request is not under review", async () => {
  const mock = mockDb([state("pending")]);
  assert.deepEqual(await getParentIdIfReviewing(mock.db, USER_ID), { image: null });
  assert.equal(mock.downloads, 0);
});

test("returns a photo only when the request remains under review after download", async () => {
  const mock = mockDb([state("review"), state("review")]);
  const result = await getParentIdIfReviewing(mock.db, USER_ID);
  assert.equal(
    result.image,
    `data:image/jpeg;base64,${Buffer.from("private-id").toString("base64")}`,
  );
  assert.equal(mock.downloads, 1);
  assert.equal(mock.statusQueries, 2);
});

test("discards a downloaded photo if a decision happens during download", async () => {
  const mock = mockDb([state("review"), state("approved")]);
  assert.deepEqual(await getParentIdIfReviewing(mock.db, USER_ID), { image: null });
  assert.equal(mock.downloads, 1);
});

test("fails closed when the review-state query errors", async () => {
  const mock = mockDb([{ data: null, error: new Error("db unavailable") }]);
  assert.deepEqual(await getParentIdIfReviewing(mock.db, USER_ID), { image: null });
  assert.equal(mock.downloads, 0);
});

test("fails closed when storage cannot return the file", async () => {
  const mock = mockDb([state("review")], { data: null, error: new Error("missing file") });
  assert.deepEqual(await getParentIdIfReviewing(mock.db, USER_ID), { image: null });
  assert.equal(mock.downloads, 1);
});
