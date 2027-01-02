"""Compile and run all downloadable examples with assertions and timeouts."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory


def main():
    compiler = os.getenv('CXX', 'g++')
    files = sorted(Path('docs').glob('*.cpp'))
    assert files
    with TemporaryDirectory() as directory:
        for file in files:
            version = 'c++20' if file.name in {'ch3-slot.cpp', 'ch4-phases.cpp'} else 'c++17'
            output = Path(directory) / file.stem
            print(file, version, flush=True)
            subprocess.run([compiler, '-std='+version, '-pthread', '-Wall', '-Wextra', '-Wpedantic',
                            '-Werror', '-O2', str(file), '-o', str(output)], timeout=90, check=True)
            subprocess.run([str(output)], timeout=20, check=True)
    print(f'{len(files)} programs passed.')


if __name__ == '__main__':
    main()
