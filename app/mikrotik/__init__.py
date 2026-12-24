"""MikroTik RouterOS integration package."""

from .client import MikroTikClient, MikroTikError
from .diagnostics import run_diagnostics
from .services import (
    get_dhcp_leases,
    get_dns_cache,
    get_blocked_domains,
    block_domain,
    unblock_domain,
    get_block_readiness,
    fix_block_readiness,
    test_domain_resolution,
    get_hotspot_status,
    force_hotspot_relogin,
)
from .per_device_block import (
    list_device_blocks,
    block_domain_for_device,
    unblock_domain_for_device,
)

__all__ = [
    "MikroTikClient",
    "MikroTikError",
    "run_diagnostics",
    "get_dhcp_leases",
    "get_dns_cache",
    "get_blocked_domains",
    "block_domain",
    "unblock_domain",
    "get_block_readiness",
    "fix_block_readiness",
    "test_domain_resolution",
    "get_hotspot_status",
    "force_hotspot_relogin",
    "list_device_blocks",
    "block_domain_for_device",
    "unblock_domain_for_device",
]
