import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

import 'core/api.dart';
import 'core/models.dart';
import 'ui/design.dart';
import 'features/home.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  const url = String.fromEnvironment('SUPABASE_URL');
  const key = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');
  if (!url.startsWith('https://') || !key.startsWith('sb_publishable_')) {
    runApp(
      MaterialApp(
        theme: snuggleeTheme(),
        home: const Scaffold(
          body: Center(
            child: Text('Snugglee needs its release configuration.'),
          ),
        ),
      ),
    );
    return;
  }
  try {
    await Supabase.initialize(url: url, publishableKey: key);
    final policies =
        jsonDecode(await rootBundle.loadString('assets/legalPolicies.json'))
            as Json;
    runApp(
      SnuggleeApp(
        api: SnuggleeApi(Supabase.instance.client),
        policies: policies,
      ),
    );
  } catch (_) {
    runApp(
      MaterialApp(
        theme: snuggleeTheme(),
        home: const Scaffold(
          body: Center(
            child: Text('Snugglee could not start. Please reopen the app.'),
          ),
        ),
      ),
    );
  }
}

class SnuggleeApp extends StatelessWidget {
  final SnuggleeApi api;
  final Json policies;
  const SnuggleeApp({super.key, required this.api, required this.policies});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Snugglee Live',
    debugShowCheckedModeBanner: false,
    theme: snuggleeTheme(),
    home: AuthGate(api: api, policies: policies),
  );
}

