import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';
import 'providers.dart';
import 'theme.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  int _tabIndex = 0;
  final _inviteCtrl = TextEditingController();
  // ponytail: allow switching among paired wearers; defaults to first authorized or dev device
  String _selectedDeviceId = 'disha-dev-001';

  @override
  void dispose() {
    _inviteCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authStateProvider).valueOrNull;
    if (user == null) {
      return Scaffold(
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.shield_outlined, size: 56, color: DishaTheme.emergencyRed),
                const SizedBox(height: 16),
                Text('Disha Safety Network', style: Theme.of(context).textTheme.headlineSmall),
                const SizedBox(height: 8),
                const Text(
                  'Wearable SOS, Guardian Live Monitoring & Community BLE Relay.',
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 24),
                FilledButton.icon(
                  onPressed: () => ref.read(safetyRepoProvider).signInWithGoogle(),
                  icon: const Icon(Icons.login),
                  label: const Text('Sign in with Google'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text('Disha Safety'),
        actions: [
          IconButton(
            tooltip: 'Sign out',
            onPressed: () => ref.read(safetyRepoProvider).signOut(),
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: IndexedStack(
        index: _tabIndex,
        children: [
          _WearerTab(deviceId: _selectedDeviceId),
          _GuardianTab(
            uid: user.uid,
            selectedDeviceId: _selectedDeviceId,
            inviteCtrl: _inviteCtrl,
            onSelectDevice: (id) => setState(() => _selectedDeviceId = id),
          ),
          _RelayTab(uid: user.uid),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (i) => setState(() => _tabIndex = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.watch), label: 'Wearer'),
          NavigationDestination(icon: Icon(Icons.map_outlined), label: 'Guardian'),
          NavigationDestination(icon: Icon(Icons.bluetooth_searching), label: 'Relay'),
        ],
      ),
    );
  }
}

class _WearerTab extends ConsumerWidget {
  final String deviceId;
  const _WearerTab({required this.deviceId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final statusAsync = ref.watch(deviceStatusProvider(deviceId));
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        statusAsync.when(
          data: (s) {
            if (s == null) {
              return const Card(
                child: Padding(
                  padding: EdgeInsets.all(16),
                  child: Text('No live telemetry yet. Power on wearable or pair via BLE.'),
                ),
              );
            }
            final ageSec = (DateTime.now().millisecondsSinceEpoch - s.lastSeenMs) ~/ 1000;
            return Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(deviceId, style: Theme.of(context).textTheme.titleMedium),
                        Chip(
                          label: Text(s.sosActive ? 'SOS ACTIVE' : (s.online ? 'ONLINE' : 'OFFLINE')),
                          backgroundColor: s.sosActive
                              ? DishaTheme.emergencyRed.withValues(alpha: 0.15)
                              : null,
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Text('Battery: ${s.batteryPct}% ${s.charging ? "(Charging)" : ""}'),
                    Text('Motion: ${s.motionState.apiName}'),
                    Text('GPS: ${s.gpsValid ? "Fresh Fix" : "No / Stale Fix"}'),
                    Text('Last seen: ${ageSec}s ago'),
                  ],
                ),
              ),
            );
          },
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (e, _) => Text('Permission or network error: $e'),
        ),
      ],
    );
  }
}

class _GuardianTab extends ConsumerWidget {
  final String uid;
  final String selectedDeviceId;
  final TextEditingController inviteCtrl;
  final void Function(String) onSelectDevice;

