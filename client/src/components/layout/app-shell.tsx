import { useState, useRef, useEffect } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  CreditCard,
  FileText,
  CalendarDays,
  Target,
  ReceiptIndianRupee,
  Dumbbell,
  Settings,
  ShieldAlert,
  LogOut,
  Menu,
  X,
  Building2,
  ChevronDown,
  Palette,
  Sun,
  Moon,
  Check,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth, type UserRole } from "@/context/auth-context";
import { GYM_THEMES, useTheme } from "@/context/theme-context";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
  group: "operations" | "finance" | "admin";
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard, roles: ["super_admin", "owner", "manager", "front_desk", "trainer"], group: "operations" },
  { label: "Members", to: "/members", icon: Users, roles: ["super_admin", "owner", "manager", "front_desk"], group: "operations" },
  { label: "Leads & Trials", to: "/leads", icon: Target, roles: ["super_admin", "owner", "manager", "front_desk"], group: "operations" },
  { label: "Calendar", to: "/calendar", icon: CalendarDays, roles: ["super_admin", "owner", "manager", "front_desk"], group: "operations" },
  { label: "Plans & Fees", to: "/plans", icon: CreditCard, roles: ["super_admin", "owner", "manager", "front_desk"], group: "finance" },
  { label: "Receipts", to: "/receipts", icon: FileText, roles: ["super_admin", "owner", "manager", "front_desk"], group: "finance" },
  { label: "Expenses & P&L", to: "/expenses", icon: ReceiptIndianRupee, roles: ["super_admin", "owner", "manager"], group: "finance" },
  { label: "PT & Commissions", to: "/pt", icon: Dumbbell, roles: ["super_admin", "owner", "manager", "front_desk", "trainer"], group: "finance" },
  { label: "Settings", to: "/settings", icon: Settings, roles: ["super_admin", "owner", "manager"], group: "admin" },
  { label: "Super Admin", to: "/admin", icon: ShieldAlert, roles: ["super_admin"], group: "admin" },
];

