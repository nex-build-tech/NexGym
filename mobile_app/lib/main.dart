import 'dart:convert';
import 'dart:io' show Platform;
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

void main() {
  runApp(const NexGymApp());
}

class NexGymApp extends StatelessWidget {
  const NexGymApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'NexGym Club App',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF0B0D12),
          primary: const Color(0xFF0B0D12),
          secondary: const Color(0xFFC6F432),
          surface: const Color(0xFFF5F6F8),
        ),
        scaffoldBackgroundColor: const Color(0xFFF5F6F8),
        appBarTheme: const AppBarTheme(
          backgroundColor: Color(0xFF0B0D12),
          foregroundColor: Colors.white,
          elevation: 0,
        ),
        cardTheme: CardThemeData(
          color: Colors.white,
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
            side: const BorderSide(color: Color(0xFFE2E5EB)),
          ),
        ),
      ),
      home: const LoginScreen(),
    );
  }
}

class ApiClient {
  ApiClient._();
  static final ApiClient instance = ApiClient._();

  String baseUrl = (!kIsWeb && Platform.isAndroid)
      ? 'http://10.0.2.2:4000'
      : 'http://localhost:4000';

  final Map<String, String> _cookies = {};

  Map<String, String> get _headers {
    final headers = <String, String>{'Content-Type': 'application/json'};
    if (_cookies.isNotEmpty) {
      headers['Cookie'] =
          _cookies.entries.map((e) => '${e.key}=${e.value}').join('; ');
    }
    return headers;
  }

  void _saveCookies(http.Response res) {
    final raw = res.headers['set-cookie'];
    if (raw == null) return;
    for (final part in raw.split(',')) {
      final kv = part.split(';').first.trim();
      final eq = kv.indexOf('=');
      if (eq > 0) {
        _cookies[kv.substring(0, eq)] = kv.substring(eq + 1);
      }
    }
  }

