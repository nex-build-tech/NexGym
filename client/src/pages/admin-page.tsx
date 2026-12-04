import { useCallback, useEffect, useState } from "react";
import { ShieldAlert, Building2, Power } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api";
import { formatINR } from "@/lib/format";

interface TenantRow {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  gstin: string | null;
  status: "active" | "suspended";
  plan_name: string | null;
  plan_price: number | null;
  branch_count: number;
  member_count: number;
}

export function AdminPage() {
  const [orgs, setOrgs] = useState<TenantRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ organizations: TenantRow[] }>("/api/settings/admin");
      setOrgs(res.organizations);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load tenant directory");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  async function toggleStatus(org: TenantRow) {
    const next = org.status === "active" ? "suspended" : "active";
    try {
      await apiFetch(`/api/settings/admin/orgs/${org.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      toast.success(`${org.name} is now ${next}`);
      await loadAdmin();
    } catch {
      toast.error("Failed to update tenant status");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <ShieldAlert className="h-6 w-6" />
          Super Admin · Tenant Directory
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage subscribed gym organizations, SaaS plans, and tenant access status.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Registered Gym Tenants</CardTitle>
          <CardDescription>Live multi-tenant organizations on NexGym</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="py-3 px-4">Organization</th>
                <th className="py-3 px-4">SaaS Plan</th>
                <th className="py-3 px-4">Branches</th>
                <th className="py-3 px-4">Members</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Loading tenants...</td></tr>
              ) : (
                orgs.map((o) => (
                  <tr key={o.id} className="hover:bg-muted/30">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 font-medium">
                        <Building2 className="h-4 w-4 text-muted-foreground" />
                        {o.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {o.city ?? "India"} · {o.gstin ?? "No GSTIN"}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium">{o.plan_name ?? "Standard"}</div>
                      <div className="text-xs text-muted-foreground">
                        {o.plan_price ? `${formatINR(o.plan_price)}/mo` : "Custom"}
                      </div>
                    </td>
                    <td className="py-3 px-4 tabular-nums">{o.branch_count}</td>
                    <td className="py-3 px-4 tabular-nums">{o.member_count}</td>
                    <td className="py-3 px-4">
                      <Badge variant={o.status === "active" ? "success" : "destructive"} className="capitalize">
                        {o.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button variant="outline" size="sm" onClick={() => void toggleStatus(o)}>
                        <Power className="h-3.5 w-3.5" />
                        {o.status === "active" ? "Suspend" : "Activate"}
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
