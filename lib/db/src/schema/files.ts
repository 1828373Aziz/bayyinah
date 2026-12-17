import { pgTable, serial, text, boolean, timestamp, integer, jsonb, index } from "drizzle-orm/pg-core";
import { workspacesTable, projectsTable } from "./workspaces";
import { usersTable } from "./users";

export const uploadedFilesTable = pgTable(
  "uploaded_files",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    projectId: integer("project_id").references(() => projectsTable.id, { onDelete: "set null" }),
    uploadedByUserId: integer("uploaded_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    originalName: text("original_name").notNull(),
    fileType: text("file_type").notNull(), // csv | xlsx | xls | pdf | docx
    kind: text("kind").notNull(), // dataset | document
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    rawContentBase64: text("raw_content_base64").notNull(),
    status: text("status").notNull().default("ready"), // processing | ready | failed
    errorMessage: text("error_message"),
    rowCount: integer("row_count"),
    columnCount: integer("column_count"),
    pageCount: integer("page_count"),
    wordCount: integer("word_count"),
    activeSheet: text("active_sheet"),
    sheetNames: jsonb("sheet_names").$type<string[]>().notNull().default([]),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("uploaded_files_workspace_idx").on(t.workspaceId),
    index("uploaded_files_project_idx").on(t.projectId),
  ],
);

export const datasetsTable = pgTable(
  "datasets",
  {
    id: serial("id").primaryKey(),
    fileId: integer("file_id")
      .notNull()
      .unique()
      .references(() => uploadedFilesTable.id, { onDelete: "cascade" }),
    columns: jsonb("columns").$type<string[]>().notNull().default([]),
    rows: jsonb("rows").$type<Record<string, unknown>[]>().notNull().default([]),
    profile: jsonb("profile").$type<Record<string, unknown>>(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [index("datasets_file_idx").on(t.fileId)],
);

export const documentChunksTable = pgTable(
  "document_chunks",
  {
    id: serial("id").primaryKey(),
    fileId: integer("file_id")
      .notNull()
      .references(() => uploadedFilesTable.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    pageNumber: integer("page_number").notNull().default(1),
    heading: text("heading"),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("document_chunks_file_idx").on(t.fileId)],
);

export type UploadedFileRow = typeof uploadedFilesTable.$inferSelect;
export type DatasetRow = typeof datasetsTable.$inferSelect;
export type DocumentChunkRow = typeof documentChunksTable.$inferSelect;