  Future<Map<String, dynamic>> get(String path) async {
    final res = await http.get(Uri.parse('$baseUrl$path'), headers: _headers);
    _saveCookies(res);
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode >= 400) {
      throw Exception(body['error'] ?? 'Request failed');
    }
    return body;
  }

  Future<Map<String, dynamic>> post(
      String path, Map<String, dynamic> data) async {
    final res = await http.post(
      Uri.parse('$baseUrl$path'),
      headers: _headers,
      body: jsonEncode(data),
    );
    _saveCookies(res);
    final body = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode >= 400) {
      throw Exception(body['error'] ?? 'Request failed');
    }
    return body;
  }

  void clearSession() => _cookies.clear();
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _emailCtrl = TextEditingController(text: 'rajesh@powerhousefitness.in');
  final _passCtrl = TextEditingController(text: 'password123');
  final _urlCtrl = TextEditingController(text: ApiClient.instance.baseUrl);
  bool _loading = false;

  Future<void> _signIn() async {
    setState(() => _loading = true);
    try {
      ApiClient.instance.baseUrl = _urlCtrl.text.trim();
      await ApiClient.instance.post('/api/auth/login', {
        'email': _emailCtrl.text.trim(),
        'password': _passCtrl.text,
      });
      final me = await ApiClient.instance.get('/api/auth/me');
      final session = me['session'] as Map<String, dynamic>;
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => HomeShell(session: session)),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _fillRole(String email) {
    _emailCtrl.text = email;
    _passCtrl.text = 'password123';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF0B0D12),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Container(
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(
                        color: const Color(0xFFC6F432),
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: const Icon(Icons.fitness_center,
                          color: Color(0xFF0B0D12)),
                    ),
                    const SizedBox(width: 12),
                    const Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'NexGym Mobile',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 22,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        Text(
                          'Staff & Trainer Companion App',
                          style: TextStyle(color: Colors.white70, fontSize: 12),
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 28),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const Text(
                          'Sign in to Club',
                          style: TextStyle(
                              fontSize: 18, fontWeight: FontWeight.bold),
                        ),
                        const SizedBox(height: 16),
                        TextField(
                          controller: _emailCtrl,
                          keyboardType: TextInputType.emailAddress,
                          decoration: const InputDecoration(
                            labelText: 'Work Email',
                            border: OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _passCtrl,
                          obscureText: true,
                          decoration: const InputDecoration(
                            labelText: 'Password',
                            border: OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _urlCtrl,
                          decoration: const InputDecoration(
                            labelText: 'API Server URL',
                            border: OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: 16),
                        FilledButton(
                          onPressed: _loading ? null : _signIn,
                          style: FilledButton.styleFrom(
                            backgroundColor: const Color(0xFF0B0D12),
                            padding: const EdgeInsets.symmetric(vertical: 14),
                          ),
                          child: _loading
                              ? const SizedBox(
                                  height: 18,
                                  width: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : const Text('Sign In'),
                        ),
                        const SizedBox(height: 16),
                        const Text(
                          'Quick Fill Role:',
                          style: TextStyle(fontSize: 12, color: Colors.black54),
                        ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            ActionChip(
                              label: const Text('Owner'),
                              onPressed: () =>
                                  _fillRole('rajesh@powerhousefitness.in'),
                            ),
                            ActionChip(
                              label: const Text('Manager'),
                              onPressed: () =>
                                  _fillRole('sneha@powerhousefitness.in'),
                            ),
                            ActionChip(
                              label: const Text('Front Desk'),
                              onPressed: () =>
                                  _fillRole('desk@powerhousefitness.in'),
                            ),
                            ActionChip(
                              label: const Text('Trainer'),
                              onPressed: () =>
                                  _fillRole('vikram@powerhousefitness.in'),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class HomeShell extends StatefulWidget {
  final Map<String, dynamic> session;
  const HomeShell({super.key, required this.session});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tab = 0;

  bool get _isTrainer => widget.session['role'] == 'trainer';

  void _logout() {
    ApiClient.instance.clearSession();
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final pages = _isTrainer
        ? [
            const PtTab(isTrainer: true),
            const PtLogsTab(),
          ]
        : [
            const DashboardTab(),
            const MembersTab(),
            const PtTab(isTrainer: false),
            const PtLogsTab(),
          ];

    final navItems = _isTrainer
        ? const [
            NavigationDestination(
                icon: Icon(Icons.fitness_center), label: 'My PT Members'),
            NavigationDestination(icon: Icon(Icons.history), label: 'PT Logs'),
          ]
        : const [
            NavigationDestination(
                icon: Icon(Icons.dashboard), label: 'Overview'),
            NavigationDestination(icon: Icon(Icons.people), label: 'Members'),
            NavigationDestination(
                icon: Icon(Icons.fitness_center), label: 'PT'),
            NavigationDestination(icon: Icon(Icons.history), label: 'PT Logs'),
          ];

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              widget.session['orgName'] ?? 'NexGym',
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
            ),
            Text(
              '${widget.session['fullName']} · ${widget.session['role']}',
              style: const TextStyle(fontSize: 11, color: Colors.white70),
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: _logout,
            icon: const Icon(Icons.logout),
            tooltip: 'Sign out',
          ),
        ],
      ),
      body: pages[_tab],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: navItems,
      ),
    );
  }
}

class DashboardTab extends StatefulWidget {
  const DashboardTab({super.key});

  @override
  State<DashboardTab> createState() => _DashboardTabState();
}

class _DashboardTabState extends State<DashboardTab> {
  Map<String, dynamic>? _kpis;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await ApiClient.instance.get('/api/dashboard');
      setState(() => _kpis = res['kpis'] as Map<String, dynamic>);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    final k = _kpis ?? {};
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _kpiCard('Active Members', '${k['activeMembers'] ?? 0}',
              Icons.people, Colors.green),
          const SizedBox(height: 12),
          _kpiCard('Monthly Collections', '₹${k['collectedThisMonth'] ?? 0}',
              Icons.currency_rupee, Colors.blue),
          const SizedBox(height: 12),
          _kpiCard('Expiring in 7 Days', '${k['expiringSoon'] ?? 0}',
              Icons.warning_amber, Colors.orange),
          const SizedBox(height: 12),
          _kpiCard('Pending Dues', '₹${k['pendingDues'] ?? 0}',
              Icons.receipt_long, Colors.red),
        ],
      ),
    );
  }

  Widget _kpiCard(String title, String value, IconData icon, Color color) {
    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.all(16),
        leading: CircleAvatar(
          backgroundColor: color.withValues(alpha: 0.12),
          child: Icon(icon, color: color),
        ),
        title: Text(title, style: const TextStyle(fontSize: 13)),
        subtitle: Text(
          value,
          style: const TextStyle(
              fontSize: 24, fontWeight: FontWeight.bold, color: Colors.black),
        ),
      ),
    );
  }
}

class MembersTab extends StatefulWidget {
  const MembersTab({super.key});

  @override
  State<MembersTab> createState() => _MembersTabState();
}

