import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';

import '../core/api.dart';
import '../core/models.dart';
import '../ui/design.dart';
import 'room.dart';

class Events extends StatefulWidget {
  final SnuggleeApi api;
  final Member me;
  const Events({super.key, required this.api, required this.me});
  @override
  State<Events> createState() => _EventsState();
}

class _EventsState extends State<Events> {
  late Future<List<dynamic>> data;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    reload();
  }

  void reload() {
    data = Future.wait<dynamic>([
      widget.api.db
          .from('scheduled_events')
          .select()
          .gte(
            'starts_at',
            DateTime.now()
                .subtract(const Duration(days: 1))
                .toUtc()
                .toIso8601String(),
          )
          .order('starts_at')
          .limit(100),
      widget.api.db
          .from('event_reminders')
          .select('event_id')
          .eq('user_id', widget.api.uid),
      widget.api.db
          .from('rooms')
          .select('id,name')
          .eq('created_by', widget.api.uid)
          .limit(30),
    ]);
  }

  Future<void> mutate(String action, Json payload) async {
    if (busy) return;
    setState(() => busy = true);
    await perform(context, () async {
      await widget.api.rpc('event_action', {
        'p_action': action,
        'p_payload': payload,
      });
      if (mounted) setState(reload);
    });
    if (mounted) setState(() => busy = false);
  }

  Future<void> edit(List rooms, [Json? event]) async {
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) =>
            EventEditor(api: widget.api, rooms: rooms, event: event),
      ),
    );
    if (mounted) setState(reload);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Events')),
    body: FutureBuilder<List<dynamic>>(
      future: data,
      builder: (c, s) {
        if (s.hasError) return Failure(retry: () => setState(reload));
        if (!s.hasData) return const Loading();
        final reminders = {for (final r in s.data![1] as List) r['event_id']};
        return ListView(
          padding: const EdgeInsets.all(22),
          children: [
            FilledButton.icon(
              onPressed: busy ? null : () => edit(s.data![2]),
              icon: const Icon(Icons.add),
              label: const Text('Schedule event'),
            ),
            const SizedBox(height: 16),
            const Text(
              'Times shown in your local time zone. Reminders appear in your notifications.',
            ),
            const SizedBox(height: 16),
            if ((s.data![0] as List).isEmpty)
              const Text('Create the first upcoming event.'),
            for (final row in s.data![0] as List)
              JewelCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      row['title'],
                      style: const TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    Text(row['description'] ?? ''),
                    const SizedBox(height: 10),
                    Text(
                      '${DateTime.parse(row['starts_at']).toLocal()} · ${row['status']}',
                      style: const TextStyle(color: gold),
                    ),
                    if (row['status'] == 'scheduled' &&
                        DateTime.parse(
                          row['starts_at'],
                        ).isAfter(DateTime.now()))
                      TextButton(
                        onPressed: busy
                            ? null
                            : () => mutate('remind', {
                                'id': row['id'],
                                'enabled': !reminders.contains(row['id']),
                              }),
                        child: Text(
                          reminders.contains(row['id'])
                              ? 'Remove reminder'
                              : 'Remind me',
                        ),
                      ),
                    if (row['host_id'] == widget.api.uid &&
                        row['status'] == 'scheduled')
                      Wrap(
                        spacing: 12,
                        children: [
                          TextButton(
                            onPressed: busy
                                ? null
                                : () => edit(
                                    s.data![2],
                                    Map<String, dynamic>.from(row),
                                  ),
                            child: const Text('Edit'),
                          ),
                          TextButton(
                            onPressed: busy
                                ? null
                                : () async {
                                    final yes = await showDialog<bool>(
                                      context: context,
                                      builder: (c) => AlertDialog(
                                        title: const Text('Cancel event?'),
                                        content: const Text(
                                          'Members who requested reminders will be notified.',
                                        ),
                                        actions: [
                                          TextButton(
                                            onPressed: () =>
                                                Navigator.pop(c, false),
                                            child: const Text('Keep event'),
                                          ),
                                          FilledButton(
                                            onPressed: () =>
                                                Navigator.pop(c, true),
                                            child: const Text('Cancel event'),
                                          ),
                                        ],
                                      ),
                                    );
                                    if (yes == true && mounted)
                                      await mutate('cancel', {
                                        'id': row['id'],
                                        'version': row['version'],
                                      });
                                  },
                            child: const Text('Cancel event'),
                          ),
                        ],
                      ),
                    if (row['room_id'] != null &&
                        !['cancelled', 'ended'].contains(row['status']))
                      FilledButton.tonal(
                        onPressed: () => Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => RoomPage(
                              api: widget.api,
                              me: widget.me,
                              id: row['room_id'],
                            ),
                          ),
                        ),
                        child: const Text('Open room'),
                      ),
                  ],
                ),
              ),
          ],
        );
      },
    ),
  );
}

