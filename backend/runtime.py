"""Start Nova's generic scientific worker with this plugin's providers."""

import sys
from pathlib import Path


def main():
    """Bind the injected shared toolkit and run one requested operation."""
    toolkit = Path(sys.argv[1]).resolve()
    sys.path.insert(0, str(toolkit))
    from reader import main as worker

    sys.argv = [
        sys.argv[0],
        *sys.argv[2:],
        "--provider-directory",
        str(Path(__file__).resolve().parent.parent),
    ]
    return worker()


if __name__ == "__main__":
    raise SystemExit(main())
