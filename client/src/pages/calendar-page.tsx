import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Bell,
  CheckCircle2,
  Circle,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api";
import { formatIST } from "@/lib/format";
import { openWebWhatsApp } from "@/lib/whatsapp";
import { useAuth } from "@/context/auth-context";

interface CalendarEvent {
  id: string;
  date: string;
  type: "expiry" | "trial" | "followup" | "pt" | "task";
  title: string;
  subtitle: string;
  phone?: string;
  memberId?: string;
  status?: string;
}

interface ReminderRule {
  id: string;
  rule_key: string;
  title: string;
  trigger_offset_days: number;
  is_enabled: number;
}

interface StaffTask {
  id: string;
  title: string;
  task_type: string;
  due_date: string;
  status: "pending" | "done";
}

interface MessageLogRow {
  id: string;
  channel: string;
  recipient_phone: string;
  template_name: string | null;
  body: string;
  status: string;
  created_at: string;
}

const TYPE_STYLES: Record<CalendarEvent["type"], { badge: string; label: string }> = {
  expiry: { badge: "bg-amber-100 text-amber-900 border border-amber-200 dark:bg-amber-500/25 dark:text-amber-200 dark:border-amber-500/30", label: "Expiry" },
  trial: { badge: "bg-sky-100 text-sky-900 border border-sky-200 dark:bg-sky-500/25 dark:text-sky-200 dark:border-sky-500/30", label: "Trial" },
  followup: { badge: "bg-violet-100 text-violet-900 border border-violet-200 dark:bg-violet-500/25 dark:text-violet-200 dark:border-violet-500/30", label: "Follow-up" },
  pt: { badge: "bg-emerald-100 text-emerald-900 border border-emerald-200 dark:bg-emerald-500/25 dark:text-emerald-200 dark:border-emerald-500/30", label: "PT" },
  task: { badge: "bg-secondary text-secondary-foreground border border-border", label: "Task" },
};