  const _GuardianTab({
    required this.uid,
    required this.selectedDeviceId,
    required this.inviteCtrl,
    required this.onSelectDevice,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final devicesAsync = ref.watch(authorizedDeviceIdsProvider(uid));
    final locAsync = ref.watch(liveLocationProvider(selectedDeviceId));

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: inviteCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Guardian Invite Code',
                    border: OutlineInputBorder(),
                    isDense: true,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton(
                onPressed: () async {
                  if (inviteCtrl.text.trim().isEmpty) return;
                  final id = await ref
                      .read(safetyRepoProvider)
                      .acceptGuardianInvite(inviteCtrl.text);
                  onSelectDevice(id);
                  inviteCtrl.clear();
                },
                child: const Text('Join'),
              ),
            ],
          ),
        ),
        devicesAsync.when(
          data: (ids) => ids.isEmpty
              ? const SizedBox.shrink()
              : SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  child: Row(
                    children: ids
                        .map((id) => Padding(
                              padding: const EdgeInsets.only(right: 8),
                              child: ChoiceChip(
                                label: Text(id),
                                selected: id == selectedDeviceId,
                                onSelected: (_) => onSelectDevice(id),
                              ),
                            ))
                        .toList(),
                  ),
                ),
          loading: () => const SizedBox.shrink(),
          error: (_, __) => const SizedBox.shrink(),
        ),
        Expanded(
          child: locAsync.when(
            data: (loc) {
              if (loc == null) {
                return const Center(child: Text('Waiting for authorized location...'));
              }
              final ageMin = (DateTime.now().millisecondsSinceEpoch - loc.timestampMs) ~/ 60000;
              final pos = LatLng(loc.lat, loc.lng);
              return Stack(
                children: [
                  FlutterMap(
                    options: MapOptions(initialCenter: pos, initialZoom: 15),
                    children: [
                      TileLayer(
                        urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                        userAgentPackageName: 'com.disha.safety',
                      ),
                      MarkerLayer(
                        markers: [
                          Marker(
                            point: pos,
                            width: 40,
                            height: 40,
                            child: Icon(
                              Icons.location_on,
                              size: 40,
                              color: loc.source == 'relay'
                                  ? DishaTheme.warningAmber
                                  : DishaTheme.emergencyRed,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                  Positioned(
                    bottom: 12,
                    left: 12,
                    right: 12,
                    child: Card(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Text(
                          'Source: ${loc.source == "relay" ? "Community Relay (Observer GPS)" : "Wearable GPS"} • '
                          'Accuracy: ±${loc.accuracyM.toStringAsFixed(0)}m • Age: ${ageMin}m',
                        ),
                      ),
                    ),
                  ),
                ],
              );
            },
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => Center(child: Text('Map error: $e')),
          ),
        ),
      ],
    );
  }
}

class _RelayTab extends ConsumerWidget {
  final String uid;
  const _RelayTab({required this.uid});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final optedIn = ref.watch(relayOptInProvider);
    final scanning = ref.watch(relayScanningProvider);
    final detections = ref.watch(relayDetectionsProvider);
    final relay = ref.read(bleRelayServiceProvider);
    final repo = ref.read(safetyRepoProvider);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        SwitchListTile(
          title: const Text('Community Safety Network Opt-In'),
          subtitle: const Text(
            'Anonymously relay nearby Disha SOS BLE beacons using your phone location. '
            'You never gain access to wearer history.',
          ),
          value: optedIn,
          onChanged: (v) async {
            ref.read(relayOptInProvider.notifier).state = v;
            await repo.setCommunityRelayOptIn(uid, v);
            if (!v && scanning) {
              await relay.stopScanning();
              ref.read(relayScanningProvider.notifier).state = false;
            }
          },
        ),
        const SizedBox(height: 12),
        FilledButton.icon(
          onPressed: !optedIn
              ? null
              : () async {
                  if (scanning) {
                    await relay.stopScanning();
                    ref.read(relayScanningProvider.notifier).state = false;
                  } else {
                    await relay.startScanning(
                      onUpload: repo.uploadRelayReport,
                      onDetected: (_, __) {
                        ref.read(relayDetectionsProvider.notifier).state++;
                      },
                    );
                    ref.read(relayScanningProvider.notifier).state = true;
                  }
                },
          icon: Icon(scanning ? Icons.stop : Icons.bluetooth_searching),
          label: Text(scanning ? 'Stop BLE Relay Scan' : 'Start BLE Relay Scan'),
        ),
        const SizedBox(height: 12),
        OutlinedButton.icon(
          onPressed: () async {
            final n = await relay.flushOfflineQueue(repo.uploadRelayReport);
            if (context.mounted) {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text('Flushed $n queued relay report(s).')),
              );
            }
          },
          icon: const Icon(Icons.sync),
          label: const Text('Sync Offline Relay Queue'),
        ),
        const SizedBox(height: 16),
        Text('SOS beacons detected this session: $detections'),
      ],
    );
  }
}
