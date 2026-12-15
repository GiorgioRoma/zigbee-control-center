"""Version-pinned boundary to HA ZHA internals; fail closed on mismatch."""
from importlib.metadata import version
import inspect


def ensure_supported_versions():
    """Fail closed unless the internal ZHA/zigpy APIs match the tested stack."""
    from homeassistant.const import __version__
    if __version__ != '2026.10.4' or version('zha') != '2.3.1' or version('zigpy') != '2.3.0':
        raise RuntimeError('Versioni ZHA/Core/zigpy non validate per operazioni radio gestite')


def ensure_reporting_supported_versions():
    """Validated version set for the direct ZCL reporting adapter."""
    from homeassistant.const import __version__
    if __version__ != '2026.12.2' or version('zha') != '2.5.2' or version('zigpy') != '2.5.2':
        raise RuntimeError('Reporting ZCL nativo validato solo con Core 2026.12.2, ZHA 2.5.2 e zigpy 2.5.2')

def resolve(hass):
    ensure_supported_versions()
    from homeassistant.components.zha.helpers import get_zha_gateway
    controller = get_zha_gateway(hass).application_controller
    topology = controller.topology
    if not inspect.iscoroutinefunction(topology.scan) or not hasattr(topology, '_scan_task'):
        raise RuntimeError('API topologia non compatibile')
    if topology._scan_task is not None and not topology._scan_task.done():
        raise RuntimeError('Scansione ZHA già attiva')
    return controller


def sample(controller):
    return [{'ieee': str(d.ieee), 'lqi': d.lqi} for d in controller.devices.values()]


def topology_summary(controller):
    """Cache counts only; unchanged counts do not prove radio failure or freshness."""
    topology = controller.topology
    result = {}
    for key in ('neighbors', 'routes'):
        table = getattr(topology, key, None)
        if hasattr(table, 'values'):
            try:
                result[key] = sum(len(rows) for rows in table.values())
                result[key + '_nodes'] = len(table)
            except (TypeError, AttributeError):
                pass
    return result