class AuthGate extends StatefulWidget {
  final SnuggleeApi api;
  final Json policies;
  const AuthGate({super.key, required this.api, required this.policies});
  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> {
  StreamSubscription<AuthState>? sub;
  Timer? statusTimer;
  Member? member;
  String stage = 'loading';
  bool busy = false, accepted = false;
  int generation = 0;
  @override
  void initState() {
    super.initState();
    sub = widget.api.db.auth.onAuthStateChange.listen((event) {
      if (event.event == AuthChangeEvent.signedOut ||
          event.event == AuthChangeEvent.signedIn)
        unawaited(load());
    });
    unawaited(load());
    statusTimer = Timer.periodic(
      const Duration(seconds: 20),
      (_) => unawaited(checkStatus()),
    );
  }

  Future<void> checkStatus() async {
    if (stage != 'ready') return;
    try {
      final status = await widget.api.release('account_status');
      if (mounted && status['status'] != 'active')
        setState(() => stage = 'restricted');
    } catch (
      _
    ) {} // Server still authorizes every operation; don't invent active status on initial entry.
  }

  Future<void> load() async {
    final ticket = ++generation;
    if (!mounted) return;
    setState(() => stage = 'loading');
    if (widget.api.db.auth.currentSession == null) {
      setState(() => stage = 'login');
      return;
    }
    try {
      final status = await widget.api.release('account_status');
      if (!mounted || ticket != generation) return;
      if (status['status'] != 'active') {
        setState(() => stage = 'restricted');
        return;
      }
      final policy = await widget.api.policiesAccepted(
        widget.policies['version'] as String,
      );
      if (!mounted || ticket != generation) return;
      if (!policy) {
        setState(() => stage = 'policy');
        return;
      }
      await widget.api.deviceGate();
      final person = await widget.api.me();
      if (mounted && ticket == generation)
        setState(() {
          member = person;
          stage = person.onboarded ? 'ready' : 'setup';
        });
    } catch (_) {
      if (mounted && ticket == generation) setState(() => stage = 'error');
    }
  }

  Future<void> action(Future<void> Function() callback) async {
    if (busy) return;
    setState(() => busy = true);
    await perform(context, callback);
    if (mounted) setState(() => busy = false);
  }

  @override
  void dispose() {
    generation++;
    sub?.cancel();
    statusTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (stage == 'ready')
      return HomeShell(
        key: ValueKey(member!.id),
        api: widget.api,
        me: member!,
        refresh: load,
      );
    if (stage == 'setup') return Setup(api: widget.api, onSaved: load);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: stage == 'loading'
                ? const Loading()
                : ListView(
                    shrinkWrap: true,
                    padding: const EdgeInsets.all(28),
                    children: [
                      const Brand(size: 170),
                      const SizedBox(height: 28),
                      Text(
                        stage == 'login'
                            ? 'Your people. Your place.'
                            : stage == 'policy'
                            ? 'Before you join'
                            : stage == 'restricted'
                            ? 'Account access paused'
                            : 'Let’s reconnect',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 32,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 14),
                      if (stage == 'login') ...[
                        const Text(
                          'A little closer, wherever you are.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: Colors.white60, fontSize: 18),
                        ),
                        const SizedBox(height: 30),
                        FilledButton.icon(
                          onPressed: busy
                              ? null
                              : () => action(() => widget.api.googleSignIn()),
                          icon: const Icon(Icons.login),
                          label: Text(
                            busy ? 'Connecting…' : 'Continue with Google',
                          ),
                        ),
                        const SizedBox(height: 16),
                        const Text(
                          'Use your existing Google account. Your Snugglee identity and purchases stay with your account.',
                          textAlign: TextAlign.center,
                        ),
                      ],
                      if (stage == 'policy') ...[
                        for (final page in [
                          'terms',
                          'privacy',
                          'community',
                          'child-safety',
                        ])
                          TextButton(
                            onPressed: () => launchUrl(
                              Uri.parse('https://snuggleeliveapp.com/$page'),
                              mode: LaunchMode.externalApplication,
                            ),
                            child: Text(widget.policies[page]['title']),
                          ),
                        CheckboxListTile(
                          value: accepted,
                          onChanged: (v) =>
                              setState(() => accepted = v ?? false),
                          title: const Text(
                            'I am 18 or older, accept the Terms and Community Guidelines, and have read the Privacy Policy and Child Safety Standards.',
                          ),
                        ),
                        FilledButton(
                          onPressed: !accepted || busy
                              ? null
                              : () => action(() async {
                                  await widget.api.acceptPolicies(
                                    widget.policies['version'],
                                  );
                                  await load();
                                }),
                          child: const Text('Accept & continue'),
                        ),
                      ],
                      if (stage == 'error') ...[
                        const Text(
                          'We could not verify your account or device. Please retry. Up to three accounts are allowed per device.',
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 16),
                        FilledButton(
                          onPressed: load,
                          child: const Text('Try again'),
                        ),
                      ],
                      if (stage == 'restricted')
                        TextButton(
                          onPressed: () => launchUrl(
                            Uri.parse('https://snuggleeliveapp.com/support'),
                          ),
                          child: const Text('Contact support'),
                        ),
                      if (stage != 'login')
                        TextButton(
                          onPressed: () =>
                              action(() => widget.api.db.auth.signOut()),
                          child: const Text('Sign out'),
                        ),
                      const SizedBox(height: 26),
                      const Text(
                        'SNUGGLEE LIVE',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: gold,
                          letterSpacing: 4,
                          fontSize: 12,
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

class Setup extends StatefulWidget {
  final SnuggleeApi api;
  final Future<void> Function() onSaved;
  const Setup({super.key, required this.api, required this.onSaved});
  @override
  State<Setup> createState() => _SetupState();
}

class _SetupState extends State<Setup> {
  final name = TextEditingController(), bio = TextEditingController();
  bool busy = false;
  @override
  void dispose() {
    name.dispose();
    bio.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Make it yours')),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(24),
        children: [
          const Brand(),
          const SizedBox(height: 24),
          TextField(
            controller: name,
            maxLength: 40,
            decoration: const InputDecoration(labelText: 'Display name'),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: bio,
            maxLength: 240,
            maxLines: 3,
            decoration: const InputDecoration(labelText: 'About you'),
          ),
          FilledButton(
            onPressed: busy
                ? null
                : () async {
                    if (name.text.trim().length < 2) return;
                    setState(() => busy = true);
                    await perform(context, () async {
                      await widget.api.db
                          .from('profiles')
                          .update({
                            'display_name': name.text.trim(),
                            'bio': bio.text.trim(),
                            'onboarding_completed': true,
                          })
                          .eq('id', widget.api.uid);
                      await widget.onSaved();
                    });
                    if (mounted) setState(() => busy = false);
                  },
            child: const Text('Enter Snugglee'),
          ),
        ],
      ),
    ),
  );
}
