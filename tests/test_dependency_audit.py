import json
import tempfile
import unittest
from pathlib import Path

import importlib.util
module_path = Path(__file__).parents[1] / 'custom_components' / 'zigbee_control_center' / 'dependency_audit.py'
spec = importlib.util.spec_from_file_location('zcc_dependency_audit', module_path)
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)
LEGACY_ENTITY_IDS = audit.LEGACY_ENTITY_IDS
scan_entity_references = audit.scan_entity_references
scan_external_references = audit.scan_external_references


class DependencyAuditTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def put(self, rel, text):
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding='utf-8')
        return path

    def test_active_yaml_reference_detected(self):
        self.put('configuration.yaml', 'automation:\n  - action: zha_toolkit.some_service\n')
        result = scan_external_references(self.root)
        self.assertEqual(result['zha_toolkit']['count'], 1)
        self.assertTrue(result['files_scanned'] >= 1)

    def test_comment_only_reference_ignored(self):
        self.put('configuration.yaml', '# zha_toolkit.some_service\n# zigbee_monitor\n')
        result = scan_external_references(self.root)
        self.assertEqual(result['zha_toolkit']['count'], 0)
        self.assertEqual(result['zigbee_monitor']['count'], 0)

    def test_storage_dashboard_without_extension_scanned(self):
        self.put('.storage/lovelace.dashboard', '{"cards":[{"entity":"sensor.zigbee_monitor_inventory"}]}')
        result = scan_external_references(self.root)
        self.assertEqual(result['zigbee_monitor']['count'], 1)

    def test_large_file_streamed_not_skipped(self):
        large = 'x' * (700 * 1024) + '\n' + 'zha_toolkit.some_service\n'
        self.put('packages/large_automation.yaml', large)
        result = scan_external_references(self.root)
        self.assertEqual(result['files_skipped_large'], 0)
        self.assertEqual(result['large_files_streamed'], 1)
        self.assertEqual(result['zha_toolkit']['count'], 1)

    def test_backup_files_excluded(self):
        self.put('backup_control_center/txn/previous/configuration.yaml', 'zha_toolkit.some_service')
        self.put('backup_thermal/old.yaml', 'zigbee_monitor')
        result = scan_external_references(self.root)
        self.assertEqual(result['zha_toolkit']['count'], 0)
        self.assertEqual(result['zigbee_monitor']['count'], 0)
        self.assertGreaterEqual(result['historical_files'], 2)

    def test_legacy_monitor_folder_excluded_from_active_scan(self):
        self.put('zigbee_monitor/zigbee_monitor.py', 'zha_toolkit.all_routes_and_neighbours')
        result = scan_external_references(self.root)
        self.assertEqual(result['zha_toolkit']['count'], 0)
        self.assertGreaterEqual(result['historical_files'], 1)

    def test_entity_registry_not_treated_as_usage(self):
        self.put('.storage/core.entity_registry', '{"entity_id":"sensor.zigbee_monitor_inventory"}')
        result = scan_external_references(self.root)
        self.assertEqual(result['zigbee_monitor']['count'], 0)

    def test_sensitive_config_entry_storage_is_not_text_scanned(self):
        payload = {
            'data': {'entries': [
                {'domain': 'zigbee_control_center', 'data': {'inventory_entity': 'sensor.zigbee_monitor_inventory'}},
                {'domain': 'zha_toolkit', 'data': {'service': 'zha_toolkit.some_service'}},
            ]}
        }
        self.put('.storage/core.config_entries', json.dumps(payload))
        result = scan_external_references(self.root)
        self.assertEqual(result['zigbee_monitor']['count'], 0)
        self.assertEqual(result['zha_toolkit']['count'], 0)

    def test_entity_reference_scanner_finds_active_reference(self):
        self.put('automations.yaml', '- id: test\n  entity_id: sensor.zigbee_monitor_inventory\n')
        result = scan_entity_references(self.root)
        self.assertEqual(len(result['sensor.zigbee_monitor_inventory']), 1)

    def test_entity_reference_scanner_ignores_registry_and_backups(self):
        self.put('.storage/core.entity_registry', '{"entity_id":"sensor.zigbee_monitor_inventory"}')
        self.put('backup_control_center/x/automation.yaml', 'sensor.zigbee_monitor_inventory')
        result = scan_entity_references(self.root)
        self.assertEqual(result['sensor.zigbee_monitor_inventory'], [])

    def test_entity_reference_scanner_includes_storage_dashboards(self):
        self.put('.storage/lovelace.dashboard', '{"entity":"input_boolean.zigbee_auto_scan"}')
        result = scan_entity_references(self.root)
        self.assertEqual(len(result['input_boolean.zigbee_auto_scan']), 1)

    def test_entity_reference_scanner_does_not_read_config_entry_store(self):
        payload = {'data': {'entries': [
            {'domain': 'zigbee_control_center', 'data': {'inventory_entity': 'sensor.zigbee_monitor_inventory'}}
        ]}}
        self.put('.storage/core.config_entries', json.dumps(payload))
        result = scan_entity_references(self.root)
        self.assertEqual(result['sensor.zigbee_monitor_inventory'], [])

    def test_all_known_legacy_entities_have_exact_allowlist(self):
        self.assertEqual(set(LEGACY_ENTITY_IDS), {
            'sensor.zigbee_monitor_inventory',
            'input_boolean.zigbee_auto_scan',
            'input_number.zigbee_scan_interval',
            'script.zigbee_monitor_scan',
            'automation.zigbee_monitor_scansione_periodica',
        })

    def test_large_single_line_storage_is_streamed(self):
        payload = '"' + ('a' * (900 * 1024)) + '","zha_toolkit.some_service"'
        self.put('.storage/lovelace.dashboard', payload)
        result = scan_external_references(self.root)
        self.assertEqual(result['large_files_streamed'], 1)
        self.assertEqual(result['zha_toolkit']['count'], 1)
        self.assertEqual(result['files_unreadable'], 0)

    def test_www_javascript_is_scanned(self):
        self.put('www/custom-dashboard.js', "hass.callService('zha_toolkit', 'some_service', {});")
        result = scan_external_references(self.root)
        self.assertEqual(result['zha_toolkit']['count'], 1)

    def test_report_contains_complete_coverage_fields(self):
        self.put('configuration.yaml', 'default_config:')
        result = scan_external_references(self.root)
        self.assertEqual(result['files_skipped_large'], 0)
        self.assertIn('large_files_streamed', result)
        self.assertFalse(result['truncated'])
        self.assertEqual(result['files_unreadable'], 0)


if __name__ == '__main__':
    unittest.main(verbosity=2)
