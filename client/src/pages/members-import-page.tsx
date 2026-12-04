import { useState } from "react";
import { Link } from "react-router-dom";
import * as XLSX from "xlsx";
import { ArrowLeft, Download, FileSpreadsheet, CheckCircle2, AlertTriangle, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiFetch } from "@/lib/api";
import { normalizeIndianPhone } from "@/lib/format";

const TARGET_FIELDS = [
  { key: "full_name", label: "Name" },
  { key: "phone", label: "Mobile" },
  { key: "plan_name", label: "Plan" },
  { key: "join_date", label: "Join Date (YYYY-MM-DD)" },
  { key: "expiry_date", label: "Expiry Date (YYYY-MM-DD)" },
  { key: "balance_due", label: "Balance" },
] as const;

function autoDetectColumn(headers: string[], candidates: string[]): string {
  const lower = headers.map((h) => h.toLowerCase().trim());
  for (const cand of candidates) {
    const idx = lower.findIndex((h) => h.includes(cand));
    if (idx !== -1) return headers[idx];
  }
  return "";
}

export function MembersImportPage() {
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ imported: number; skipped: number } | null>(null);

  function downloadTemplate() {
    const sample = [
      { Name: "Aarav Sharma", Mobile: "9820411122", Plan: "Monthly", "Join Date": "2026-12-01", Expiry: "2026-12-31", Balance: 0 },
      { Name: "Priya Nair", Mobile: "9820422233", Plan: "Quarterly", "Join Date": "2026-11-15", Expiry: "2027-02-13", Balance: 1500 },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Members");
    XLSX.writeFile(wb, "nexgym-members-template.xlsx");
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setResult(null);
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "" });
    if (json.length === 0) {
      toast.error("No data rows found");
      return;
    }
    const cols = Object.keys(json[0]);
    setHeaders(cols);
    setRawRows(json);
    setMapping({
      full_name: autoDetectColumn(cols, ["name", "member"]),
      phone: autoDetectColumn(cols, ["mobile", "phone"]),
      plan_name: autoDetectColumn(cols, ["plan"]),
      join_date: autoDetectColumn(cols, ["join", "start"]),
      expiry_date: autoDetectColumn(cols, ["expiry", "end"]),
      balance_due: autoDetectColumn(cols, ["balance", "due"]),
    });
    toast.success(`Loaded ${json.length} rows`);
  }

  const previewRows = rawRows.map((raw) => {
    const full_name = String(raw[mapping.full_name] ?? "").trim();
    const rawPhone = String(raw[mapping.phone] ?? "").trim();
    const normalized = normalizeIndianPhone(rawPhone);
    const expiry_date = String(raw[mapping.expiry_date] ?? "").trim();
    let issue: string | undefined;
    if (full_name.length < 2) issue = "Missing name";
    else if (!normalized) issue = "Invalid 10-digit Indian mobile";
    return { full_name, phone: normalized ?? rawPhone, expiry_date, valid: !issue, issue };
  });

  const validRows = previewRows.filter((r) => r.valid);

  async function handleImport() {
    setImporting(true);
    try {
      const data = await apiFetch<{ imported: number; skipped: number }>("/api/members/import", {
        method: "POST",
        body: JSON.stringify({ rows: validRows }),
      });
      setResult(data);
      toast.success(`Imported ${data.imported} members`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/members">
            <Button variant="outline" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
          </Link>
          <div>
            <h1 className="font-heading text-2xl font-bold">Bulk Member Import</h1>
            <p className="text-sm text-[#5B6472]">Upload .xlsx or .csv, map columns, and import.</p>
          </div>
        </div>
        <Button variant="outline" onClick={downloadTemplate}>
          <Download className="h-4 w-4" /> Download .xlsx Template
        </Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">1. Upload Spreadsheet</CardTitle></CardHeader>
        <CardContent>
          <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#E3E6EB] bg-[#F4F5F7]/50 p-8 cursor-pointer hover:bg-[#F4F5F7]">
            <FileSpreadsheet className="h-8 w-8 text-[#5B6472] mb-2" />
            <span className="text-sm font-medium">Click to select .xlsx or .csv</span>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileChange} className="hidden" />
          </label>
        </CardContent>
      </Card>

      {headers.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">2. Column Mapping</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {TARGET_FIELDS.map((f) => (
              <div key={f.key}>
                <label className="block text-xs font-medium text-[#5B6472] mb-1">{f.label}</label>
                <select
                  value={mapping[f.key] ?? ""}
                  onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value })}
                  className="min-h-[44px] w-full rounded-xl border border-[#E3E6EB] bg-white px-3 text-sm"
                >
                  <option value="">— Ignore —</option>
                  {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {previewRows.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">3. Preview ({validRows.length} valid)</CardTitle>
            <Button onClick={handleImport} disabled={importing || validRows.length === 0}>
              <Upload className="h-4 w-4" /> {importing ? "Importing..." : `Import ${validRows.length} Rows`}
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E3E6EB] text-xs uppercase text-[#5B6472]">
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Mobile</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E6EB]">
                {previewRows.slice(0, 50).map((r, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-4">{r.full_name}</td>
                    <td className="py-2 pr-4 font-mono">{r.phone}</td>
                    <td className="py-2">
                      {r.valid ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2F5A0B]"><CheckCircle2 className="h-3.5 w-3.5" /> Ready</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A11B1B]"><AlertTriangle className="h-3.5 w-3.5" /> {r.issue}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {result && (
        <Card>
          <CardContent className="p-5 text-sm">
            <span className="font-semibold text-[#2F5A0B]">Imported {result.imported}</span> · Skipped {result.skipped}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
