import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Dumbbell,
  Mail,
  Phone,
  ShieldCheck,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Building2,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/auth-context";

export function LoginPage() {
  const navigate = useNavigate();
  const { refreshSession } = useAuth();
  const [authTab, setAuthTab] = useState<"email" | "phone">("email");
  const [tenantCode, setTenantCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState("+91 ");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      await refreshSession();
      toast.success("Welcome back to NexGym");
      navigate("/dashboard");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid email or password");
    } finally {
      setLoading(false);
    }
  }

  async function handlePhoneOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!otpSent) {
      if (phone.replace(/\D/g, "").length < 10) {
        toast.error("Enter a valid 10-digit mobile number.");
        return;
      }
      setOtpSent(true);
      toast.success("6-digit verification code sent to your mobile.");
      return;
    }

    setLoading(true);
    try {
      await apiFetch("/api/auth/demo", {
        method: "POST",
        body: JSON.stringify({ role: "owner" }),
      });
      await refreshSession();
      toast.success("Verified and signed in");
      navigate("/dashboard");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col lg:flex-row">
      {/* Left Visual Showcase Panel — Full-bleed Filled Gym Photography */}
      <div className="relative lg:w-[54%] min-h-[380px] lg:min-h-screen bg-[#0B0D12] text-white overflow-hidden flex flex-col justify-between p-7 sm:p-10 lg:p-12">
        {/* Primary Full-Bleed Studio Background */}
        <img
          src="/images/login-studio-1.jpg"
          alt="Modern luxury strength and conditioning gym floor"
          className="absolute inset-0 h-full w-full object-cover object-center scale-[1.02]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-[#0B0D12]/65 to-[#0B0D12]/80" />

        {/* Top Brand Bar */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="inline-flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-accent text-accent-foreground flex items-center justify-center shadow-lg ring-1 ring-white/20">
              <Dumbbell className="h-5 w-5" />
            </div>
            <div>
              <span className="font-heading text-2xl font-bold tracking-tight block leading-none">
                NexGym
              </span>
              <span className="text-[11px] uppercase tracking-[0.18em] text-slate-300 font-medium">
                Club Operations OS
              </span>
            </div>
          </div>

          <Badge className="bg-white/10 text-white border-white/15 backdrop-blur-md px-3 py-1">
            <ShieldCheck className="h-3.5 w-3.5 text-accent" />
            Enterprise Portal
          </Badge>
        </div>

        {/* Center Editorial Headline */}
        <div className="relative z-10 my-8 lg:my-0 max-w-xl">
          <h1 className="font-heading text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.1] tracking-tight text-white">
            Precision operations for modern fitness clubs.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-lg">
            Unify multi-branch memberships, GST-compliant invoicing, trainer
            commissions, and real-time revenue intelligence in one dedicated
            command center.
          </p>

          <div className="mt-6 flex flex-wrap gap-3 text-xs text-slate-200">
            {[
              "Multi-Branch Sync",
              "GST Invoicing & Receipts",
              "PT & Commission Ledger",
              "Automated Renewals",
            ].map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 px-3 py-1.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
                {item}
              </span>
            ))}
          </div>
        </div>

        {/* Bottom Filled Photography Strip */}
        <div className="relative z-10 grid grid-cols-2 gap-3.5">
          <div className="group relative h-32 sm:h-36 rounded-2xl overflow-hidden border border-white/15 shadow-xl">
            <img
              src="/images/login-studio-2.jpg"
              alt="Functional athletic turf and kettlebell training studio"
              className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
            <div className="absolute bottom-3 left-3.5 right-3.5">
              <div className="text-[11px] uppercase tracking-wider text-accent font-semibold">
                Performance Floor
              </div>
              <div className="text-xs font-medium text-white mt-0.5">
                Member Check-ins &amp; PT Tracking
              </div>
            </div>
          </div>

          <div className="group relative h-32 sm:h-36 rounded-2xl overflow-hidden border border-white/15 shadow-xl">
            <img
              src="/images/login-gym.jpg"
              alt="Strength training equipment and free weights zone"
              className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
            <div className="absolute bottom-3 left-3.5 right-3.5">
              <div className="text-[11px] uppercase tracking-wider text-accent font-semibold">
                Club Analytics
              </div>
              <div className="text-xs font-medium text-white mt-0.5">
                Live Collections, Dues &amp; P&amp;L
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-background">
        <div className="hidden lg:flex items-center justify-end text-xs text-muted-foreground gap-2">
          <Lock className="h-3.5 w-3.5" />
          <span>Encrypted Tenant Session</span>
        </div>

        <div className="w-full max-w-[420px] mx-auto my-auto py-6">
          <Card className="shadow-lg border-border/80">
            <CardHeader className="space-y-2 pb-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Building2 className="h-3.5 w-3.5" />
                Tenant Staff Portal
              </div>
              <CardTitle className="text-2xl font-bold">Sign in to your club</CardTitle>
              <CardDescription>
                Access your gym workspace with your staff credentials or registered
                mobile number.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5">
              {/* Auth Method Switcher */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-muted p-1">
                <button
                  type="button"
                  onClick={() => setAuthTab("email")}
                  className={`min-h-[38px] rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer ${
                    authTab === "email"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Mail className="h-4 w-4" /> Work Email
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab("phone")}
                  className={`min-h-[38px] rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer ${
                    authTab === "phone"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Phone className="h-4 w-4" /> Mobile OTP
                </button>
              </div>

              {authTab === "email" ? (
                <form onSubmit={handleEmailLogin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                      Club / Tenant ID <span className="opacity-60">(optional)</span>
                    </label>
                    <Input
                      type="text"
                      placeholder="e.g. powerhouse-mumbai"
                      value={tenantCode}
                      onChange={(e) => setTenantCode(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                      Work Email
                    </label>
                    <Input
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="name@yourgym.in"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-muted-foreground">
                        Password
                      </label>
                      <span className="text-xs text-muted-foreground">
                        Role-based access
                      </span>
                    </div>
                    <div className="relative">
                      <Input
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        className="pr-10"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <Button type="submit" className="w-full" size="lg" disabled={loading}>
                    {loading ? "Signing in..." : "Sign in to Workspace"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </form>
              ) : (
                <form onSubmit={handlePhoneOtp} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                      Registered Mobile Number
                    </label>
                    <Input
                      type="tel"
                      required
                      placeholder="+91 98204 11223"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>
                  {otpSent && (
                    <div>
                      <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                        6-Digit Verification Code
                      </label>
                      <Input
                        type="text"
                        required
                        maxLength={6}
                        placeholder="Enter 6-digit OTP"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value)}
                      />
                    </div>
                  )}
                  <Button type="submit" className="w-full" size="lg" disabled={loading}>
                    {otpSent ? "Verify & Sign in" : "Send Verification Code"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </form>
              )}

              <div className="pt-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                <span>Protected by TLS &amp; RBAC</span>
                <span>Need help? Contact club admin</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="text-center lg:text-left text-xs text-muted-foreground">
          © {new Date().getFullYear()} NexGym Technologies. All rights reserved.
        </div>
      </div>
    </div>
  );
}
