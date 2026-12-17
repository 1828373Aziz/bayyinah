import { Document, Packer, Paragraph, HeadingLevel, TextRun } from "docx";

export const DEMO_SALES_CSV = `Order_Date,Region,Category,Channel,Revenue_SAR,Units_Sold,Cost_SAR,Customer_Satisfaction
2025-01-12,Riyadh,Cloud Analytics,Enterprise,185000,14,62000,4.7
2025-01-24,Jeddah,Document AI,Mid-Market,92000,19,31000,4.5
2025-02-08,Dammam,Cloud Analytics,Enterprise,148000,11,51000,4.6
2025-02-19,Riyadh,Data Governance,Enterprise,210000,16,74000,4.8
2025-03-05,Jeddah,Cloud Analytics,Mid-Market,118000,22,42000,4.4
2025-03-21,Riyadh,Document AI,Enterprise,242000,18,79000,4.9
2025-04-09,Khobar,Data Governance,Mid-Market,86000,15,29500,4.3
2025-04-22,Riyadh,Cloud Analytics,Enterprise,268000,21,88000,4.8
2025-05-07,Jeddah,Data Governance,Enterprise,175000,13,61000,4.6
2025-05-18,Dammam,Document AI,Mid-Market,98000,20,34000,4.5
2025-06-04,Riyadh,Cloud Analytics,Enterprise,312000,24,101000,4.9
2025-06-19,Jeddah,Document AI,Enterprise,196000,17,64000,4.7
2025-07-06,Riyadh,Data Governance,Enterprise,289000,22,94000,4.8
2025-07-25,Khobar,Cloud Analytics,Mid-Market,134000,25,46000,4.4
2025-08-11,Riyadh,Cloud Analytics,Enterprise,645000,48,195000,4.9
2025-08-23,Jeddah,Data Governance,Mid-Market,109000,18,38000,4.5
2025-09-09,Dammam,Cloud Analytics,Enterprise,224000,19,73000,4.7
2025-09-20,Riyadh,Document AI,Enterprise,278000,23,89000,4.8`;

export const DEMO_FINANCIALS_CSV = `Quarter,Department,Budget_SAR,Actual_Spend_SAR,Operating_Margin_Pct,Headcount
2024-Q1,Engineering,1250000,1195000,24.5,38
2024-Q1,Sales,780000,810000,19.2,24
2024-Q1,Operations,540000,520000,28.1,19
2024-Q2,Engineering,1320000,1285000,25.8,41
2024-Q2,Sales,820000,805000,21.4,26
2024-Q2,Operations,560000,545000,29.0,20
2024-Q3,Engineering,1400000,1370000,26.9,44
2024-Q3,Sales,880000,915000,22.1,28
2024-Q3,Operations,590000,578000,29.6,21
2024-Q4,Engineering,1500000,1465000,28.4,47
2024-Q4,Sales,950000,940000,24.8,31
2024-Q4,Operations,620000,602000,31.2,22`;

export const DEMO_CUSTOMERS_CSV = `Segment,Region,Active_Accounts,Monthly_Recurring_SAR,Churn_Rate_Pct,NPS_Score,Avg_Ticket_Hours
Enterprise,Riyadh,42,890000,1.4,68,2.1
Enterprise,Jeddah,28,560000,1.9,64,2.5
Enterprise,Dammam,19,385000,2.1,61,2.8
Mid-Market,Riyadh,96,420000,3.2,58,4.2
Mid-Market,Jeddah,74,315000,3.8,55,4.9
Mid-Market,Khobar,51,210000,4.1,53,5.1
Startup,Riyadh,145,185000,5.6,49,6.4
Startup,Jeddah,112,138000,6.2,47,7.1`;

export async function buildDemoStrategyDocxBuffer(): Promise<Buffer> {
  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            heading: HeadingLevel.TITLE,
            children: [
              new TextRun({
                text: "DEMONSTRATION DOCUMENT: 2025–2026 Enterprise Data & AI Governance Charter",
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: "Notice: This is a synthetic demonstration document created for BAYYINAH Document Intelligence. It does not represent any real organization.",
                italics: true,
              }),
            ],
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: "1. Executive Overview & Strategic Targets", bold: true })],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: "Effective January 15, 2025, Al-Qimma Synthetic Technologies establishes this Data & AI Governance Charter to standardize analytical accuracy, workspace isolation, and bilingual executive reporting across Riyadh, Jeddah, and Dammam hubs. The target for Q4 2025 is to achieve 98.5% dataset completeness across all commercial spreadsheets and reduce executive report preparation time by 60%.",
              }),
            ],
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: "2. Role-Based Access & Workspace Isolation Policy", bold: true })],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: "All departmental files must be stored inside isolated Team Workspaces with strict backend role enforcement: Owners hold full administrative and deletion authority; Admins manage member invitations and project structure; Members may upload files, run statistical analyses, and generate reports; Viewers receive read-only access to approved insights. Cross-workspace data leakage is strictly prohibited and audited on every download request.",
              }),
            ],
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: "3. Analytical Grounding & AI Compliance Standards", bold: true })],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: "Every numerical KPI published in boardroom presentations must trace directly to a reproducible statistical computation. Forecasting models shall not be presented when fewer than 4 chronological periods exist. Document answers must distinguish extracted facts from AI-generated interpretation and attach exact page citations. Quarterly compliance audits are scheduled for March 31, 2025, June 30, 2025, September 30, 2025, and December 31, 2025.",
              }),
            ],
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: "4. ملخص السياسة باللغة العربية (Arabic Policy Summary)", bold: true })],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: "تلتزم المنصة بحوكمة البيانات والتحليلات ثنائية اللغة (العربية والإنجليزية) وفق أعلى معايير الدقة والأمان. يجب توثيق جميع النتائج الإحصائية بحسابات فعلية قابلة للتحقق، مع فصل مساحات العمل وتطبيق صلاحيات الأدوار على مستوى الخادم.",
              }),
            ],
          }),
        ],
      },
    ],
  });

  return Packer.toBuffer(doc);
}