class EventEditor extends StatefulWidget {
  final SnuggleeApi api;
  final List rooms;
  final Json? event;
  const EventEditor({
    super.key,
    required this.api,
    required this.rooms,
    this.event,
  });
  @override
  State<EventEditor> createState() => _EventEditorState();
}

class _EventEditorState extends State<EventEditor> {
  late TextEditingController title, description;
  late DateTime start, end;
  late String id;
  String language = 'en';
  String? room;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    final e = widget.event;
    title = TextEditingController(text: e?['title'] ?? '');
    description = TextEditingController(text: e?['description'] ?? '');
    start = e == null
        ? DateTime.now().add(const Duration(hours: 1))
        : DateTime.parse(e['starts_at']).toLocal();
    end = e?['ends_at'] == null
        ? start.add(const Duration(hours: 1))
        : DateTime.parse(e!['ends_at']).toLocal();
    id = e?['id'] ?? const Uuid().v4();
    room = e?['room_id'];
    language = e?['language_code'] ?? 'en';
  }

  @override
  void dispose() {
    title.dispose();
    description.dispose();
    super.dispose();
  }

  Future<void> pick(bool first) async {
    final current = first ? start : end, now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: current.isBefore(now) ? now : current,
      firstDate: now,
      lastDate: now.add(const Duration(days: 365)),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(current),
    );
    if (time == null || !mounted) return;
    setState(() {
      final value = DateTime(
        date.year,
        date.month,
        date.day,
        time.hour,
        time.minute,
      );
      if (first)
        start = value;
      else
        end = value;
    });
  }

  Future<void> save() async {
    if (busy || title.text.trim().isEmpty) return;
    setState(() => busy = true);
    await perform(context, () async {
      await widget.api.rpc('event_action', {
        'p_action': 'save',
        'p_payload': {
          'id': id,
          'version': widget.event?['version'] ?? 0,
          'title': title.text.trim(),
          'description': description.text.trim(),
          'startsAt': start.toUtc().toIso8601String(),
          'endsAt': end.toUtc().toIso8601String(),
          'language': language,
          'roomId': room,
        },
      });
      if (mounted) Navigator.pop(context);
    });
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(widget.event == null ? 'Schedule event' : 'Edit event'),
    ),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(22),
        children: [
          TextField(
            controller: title,
            enabled: !busy,
            maxLength: 80,
            decoration: const InputDecoration(labelText: 'Title'),
          ),
          TextField(
            controller: description,
            enabled: !busy,
            maxLines: 3,
            maxLength: 500,
            decoration: const InputDecoration(labelText: 'Description'),
          ),
          ListTile(
            title: const Text('Starts'),
            subtitle: Text('$start'),
            trailing: const Icon(Icons.calendar_month),
            onTap: busy ? null : () => pick(true),
          ),
          ListTile(
            title: const Text('Ends'),
            subtitle: Text('$end'),
            trailing: const Icon(Icons.schedule),
            onTap: busy ? null : () => pick(false),
          ),
          Wrap(
            spacing: 8,
            children: [
              for (final l in ['en', 'hi', 'ar', 'de', 'id'])
                ChoiceChip(
                  label: Text(l),
                  selected: language == l,
                  onSelected: busy ? null : (_) => setState(() => language = l),
                ),
            ],
          ),
          const SizedBox(height: 16),
          DropdownButtonFormField<String>(
            initialValue: room,
            decoration: const InputDecoration(labelText: 'Link your room'),
            items: [
              const DropdownMenuItem(value: null, child: Text('No room yet')),
              for (final r in widget.rooms)
                DropdownMenuItem(
                  value: r['id'] as String,
                  child: Text(r['name']),
                ),
            ],
            onChanged: busy ? null : (v) => setState(() => room = v),
          ),
          const SizedBox(height: 16),
          const Text(
            'Start at least 5 minutes ahead. The event must end within 24 hours of its start.',
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: busy ? null : save,
            child: const Text('Save event'),
          ),
        ],
      ),
    ),
  );
}
