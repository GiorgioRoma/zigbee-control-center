import ast, asyncio, importlib.util, pathlib, sys, tempfile, types, unittest, json
from unittest.mock import patch
ROOT=pathlib.Path(__file__).parents[1]
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,path); mod=importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); return mod
pkg=types.ModuleType('zcc_test'); pkg.__path__=[str(ROOT/'custom_components/zigbee_control_center')]; sys.modules['zcc_test']=pkg
scan=load('zcc_test.scan_manager',ROOT/'custom_components/zigbee_control_center/scan_manager.py')

class ReleaseTests(unittest.TestCase):
    def test_real_scan_completion_cancel_and_history(self):
        async def run():
            gate=asyncio.Event(); saved=[]
            async def radio(): await gate.wait()
            async def append(*args, **kwargs): saved.append(kwargs['source']); return {'stored':True}
            controller=types.SimpleNamespace(topology=types.SimpleNamespace(scan=radio),devices={})
            hass=types.SimpleNamespace(async_create_background_task=lambda coro,name:asyncio.create_task(coro))
            manager=scan.ScanManager(hass,types.SimpleNamespace(async_append=append),asyncio.Lock())
            with patch.object(scan.adapter,'resolve',return_value=controller):
                job=manager.start(); self.assertTrue(job['active'])
                with self.assertRaises(RuntimeError): manager.start()
                await asyncio.sleep(0); await manager.cancel(job['id'])
                self.assertEqual(manager.snapshot()['status'],'cancelled'); self.assertFalse(saved)
                manager.start(); gate.set(); await manager.task
                self.assertEqual(manager.snapshot()['status'],'completed'); self.assertEqual(saved,['zha_scan_cache'])
                manager.start(True); await manager.task; self.assertEqual(len(saved),1)
                await manager.configure(True,60); self.assertTrue(manager.enabled)
                await manager.close(); self.assertFalse(manager.enabled)
        asyncio.run(run())

    def test_no_private_zha_tasmota_imports(self):
        for p in (ROOT/'custom_components').rglob('*.py'):
            if p.name in ('native_scan_adapter.py', 'native_reporting_adapter.py'): continue
            self.assertNotRegex(p.read_text(),r'homeassistant\.components\.(zha|tasmota)\b|TASMOTA_DISCOVERY_INSTANCE|application_controller\.topology')


class Reliability(unittest.IsolatedAsyncioTestCase):
    async def test_unavailable_adapter_does_not_disable_schedule(self):
        hass=types.SimpleNamespace(async_create_background_task=lambda c,n:asyncio.create_task(c))
        m=scan.ScanManager(hass,None,asyncio.Lock())
        with patch.object(scan.adapter,'resolve',side_effect=RuntimeError('ZHA not ready')):
            await m.configure(True,15)
            self.assertTrue(m.enabled); self.assertIsNotNone(m.scheduler); self.assertEqual(m.schedule_error,'ZHA not ready')
            await m.close()
        self.assertFalse(m.enabled)

    async def test_cancel_before_task_runs(self):
        async def radio(): raise AssertionError('must not run')
        hass=types.SimpleNamespace(async_create_background_task=lambda c,n:asyncio.create_task(c))
        m=scan.ScanManager(hass,None,asyncio.Lock())
        c=types.SimpleNamespace(topology=types.SimpleNamespace(scan=radio))
        with patch.object(scan.adapter,'resolve',return_value=c):
            job=m.start(); await m.cancel(job['id'])
        self.assertEqual(m.state['status'],'cancelled'); self.assertEqual(len(m.records),1)

    async def test_save_cannot_be_cancelled_by_radio_cancel(self):
        saving=asyncio.Event(); release=asyncio.Event()
        async def radio(): pass
        async def append(*a,**k): saving.set(); await release.wait(); return {'stored':True}
        hass=types.SimpleNamespace(async_create_background_task=lambda c,n:asyncio.create_task(c))
        m=scan.ScanManager(hass,types.SimpleNamespace(async_append=append),asyncio.Lock())
        c=types.SimpleNamespace(topology=types.SimpleNamespace(scan=radio),devices={})
        with patch.object(scan.adapter,'resolve',return_value=c):
            j=m.start(); await saving.wait(); self.assertEqual(m.state['status'],'saving'); await m.cancel(j['id']); self.assertTrue(m.snapshot()['active']); release.set(); await m.task
        self.assertTrue(m.state['saved']); self.assertEqual(m.state['status'],'completed')



class TopologyCompatibility(unittest.TestCase):
    def test_exact_supported_stacks(self):
        for core,zha,zigpy,allowed in [('2026.10.4','2.3.1','2.3.0',True),('2026.12.2','2.5.2','2.5.2',True),('2026.12.2','2.3.1','2.5.2',False),('2026.12.3','2.5.2','2.5.2',False)]:
            with self.subTest(core=core,zha=zha,zigpy=zigpy), patch.dict(sys.modules,{'homeassistant.const':types.SimpleNamespace(__version__=core)}), patch.object(scan.adapter,'version',side_effect=lambda name: {'zha':zha,'zigpy':zigpy}[name]):
                if allowed:
                    scan.adapter.ensure_supported_versions()
                else:
                    with self.assertRaises(RuntimeError): scan.adapter.ensure_supported_versions()

    def test_sample_missing_lqi(self):
        controller=types.SimpleNamespace(devices={1:types.SimpleNamespace(ieee='a',lqi=120),2:types.SimpleNamespace(ieee='b'),3:types.SimpleNamespace()})
        self.assertEqual(scan.adapter.sample(controller),[{'ieee':'a','lqi':120},{'ieee':'b','lqi':None}])
