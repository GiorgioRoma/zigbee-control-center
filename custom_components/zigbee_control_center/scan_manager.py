"""Own the actual scan coroutine, not a browser timer."""
import asyncio
import time
import uuid
from . import native_scan_adapter as adapter

class ScanManager:
    def __init__(self, hass, history, lock):
        self.hass, self.history, self.lock = hass, history, lock
        self.state = {'status': 'idle'}
        self.task = None
        self.scheduler = None
        self.enabled = False
        self.interval = 60
        self.next_run = None
        self.records = []
        self.last_diagnostic = None
        self.schedule_error = None
        self.store = None
        self.journal_error = None
        self._config_lock = asyncio.Lock()
        self._cancel_lock = asyncio.Lock()
        self._closing = False

    async def load_journal(self):
        from homeassistant.helpers.storage import Store
        self.store = Store(self.hass, 1, 'zigbee_control_center_scan_log')
        try:
            data = await self.store.async_load() or {}
            self.records = [x for x in data.get('records', []) if isinstance(x, dict) and 'id' in x][-50:]
            self.last_diagnostic = next((x for x in reversed(self.records) if x.get('diagnostic')), None)
        except Exception as exc:
            self.journal_error = str(exc)

    async def record(self):
        item = dict(self.state)
        item['elapsed'] = max(0, round(item['finished'] - item['started'], 2))
        self.records = ([x for x in self.records if x['id'] != item['id']] + [item])[-50:]
        if item.get('diagnostic'):
            self.last_diagnostic = item
        if self.store:
            try:
                await self.store.async_save({'records': self.records})
                self.journal_error = None
            except Exception as exc:
                self.journal_error = str(exc)

    def snapshot(self):
        result = dict(self.state)
        result['active'] = self.task is not None and not self.task.done()
        if 'started' in result:
            result['elapsed'] = max(0, round(result.get('finished', time.time()) - result['started'], 2))
        result.update(auto_enabled=self.enabled, interval_minutes=self.interval, next_run=self.next_run, records=self.records, last_diagnostic=self.last_diagnostic, schedule_error=self.schedule_error, journal_error=self.journal_error)
        return result

    def start(self, diagnostic=False, origin=None):
        if self._closing:
            raise RuntimeError('Integrazione in arresto')
        if self.snapshot()['active'] or self._cancel_lock.locked():
            raise RuntimeError('Scansione già in corso')
        controller = adapter.resolve(self.hass)
        self.state = {'id': uuid.uuid4().hex, 'status': 'running', 'started': time.time(), 'diagnostic': diagnostic, 'origin': origin or ('diagnostic' if diagnostic else 'manual'), 'saved': False}
        self.task = self.hass.async_create_background_task(self._run(controller, diagnostic), 'zcc_topology_scan')
        return self.snapshot()

    async def _run(self, controller, diagnostic):
        try:
            self.state['topology_before'] = adapter.topology_summary(controller)
            await controller.topology.scan()
            self.state['topology_after'] = adapter.topology_summary(controller)
            if not diagnostic:
                self.state['status'] = 'saving'
                try:
                    async with self.lock:
                        result = await self.history.async_append(time.time(), adapter.sample(controller), source='zha_scan_cache')
                    self.state['saved'] = result['stored']
                    self.state['saved_device_count'] = result.get('device_count')
                except Exception as exc:
                    self.state['history_error'] = str(exc)
            self.state['status'] = 'completed'
        except asyncio.CancelledError:
            self.state['status'] = 'cancelled'
            raise
        except Exception as exc:
            self.state.update(status='failed', error=str(exc))
        finally:
            self.state['finished'] = time.time()
            await self.record()

    async def cancel(self, job_id):
        async with self._cancel_lock:
            if self.state.get('id') != job_id:
                raise RuntimeError('Sessione cambiata')
            task = self.task
            if self.snapshot()['active'] and self.state['status'] == 'running':
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)
                if self.state.get('id') == job_id and self.state['status'] == 'running':
                    self.state.update(status='cancelled', finished=time.time())
                    await self.record()
            return self.snapshot()

    async def configure(self, enabled, interval):
        if type(interval) is not int or not 15 <= interval <= 1440:
            raise ValueError('Intervallo ammesso: 15–1440 minuti')
        async with self._config_lock:
            if self._closing and enabled:
                raise RuntimeError('Integrazione in arresto')
            if self.scheduler:
                self.scheduler.cancel()
                await asyncio.gather(self.scheduler, return_exceptions=True)
            self.enabled, self.interval = enabled, interval
            self.schedule_error = None
            self.next_run = None
            # A temporarily unavailable ZHA must not discard the persisted schedule.
            if enabled and not self.snapshot()['active']:
                try:
                    adapter.resolve(self.hass)
                except Exception as exc:
                    self.schedule_error = str(exc)
            self.scheduler = self.hass.async_create_background_task(self._schedule(), 'zcc_auto_scan') if enabled else None

    async def _schedule(self):
        while True:
            self.next_run = time.time() + self.interval * 60
            await asyncio.sleep(self.interval * 60)
            try:
                self.start(origin='automatic')
                self.schedule_error = None
            except Exception as exc:
                self.schedule_error = str(exc)

    async def close(self):
        self._closing = True
        await self.configure(False, self.interval)
        if self.snapshot()['active']:
            await self.cancel(self.state['id'])
            if self.snapshot()['active']:
                await asyncio.gather(self.task, return_exceptions=True)
