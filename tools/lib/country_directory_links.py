"""Links to real published country cards, with an honest directory fallback.

Use the same qualification as the directory builder, not raw/unreviewed relations.
"""
from functools import lru_cache
from pathlib import Path
import runpy

ROOT = Path(__file__).resolve().parents[2]


@lru_cache(maxsize=1)
def published_country_directory():
    builder = runpy.run_path(str(ROOT / 'tools/build-course-countries.py'))
    courses, relations, _ = builder['load']()
    by_country, _ = builder['index'](relations, courses)
    return by_country


def published_country_codes():
    return frozenset(published_country_directory())


def country_directory_link(code, name):
    code = code.upper()
    if code in published_country_codes():
        return '/courses/by-country/#country-' + code, 'Published courses for ' + name + ' →'
    return '/courses/by-country/#countries', 'Browse published courses by country →'
