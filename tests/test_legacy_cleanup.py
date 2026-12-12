import asyncio
import importlib.util
import sys
import tempfile
import types
import unittest
from pathlib import Path

ROOT = Path(__file__).parents[1]
PKG_DIR = ROOT / 'custom_components' / 'zigbee_control_center'

# Stub only the Home Assistant registry import; behavior under test is the cleanup policy.
ha = types.ModuleType('homeassistant')
helpers = types.ModuleType('homeassistant.helpers')
er_mod = types.ModuleType('homeassistant.helpers.entity_registry')
er_mod.async_get = lambda hass: hass.registry
ha.helpers = helpers
helpers.entity_registry = er_mod
sys.modules.setdefault('homeassistant', ha)
sys.modules.setdefault('homeassistant.helpers', helpers)
sys.modules['homeassistant.helpers.entity_registry'] = er_mod

pkg = types.ModuleType('zcc_test_package')
pkg.__path__ = [str(PKG_DIR)]
sys.modules['zcc_test_package'] = pkg

for name in ('dependency_audit', 'legacy_cleanup'):
    spec = importlib.util.spec_from_file_location(f'zcc_test_package.{name}', PKG_DIR / f'{name}.py')
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
legacy = sys.modules['zcc_test_package.legacy_cleanup']


class FakeRegistry:
    def __init__(self, entity_ids):
        self.entities = {entity_id: types.SimpleNamespace(entity_id=entity_id, platform=legacy.EXPECTED_PLATFORM[entity_id], config_entry_id=None, device_id=None) for entity_id in entity_ids}
        self.removed = []
    def async_remove(self, entity_id):
        self.entities.pop(entity_id, None)
        self.removed.append(entity_id)


class FakeStates:
    def __init__(self, values=None):
        self.values = values or {}
    def get(self, entity_id):
        return self.values.get(entity_id)


class FakeConfigEntries:
    def __init__(self, entries=None):
        self.entries = entries or []
        self.updated = []
    def async_entries(self, domain=None):
        return [e for e in self.entries if domain is None or e.domain == domain]
    def async_update_entry(self, entry, data=None, options=None):
        entry.data = data
        entry.options = options
        self.updated.append(entry)


class FakeHass:
    def __init__(self, config_dir, registry, states=None, entries=None):
        self.config = types.SimpleNamespace(config_dir=str(config_dir), components={'zha'})
        self.config.path = lambda *parts: str(Path(config_dir).joinpath(*parts))
        self.registry = registry
        self.states = FakeStates(states)
        self.config_entries = FakeConfigEntries(entries)
        self.services = types.SimpleNamespace(async_services=lambda: {})
    async def async_add_executor_job(self, func, *args):
        return await asyncio.to_thread(func, *args)


class FakeHistory:
    async def async_get(self):
        return {'history': [{'t': 100, 'devices': {'00:11:22:33:44:55:66:77': 100}}],
                'meta': {'legacy_import': {'status': 'completed', 'imported': 9}, 'sample_count': 11,
                         'days_retained': 30, 'storage': 'home_assistant_store'}}


class LegacyCleanupTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / 'custom_components' / 'zigbee_control_center').mkdir(parents=True)
        # The audit reads the real manifest and own-code paths from the package under test.
        self.monitor = self.root / 'zigbee_monitor'
        (self.monitor / 'history').mkdir(parents=True)
        (self.monitor / 'history' / 'sample.json').write_text('{}', encoding='utf-8')
        (self.root / 'configuration.yaml').write_text('default_config:\n', encoding='utf-8')

    def tearDown(self):
        self.tmp.cleanup()

    def test_preview_is_read_only_and_marks_orphaned_legacy_entity_removable(self):
        entity_id = 'sensor.zigbee_monitor_inventory'
        registry = FakeRegistry([entity_id])
        hass = FakeHass(self.root, registry)
        preview = asyncio.run(legacy.async_preview_legacy_cleanup(hass, FakeHistory()))
        self.assertTrue(preview['can_apply'])
        self.assertEqual(preview['removable_entity_count'], 1)
        self.assertIn(entity_id, registry.entities)  # preview never mutates
        self.assertTrue(preview['archive_monitor'])

    def test_active_entity_blocks_cleanup(self):
        entity_id = 'sensor.zigbee_monitor_inventory'
        registry = FakeRegistry([entity_id])
        hass = FakeHass(self.root, registry, states={entity_id: object()})
        preview = asyncio.run(legacy.async_preview_legacy_cleanup(hass, FakeHistory()))
        self.assertFalse(preview['can_apply'])
        self.assertIn('Entità legacy non rimovibili', ' '.join(preview['blockers']))

    def test_external_reference_blocks_cleanup(self):
        entity_id = 'sensor.zigbee_monitor_inventory'
        (self.root / 'automations.yaml').write_text(f'entity_id: {entity_id}\n', encoding='utf-8')
        registry = FakeRegistry([entity_id])
        hass = FakeHass(self.root, registry)
        preview = asyncio.run(legacy.async_preview_legacy_cleanup(hass, FakeHistory()))
        self.assertFalse(preview['can_apply'])
        self.assertTrue(preview['entity_references'][entity_id])

    def test_config_entry_data_reference_blocks_cleanup_without_reading_storage_file(self):
        entity_id = 'sensor.zigbee_monitor_inventory'
        entry = types.SimpleNamespace(domain='mqtt', data={'legacy_entity': entity_id}, options={})
        hass = FakeHass(self.root, FakeRegistry([entity_id]), entries=[entry])
        preview = asyncio.run(legacy.async_preview_legacy_cleanup(hass, FakeHistory()))
        self.assertFalse(preview['can_apply'])
        self.assertTrue(preview['entity_references'][entity_id])

    def test_apply_removes_only_orphan_registry_entry_and_archives_monitor(self):
        entity_id = 'sensor.zigbee_monitor_inventory'
        registry = FakeRegistry([entity_id])
        hass = FakeHass(self.root, registry)
        result = asyncio.run(legacy.async_apply_legacy_cleanup(hass, FakeHistory()))
        self.assertEqual(result['status'], 'completed')
        self.assertEqual(result['removed_entity_registry_entries'], [entity_id])
        self.assertNotIn(entity_id, registry.entities)
        self.assertFalse(self.monitor.exists())
        archived = Path(result['archived_directories'][0]['archive'])
        self.assertTrue((archived / 'history' / 'sample.json').exists())
        report_path = archived.parent / 'cleanup_report.json'
        self.assertTrue(report_path.exists())
        import json
        report = json.loads(report_path.read_text(encoding='utf-8'))
        self.assertEqual(report['removed_entity_registry_backup'][0]['entity_id'], entity_id)

    def test_nothing_to_do_is_reported_without_mutation(self):
        import shutil
        shutil.rmtree(self.monitor)
        registry = FakeRegistry([])
        hass = FakeHass(self.root, registry)
        preview = asyncio.run(legacy.async_preview_legacy_cleanup(hass, FakeHistory()))
        self.assertTrue(preview['nothing_to_do'])
        self.assertFalse(preview['can_apply'])

    def test_toolkit_config_entry_blocks_toolkit_archiving(self):
        toolkit_dir = self.root / 'custom_components' / 'zha_toolkit'
        toolkit_dir.mkdir(parents=True)
        entry = types.SimpleNamespace(domain='zha_toolkit', data={}, options={})
        hass = FakeHass(self.root, FakeRegistry([]), entries=[entry])
        preview = asyncio.run(legacy.async_preview_legacy_cleanup(hass, FakeHistory()))
        self.assertFalse(preview['archive_toolkit'])
        self.assertFalse(preview['nothing_to_do'])
        self.assertTrue(any('ZHA Toolkit' in x for x in preview['blockers']))


if __name__ == '__main__':
    unittest.main(verbosity=2)
