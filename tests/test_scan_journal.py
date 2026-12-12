import asyncio, types, unittest
from unittest.mock import patch
from test_release import scan

class JournalTests(unittest.TestCase):
    def test_completed_diagnostic_persists_and_survives_normal_scan(self):
        async def run():
            async def radio(): pass
            async def append(*a, **k): return {'stored':True,'device_count':2}
            data=[]
            async def save(x): data.append(x)
            hass=types.SimpleNamespace(async_create_background_task=lambda c,n:asyncio.create_task(c))
            m=scan.ScanManager(hass,types.SimpleNamespace(async_append=append),asyncio.Lock())
            m.store=types.SimpleNamespace(async_save=save)
            c=types.SimpleNamespace(topology=types.SimpleNamespace(scan=radio,neighbors={1:[2]},routes={}),devices={})
            with patch.object(scan.adapter,'resolve',return_value=c):
                j=m.start(True); await m.task
                self.assertEqual(m.last_diagnostic['id'],j['id']); self.assertFalse(m.last_diagnostic['saved'])
                self.assertEqual(m.last_diagnostic['topology_after']['neighbors'],1)
                m.start(origin='automatic'); await m.task
                self.assertEqual(m.last_diagnostic['id'],j['id']); self.assertEqual(len(data[-1]['records']),2)
                self.assertTrue(m.records[-1]['saved']); self.assertEqual(m.records[-1]['origin'],'automatic')
        asyncio.run(run())
    def test_failure_logged(self):
        async def run():
            async def radio(): raise RuntimeError('radio error')
            hass=types.SimpleNamespace(async_create_background_task=lambda c,n:asyncio.create_task(c))
            m=scan.ScanManager(hass,None,asyncio.Lock())
            with patch.object(scan.adapter,'resolve',return_value=types.SimpleNamespace(topology=types.SimpleNamespace(scan=radio))):
                m.start(True); await m.task
                self.assertEqual(m.last_diagnostic['status'],'failed'); self.assertEqual(m.last_diagnostic['error'],'radio error')
        asyncio.run(run())