class _MembersTabState extends State<MembersTab> {
  List<dynamic> _members = [];
  bool _loading = true;
  String _query = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await ApiClient.instance
          .get('/api/members?q=${Uri.encodeComponent(_query)}');
      setState(() => _members = res['members'] as List<dynamic>);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _openAddMember() {
    final nameCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final goalsCtrl = TextEditingController();

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(
          left: 20,
          right: 20,
          top: 20,
          bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Add New Member',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
            const SizedBox(height: 12),
            TextField(
              controller: nameCtrl,
              decoration: const InputDecoration(
                  labelText: 'Full Name', border: OutlineInputBorder()),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: phoneCtrl,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(
                  labelText: '10-digit Mobile', border: OutlineInputBorder()),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: goalsCtrl,
              decoration: const InputDecoration(
                  labelText: 'Fitness Goal (optional)',
                  border: OutlineInputBorder()),
            ),
            const SizedBox(height: 14),
            FilledButton(
              onPressed: () async {
                try {
                  await ApiClient.instance.post('/api/members', {
                    'full_name': nameCtrl.text.trim(),
                    'phone': phoneCtrl.text.trim(),
                    'goals': goalsCtrl.text.trim(),
                  });
                  if (!ctx.mounted) return;
                  Navigator.pop(ctx);
                  _load();
                } catch (e) {
                  if (!ctx.mounted) return;
                  ScaffoldMessenger.of(ctx).showSnackBar(
                    SnackBar(
                        content:
                            Text(e.toString().replaceFirst('Exception: ', ''))),
                  );
                }
              },
              child: const Text('Save Member'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _openAddMember,
        backgroundColor: const Color(0xFFC6F432),
        foregroundColor: const Color(0xFF0B0D12),
        icon: const Icon(Icons.person_add),
        label: const Text('Add Member'),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: TextField(
              decoration: const InputDecoration(
                hintText: 'Search members...',
                prefixIcon: Icon(Icons.search),
                border: OutlineInputBorder(),
                filled: true,
                fillColor: Colors.white,
              ),
              onChanged: (v) {
                _query = v;
                _load();
              },
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : RefreshIndicator(
                    onRefresh: _load,
                    child: ListView.separated(
                      padding: const EdgeInsets.fromLTRB(12, 0, 12, 80),
                      itemCount: _members.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (_, i) {
                        final m = _members[i] as Map<String, dynamic>;
                        return Card(
                          child: ListTile(
                            title: Text('${m['full_name']}'),
                            subtitle: Text(
                                '${m['member_code']} · ${m['phone']} · ${m['plan_name'] ?? 'No Plan'}'),
                            trailing: Chip(
                              label: Text('${m['status']}'.toUpperCase(),
                                  style: const TextStyle(fontSize: 10)),
                            ),
                          ),
                        );
                      },
                    ),
                  ),
          ),
        ],
      ),
    );
  }
}

class PtTab extends StatefulWidget {
  final bool isTrainer;
  const PtTab({super.key, required this.isTrainer});

  @override
  State<PtTab> createState() => _PtTabState();
}

class _PtTabState extends State<PtTab> {
  List<dynamic> _enrollments = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await ApiClient.instance.get('/api/pt');
      setState(() => _enrollments = res['enrollments'] as List<dynamic>);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _logSession(String id, String memberName) async {
    final notesCtrl = TextEditingController();
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Log PT Session · $memberName'),
        content: TextField(
          controller: notesCtrl,
          decoration: const InputDecoration(
            labelText: 'Workout Notes (optional)',
            border: OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel')),
          FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Log Session')),
        ],
      ),
    );
    if (confirm != true) return;

    await ApiClient.instance.post('/api/pt/enrollments/$id/log-session', {
      'notes': notesCtrl.text.trim(),
    });
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Session logged for $memberName')),
    );
    _load();
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_enrollments.isEmpty) {
      return const Center(child: Text('No PT members assigned yet.'));
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.all(12),
        itemCount: _enrollments.length,
        separatorBuilder: (_, _) => const SizedBox(height: 10),
        itemBuilder: (_, i) {
          final e = _enrollments[i] as Map<String, dynamic>;
          final used = (e['sessions_used'] as num).toInt();
          final total = (e['sessions_total'] as num).toInt();
          final active = e['status'] == 'active';
          return Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('${e['member_name']}',
                          style: const TextStyle(
                              fontSize: 16, fontWeight: FontWeight.bold)),
                      Chip(label: Text('$used / $total sessions')),
                    ],
                  ),
                  Text('${e['package_name']} · Trainer: ${e['trainer_name']}',
                      style:
                          const TextStyle(fontSize: 12, color: Colors.black54)),
                  const SizedBox(height: 10),
                  LinearProgressIndicator(
                    value: total > 0 ? used / total : 0,
                    minHeight: 8,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  if (active) ...[
                    const SizedBox(height: 10),
                    Align(
                      alignment: Alignment.centerRight,
                      child: FilledButton.icon(
                        onPressed: () =>
                            _logSession('${e['id']}', '${e['member_name']}'),
                        icon: const Icon(Icons.check_circle_outline, size: 18),
                        label: const Text('Log Session'),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class PtLogsTab extends StatefulWidget {
  const PtLogsTab({super.key});

  @override
  State<PtLogsTab> createState() => _PtLogsTabState();
}

class _PtLogsTabState extends State<PtLogsTab> {
  List<dynamic> _logs = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await ApiClient.instance.get('/api/pt');
      setState(() => _logs = (res['sessions'] as List<dynamic>?) ?? []);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_logs.isEmpty) {
      return const Center(child: Text('No PT sessions logged yet.'));
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView.separated(
        padding: const EdgeInsets.all(12),
        itemCount: _logs.length,
        separatorBuilder: (_, __) => const SizedBox(height: 8),
        itemBuilder: (_, i) {
          final s = _logs[i] as Map<String, dynamic>;
          return Card(
            child: ListTile(
              leading: const CircleAvatar(child: Icon(Icons.check)),
              title: Text('${s['member_name']} (${s['member_code']})'),
              subtitle: Text(
                'Trainer: ${s['trainer_name']}\n${s['completed_at'] ?? s['scheduled_at']}${s['notes'] != null ? '\nNote: ${s['notes']}' : ''}',
              ),
              isThreeLine: true,
              trailing: Chip(label: Text('${s['status']}')),
            ),
          );
        },
      ),
    );
  }
}
