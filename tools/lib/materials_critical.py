"""First-paint CSS for the materials hub, derived from the shared bundle."""
from hashlib import sha256
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def materials_critical_block() -> str:
    subset = (ROOT / 'css/materials-hub-critical.css').read_text(encoding='utf-8').strip()
    digest = sha256((ROOT / 'css/style.min.css').read_bytes()).hexdigest()
    if not subset.startswith('/* Source SHA-256: ' + digest + ';') or '</style' in subset.lower():
        raise ValueError('Materials critical CSS is stale or unsafe; regenerate it before building.')
    return ('<!-- ekguru:materials-hub-critical:start -->\n'
            '<style id="materials-hub-critical">' + subset + '</style>\n'
            '<link href="../css/style.min.css" rel="preload" as="style" '
            'onload="this.onload=null;this.rel=\'stylesheet\'"/>\n'
            '<noscript><link href="../css/style.min.css" rel="stylesheet"/></noscript>\n'
            '<!-- ekguru:materials-hub-critical:end -->')