export function CalendarPage() {
  const { session } = useAuth();
  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tasks, setTasks] = useState<StaffTask[]>([]);
  const [rules, setRules] = useState<ReminderRule[]>([]);
  const [messages, setMessages] = useState<MessageLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<"all" | CalendarEvent["type"]>("all");

  const monthKey = format(currentMonth, "yyyy-MM");

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        events: CalendarEvent[];
        tasks: StaffTask[];
        rules: ReminderRule[];
        recentMessages: MessageLogRow[];
      }>(`/api/calendar?month=${monthKey}`);
      setEvents(res.events);
      setTasks(res.tasks);
      setRules(res.rules);
      setMessages(res.recentMessages);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load calendar");
    } finally {
      setLoading(false);
    }
  }, [monthKey]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar, session?.branchId]);

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  const filteredEvents = useMemo(() => {
    if (typeFilter === "all") return events;
    return events.filter((e) => e.type === typeFilter);
  }, [events, typeFilter]);

  const selectedDayStr = format(selectedDate, "yyyy-MM-dd");
  const selectedDayEvents = useMemo(
    () => filteredEvents.filter((e) => e.date === selectedDayStr),
    [filteredEvents, selectedDayStr]
  );

  async function toggleRule(rule: ReminderRule) {
    try {
      await apiFetch(`/api/calendar/rules/${rule.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_enabled: !rule.is_enabled }),
      });
      setRules((prev) =>
        prev.map((r) => (r.id === rule.id ? { ...r, is_enabled: r.is_enabled ? 0 : 1 } : r))
      );
      toast.success(`Rule "${rule.title}" ${rule.is_enabled ? "paused" : "enabled"}`);
    } catch {
      toast.error("Failed to update reminder rule");
    }
  }

  async function toggleTask(task: StaffTask) {
    const next = task.status === "done" ? "pending" : "done";
    try {
      await apiFetch(`/api/calendar/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, status: next } : t))
      );
      toast.success(next === "done" ? "Task marked completed" : "Task reopened");
    } catch {
      toast.error("Failed to update task");
    }
  }

  function buildReminderMessage(ev: CalendarEvent): string {
    const gym = session?.orgName ?? "our gym";
    const branch = session?.branchName ? ` (${session.branchName})` : "";
    const dateStr = formatIST(ev.date);

    switch (ev.type) {
      case "expiry":
        return `Hi! Friendly reminder from *${gym}*${branch}: ${ev.title} on *${dateStr}* (${ev.subtitle}). Reply here to renew your membership seamlessly!`;
      case "trial":
        return `Hi! Reminder from *${gym}*${branch}: ${ev.title} scheduled for *${dateStr}* (${ev.subtitle}). Let us know if you'd like to lock in a membership plan!`;
      case "pt":
        return `Hi! Reminder from *${gym}*${branch}: ${ev.title} on *${dateStr}* (${ev.subtitle}). See you at your session!`;
      case "followup":
        return `Hi! Checking in from *${gym}*${branch} regarding ${ev.title} (${ev.subtitle}). Let us know if you have any questions or would like to visit!`;
      default:
        return `Hi! Friendly reminder from *${gym}*${branch}: ${ev.title} (${dateStr}). ${ev.subtitle}`;
    }
  }

  async function sendReminder(ev: CalendarEvent) {
    if (!ev.phone) return;
    const message = buildReminderMessage(ev);
    const opened = openWebWhatsApp(ev.phone, message);
    if (!opened) {
      toast.error("Please allow pop-ups to open Web WhatsApp");
    }

    try {
      await apiFetch("/api/calendar/remind", {
        method: "POST",
        body: JSON.stringify({
          phone: ev.phone,
          memberId: ev.memberId,
          templateName: `${TYPE_STYLES[ev.type].label} Reminder`,
          body: message,
          channel: "whatsapp",
        }),
      });
      toast.success(
        opened
          ? `Opened Web WhatsApp & logged reminder for ${ev.phone}`
          : `WhatsApp reminder logged for ${ev.phone}`
      );
      await loadCalendar();
    } catch {
      toast.error("Failed to log reminder");
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Calendar &amp; Reminders
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track membership renewals, trial expiries, lead follow-ups, PT sessions, and WhatsApp automation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const now = new Date();
              setCurrentMonth(startOfMonth(now));
              setSelectedDate(now);
            }}
          >
            {format(currentMonth, "MMMM yyyy")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Type Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(["all", "expiry", "trial", "followup", "pt", "task"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
              typeFilter === t
                ? "bg-primary text-primary-foreground"
                : "bg-card border border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {t === "all" ? `All Events (${events.length})` : TYPE_STYLES[t].label}
          </button>
        ))}
      </div>

      {/* Main Grid: Calendar + Selected Day Agenda */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Month Calendar */}
        <Card className="xl:col-span-8 overflow-hidden">
          <CardContent className="p-4 overflow-x-auto">
            <div className="min-w-[640px]">
              <div className="grid grid-cols-7 gap-1 mb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                  <div key={d} className="py-1.5">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarDays.map((day) => {
                  const dayStr = format(day, "yyyy-MM-dd");
                  const dayEvents = filteredEvents.filter((e) => e.date === dayStr);
                  const isSelected = isSameDay(day, selectedDate);
                  const isToday = isSameDay(day, new Date());
                  const inMonth = isSameMonth(day, currentMonth);

                  return (
                    <button
                      key={dayStr}
                      type="button"
                      onClick={() => setSelectedDate(day)}
                      className={`min-h-[92px] rounded-xl border p-2 text-left transition-all flex flex-col justify-between cursor-pointer ${
                        isSelected
                          ? "border-primary ring-2 ring-ring bg-muted/50"
                          : "border-border/70 hover:bg-muted/40"
                      } ${!inMonth ? "opacity-40" : ""}`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className={`text-xs font-semibold h-6 w-6 rounded-full flex items-center justify-center ${
                            isToday ? "bg-accent text-accent-foreground" : "text-foreground"
                          }`}
                        >
                          {format(day, "d")}
                        </span>
                        {dayEvents.length > 0 && (
                          <span className="text-[10px] font-semibold text-muted-foreground">
                            {dayEvents.length}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 mt-1.5 w-full">
                        {dayEvents.slice(0, 2).map((ev) => {
                          const shortName = ev.title.split("·")[0]?.trim().split(" ")[0] ?? ev.title;
                          const label = `${shortName} · ${TYPE_STYLES[ev.type].label}`;
                          return (
                            <div
                              key={ev.id}
                              title={ev.title}
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md truncate leading-tight ${TYPE_STYLES[ev.type].badge}`}
                            >
                              {label}
                            </div>
                          );
                        })}
                        {dayEvents.length > 2 && (
                          <div className="text-[10px] font-medium text-muted-foreground px-1">
                            +{dayEvents.length - 2} more
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Selected Day Agenda */}
        <Card className="xl:col-span-4 flex flex-col">
          <CardHeader className="border-b border-border pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4 text-muted-foreground" />
              {format(selectedDate, "EEEE, dd MMM yyyy")}
            </CardTitle>
            <CardDescription>
              {selectedDayEvents.length} scheduled item{selectedDayEvents.length === 1 ? "" : "s"}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 flex-1 space-y-3 overflow-y-auto max-h-[520px]">
            {loading ? (
              <p className="text-xs text-muted-foreground py-6 text-center">Loading agenda...</p>
            ) : selectedDayEvents.length === 0 ? (
              <p className="text-xs text-muted-foreground py-10 text-center">
                No expiries, follow-ups, or sessions on this date.
              </p>
            ) : (
              selectedDayEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-border bg-muted/30 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full mb-1 ${TYPE_STYLES[ev.type].badge}`}
                      >
                        {TYPE_STYLES[ev.type].label}
                      </span>
                      <div className="text-sm font-medium text-foreground truncate">
                        {ev.title}
                      </div>
                      <div className="text-xs text-muted-foreground">{ev.subtitle}</div>
                    </div>
                  </div>

                  {ev.phone && (
                    <div className="pt-1 flex justify-end">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void sendReminder(ev)}
                      >
                        <Send className="h-3 w-3" />
                        Send WhatsApp
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Automation Rules, Staff Tasks & Message Log */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4" />
              Automated Reminder Rules
            </CardTitle>
            <CardDescription>Toggle WhatsApp &amp; task triggers</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {rules.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">No reminder rules configured.</p>
            ) : (
              rules.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-xl border border-border p-3"
                >
                  <div>
                    <div className="text-sm font-medium">{r.title}</div>
                    <div className="text-[11px] text-muted-foreground">
                      Offset: {r.trigger_offset_days} days
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleRule(r)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition ${
                      r.is_enabled
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {r.is_enabled ? "Enabled" : "Paused"}
                  </button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Branch Tasks</CardTitle>
            <CardDescription>Follow-ups &amp; renewal calls this month</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[260px] overflow-y-auto">
            {tasks.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">No tasks scheduled this month.</p>
            ) : (
              tasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void toggleTask(t)}
                  className="w-full flex items-center gap-3 rounded-xl border border-border p-2.5 text-left hover:bg-muted/40 transition cursor-pointer"
                >
                  {t.status === "done" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-xs font-medium truncate ${
                        t.status === "done" ? "line-through text-muted-foreground" : ""
                      }`}
                    >
                      {t.title}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Due {formatIST(parseISO(String(t.due_date).slice(0, 10)))}
                    </div>
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquare className="h-4 w-4" />
              Recent Reminders Sent
            </CardTitle>
            <CardDescription>Latest WhatsApp &amp; SMS dispatch log</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-[260px] overflow-y-auto">
            {messages.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">No reminders sent yet.</p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-border p-2.5 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{m.recipient_phone}</span>
                    <Badge variant="success" className="text-[10px] uppercase">
                      {m.channel} · {m.status}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground line-clamp-2 text-[11px]">{m.body}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
