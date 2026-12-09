# 07 · Database tables

Every table in the PostgreSQL database, grouped by the backend module that
owns it, with its columns. (In MongoDB terms these are the "collections";
here they are SQL tables.)

How rows get written, money is stored, and deletes work is explained in
[08 · How data is saved](08-how-data-is-saved.md).

**Reading the tables below**

- **Type**: the PostgreSQL column type. `uuid` ids everywhere;
  `bigint (money, paise)` is an amount in paise (₹1 = 100);
  `jsonb` holds structured data; `[]` is an array column.
- **Null?**: "yes" means the column may be empty.
- **Links to**: the table a foreign key points at.
- Every school-data table also has `org_id`, the school it belongs to.
- The "real" schema is the migrations in
  [`backend/src/migrations`](../../backend/src/migrations); this page is
  generated from the entity classes for reading.

To refresh this page after changing an entity:

```bash
python3 doc/guide/generate-tables.py
```
