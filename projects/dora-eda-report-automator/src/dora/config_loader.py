import logging

logger = logging.getLogger(__name__)
from pathlib import Path

import yaml

from .schema import Config


def load_config(config_path: Path) -> Config:
    """
    Load and validate the YAML configuration file using Pydantic

    :param config_path: Path to the YAML configuration file
    :returns: A Config object containing the configurations
    """
    logger.info("Reading the configuration file from %s", config_path)
    with open(config_path, "r", encoding="utf-8") as file:
        config_dict = yaml.safe_load(file) or {}

    # Pydantic validation handles missing fields and types
    try:
        # Resolve relative paths against the config file location, not CWD.
        for key in ["input_file", "output_dir", "db_path", "metrics_sql"]:
            if key in config_dict and config_dict[key] is not None:
                raw_path = Path(config_dict[key])
                if not raw_path.is_absolute():
                    config_dict[key] = str((config_path.parent / raw_path).resolve())

        config = Config(**config_dict)
        logger.info("Configuration loaded and validated successfully")
        return config
    except (ValueError, TypeError, OSError, KeyError) as e:
        logger.error(f"Configuration validation failed: {e}")
        raise ValueError(f"Invalid configuration: {e}")
