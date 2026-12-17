import { pgTable, serial, text, boolean, timestamp, integer, jsonb, index } from "drizzle-orm/pg-core";
import { workspacesTable } from "./workspaces";
import { uploadedFilesTable } from "./files";
import { usersTable } from "./users";

export const analysesTable = pgTable(
  "analyses",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    fileId: integer("file_id").references(() => uploadedFilesTable.id, { onDelete: "set null" }),
    fileName: text("file_name"),
    createdByUserId: integer("created_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    analysisType: text("analysis_type").notNull(),
    status: text("status").notNull().default("completed"), // completed | insufficient_data | failed
    summary: text("summary").notNull(),
    findings: jsonb("findings").$type<string[]>().notNull().default([]),
    metrics: jsonb("metrics").$type<Array<{ label: string; value: string; unit?: string | null }>>().notNull().default([]),
    resultRows: jsonb("result_rows").$type<Record<string, unknown>[]>().notNull().default([]),
    chartSpec: jsonb("chart_spec").$type<Record<string, unknown> | null>(),
    methodology: text("methodology").notNull(),
    limitations: text("limitations").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("analyses_workspace_idx").on(t.workspaceId)],
);

export const savedChartsTable = pgTable(
  "saved_charts",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    fileId: integer("file_id")
      .notNull()
      .references(() => uploadedFilesTable.id, { onDelete: "cascade" }),
    createdByUserId: integer("created_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    chartType: text("chart_type").notNull(),
    xColumn: text("x_column").notNull(),
    yColumn: text("y_column").notNull(),
    aggregation: text("aggregation").notNull().default("sum"),
    filterColumn: text("filter_column"),
    filterValue: text("filter_value"),
    data: jsonb("data").$type<Record<string, unknown>[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("saved_charts_workspace_idx").on(t.workspaceId)],
);

export const conversationsTable = pgTable(
  "conversations",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    createdByUserId: integer("created_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    mode: text("mode").notNull().default("data"), // data | document | workspace
    fileIds: jsonb("file_ids").$type<number[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [index("conversations_workspace_idx").on(t.workspaceId)],
);

export const conversationMessagesTable = pgTable(
  "conversation_messages",
  {
    id: serial("id").primaryKey(),
    conversationId: integer("conversation_id")
      .notNull()
      .references(() => conversationsTable.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // user | assistant
    content: text("content").notNull(),
    calculationBasis: text("calculation_basis"),
    uncertaintyNote: text("uncertainty_note"),
    isAiEnhanced: boolean("is_ai_enhanced").notNull().default(false),
    citations: jsonb("citations")
      .$type<Array<{ fileId: number; fileName: string; pageNumber?: number | null; section?: string | null; excerpt: string }>>()
      .notNull()
      .default([]),
    computedTable: jsonb("computed_table").$type<Record<string, unknown>[]>().notNull().default([]),
    chartSpec: jsonb("chart_spec").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("conversation_messages_conv_idx").on(t.conversationId)],
);

export const reportsTable = pgTable(
  "reports",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspacesTable.id, { onDelete: "cascade" }),
    createdByUserId: integer("created_by_user_id").references(() => usersTable.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    language: text("language").notNull().default("en"), // en | ar
    format: text("format").notNull().default("pdf"), // pdf | docx | pptx
    style: text("style").notNull().default("executive"), // executive | analytical | boardroom
    includedSections: jsonb("included_sections").$type<string[]>().notNull().default([]),
    status: text("status").notNull().default("ready"),
    executiveSummary: text("executive_summary"),
    fileSizeBytes: integer("file_size_bytes"),
    contentBase64: text("content_base64").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reports_workspace_idx").on(t.workspaceId)],
);

export type AnalysisRow = typeof analysesTable.$inferSelect;
export type SavedChartRow = typeof savedChartsTable.$inferSelect;
export type ConversationRow = typeof conversationsTable.$inferSelect;
export type ConversationMessageRow = typeof conversationMessagesTable.$inferSelect;
export type ReportRow = typeof reportsTable.$inferSelect;