function SampleGymEmblem({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M18 3L31 8.5V17.5C31 25.4 25.4 31.6 18 33.5C10.6 31.6 5 25.4 5 17.5V8.5L18 3Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M11.5 18H24.5M13.5 14V22M22.5 14V22M10.5 15.5V20.5M25.5 15.5V20.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function AppShell() {
  const { session, branches, refreshSession, signOut } = useAuth();
  const { theme, setThemeId, mode, toggleMode } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    }
    if (themeMenuOpen) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [themeMenuOpen]);

  if (!session) return null;

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(session.role));
  const currentNav = visibleNav.find((item) => location.pathname.startsWith(item.to));
  const groups: { key: NavItem["group"]; label: string }[] = [
    { key: "operations", label: "Operations" },
    { key: "finance", label: "Revenue & PT" },
    { key: "admin", label: "Administration" },
  ];

  async function handleBranchChange(branchId: string) {
    try {
      await apiFetch("/api/auth/demo", {
        method: "POST",
        body: JSON.stringify({ branchId }),
      });
      await refreshSession();
      toast.success("Switched active branch");
    } catch {
      toast.error("Failed to switch branch");
    }
  }

  async function handleSignOut() {
    await signOut();
    navigate("/login");
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border transition-colors">
      {/* Flush h-16 Tenant Gym Workspace Header */}
      <div className="h-16 px-4 border-b border-sidebar-border flex items-center justify-between gap-2 shrink-0">
        <NavLink to="/dashboard" className="flex items-center gap-3 min-w-0">
          <div
            className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs"
            style={{ backgroundColor: theme.accent, color: theme.accentForeground }}
            title="Tenant Gym Emblem"
          >
            <SampleGymEmblem className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="font-heading text-sm font-bold leading-tight text-white truncate">
              {session.orgName}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
              <span className="text-[11px] text-slate-400 truncate">
                NexGym · {session.branchName}
              </span>
            </div>
          </div>
        </NavLink>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-300 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {groups.map((group) => {
          const items = visibleNav.filter((item) => item.group === group.key);
          if (items.length === 0) return null;
          return (
            <div key={group.key} className="space-y-1">
              <div className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400/75 mb-1.5">
                {group.label}
              </div>
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 rounded-xl px-3 min-h-[38px] text-[13px] font-medium transition-all",
                        isActive
                          ? "font-semibold shadow-xs"
                          : "text-slate-300 hover:bg-white/[0.08] hover:text-white"
                      )
                    }
                    style={({ isActive }) =>
                      isActive
                        ? {
                            backgroundColor: theme.accent,
                            color: theme.accentForeground,
                          }
                        : undefined
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Tenant Login Session Footer */}
      <div className="border-t border-sidebar-border p-3 bg-black/20 shrink-0">
        <div className="flex items-center gap-2.5 rounded-xl bg-white/[0.05] border border-white/10 p-2.5">
          <div
            className="h-8 w-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
            style={{
              backgroundColor: theme.accent,
              color: theme.accentForeground,
            }}
          >
            {getInitials(session.fullName)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white truncate">
              {session.fullName}
            </div>
            <div className="text-[11px] text-slate-400 truncate flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-emerald-400 shrink-0" />
              <span className="capitalize">{session.role.replace("_", " ")} Login</span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer transition-colors"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground transition-colors">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-card/90 backdrop-blur-md border-b border-border px-4 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden min-h-[38px] min-w-[38px] rounded-xl border border-border bg-card flex items-center justify-center shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="hidden md:flex items-center gap-2 text-xs text-muted-foreground pr-2 border-r border-border">
              <span className="font-medium text-foreground">
                {currentNav?.label ?? "Portal"}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex items-center">
                <span className="h-2 w-2 rounded-full bg-emerald-500 absolute left-3 pointer-events-none" />
                <Building2 className="h-3.5 w-3.5 text-muted-foreground absolute left-7 pointer-events-none hidden sm:block" />
                <select
                  aria-label="Select branch"
                  value={session.branchId}
                  onChange={(e) => handleBranchChange(e.target.value)}
                  className="appearance-none bg-muted/70 hover:bg-muted border border-border rounded-xl pl-7 sm:pl-12 pr-8 py-1.5 text-xs sm:text-sm font-medium text-foreground h-9 cursor-pointer focus:outline-none focus:ring-2 focus:ring-ring transition-colors"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Unified Appearance & Theme Cluster */}
            <div className="flex items-center rounded-xl border border-border bg-muted/50 p-0.5">
              <button
                type="button"
                onClick={toggleMode}
                className="h-8 w-8 rounded-lg hover:bg-card flex items-center justify-center text-foreground transition-colors cursor-pointer"
                title={mode === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
                aria-label="Toggle color mode"
              >
                {mode === "dark" ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-muted-foreground" />
                )}
              </button>

              <div className="h-4 w-px bg-border mx-0.5" />

              <div className="relative" ref={themeMenuRef}>
                <button
                  type="button"
                  onClick={() => setThemeMenuOpen((prev) => !prev)}
                  className="flex items-center gap-2 hover:bg-card rounded-lg px-2.5 h-8 text-xs font-medium text-foreground cursor-pointer transition-colors"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: theme.accent }}
                  />
                  <Palette className="h-3.5 w-3.5 text-muted-foreground hidden sm:block" />
                  <span className="hidden md:inline">{theme.name}</span>
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </button>

                {themeMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl p-2 z-50">
                    <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Portal Theme
                    </div>
                    <div className="space-y-1 mt-1">
                      {GYM_THEMES.map((t) => {
                        const selected = t.id === theme.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setThemeId(t.id);
                              setThemeMenuOpen(false);
                              toast.success(`Theme switched to ${t.name}`);
                            }}
                            className={cn(
                              "w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer",
                              selected ? "bg-muted font-medium" : "hover:bg-muted/60"
                            )}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="h-4 w-4 rounded-full border border-black/15 shrink-0"
                                style={{ backgroundColor: t.accent }}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-medium truncate">{t.name}</div>
                                <div className="text-[10px] text-muted-foreground truncate">
                                  {t.tagline}
                                </div>
                              </div>
                            </div>
                            {selected && <Check className="h-3.5 w-3.5 text-foreground shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <Badge variant="secondary" className="hidden sm:inline-flex capitalize h-9 px-3 rounded-xl">
              {session.role.replace("_", " ")}
            </Badge>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
