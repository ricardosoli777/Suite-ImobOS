"""Adoção segura de configuração e geração de templates `*_FILE` (MP-070)."""

from .adoption import adopt_module_env, parse_env_file, render_secret_file_template

__all__ = ["adopt_module_env", "parse_env_file", "render_secret_file_template"]
