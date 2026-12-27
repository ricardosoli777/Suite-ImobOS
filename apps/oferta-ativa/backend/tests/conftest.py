import pytest

# pytest-asyncio: modo auto para fixtures e testes async
pytest_plugins = ("pytest_asyncio",)


def pytest_configure(config):
    config.addinivalue_line("markers", "asyncio: mark test as asyncio")
