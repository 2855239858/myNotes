"""Reproduce the optional SQLite lab profile. Only the standard library is needed.

This measures local, warm, in-process calls on synthetic data. It never opens a
database file or a network socket. Times include the Python driver. Run after
closing other busy programs. No output is automatically applied to the site.
"""
from contextlib import closing
from itertools import cycle, islice
import json
import platform
import random
import sqlite3
from statistics import mean, median
from time import perf_counter_ns

ROWS, BYTES, ROUNDS = 100_000, 512, 9
POINT = 'SELECT payload FROM items WHERE id = ?'
SCAN = 'SELECT payload FROM items WHERE code = ?'
WRITE = 'UPDATE items SET flag = 3 - flag WHERE id = ?'


def benchmark():
    rng = random.Random(42)
    keys = [(rng.randrange(1, ROWS + 1),) for _ in range(50_000)]
    with closing(sqlite3.connect(':memory:', isolation_level=None)) as db:
        db.execute('CREATE TABLE items(id INTEGER PRIMARY KEY, code INTEGER, '
                   'payload BLOB, flag INTEGER)')
        db.execute('BEGIN')
        db.executemany('INSERT INTO items VALUES (?, ?, zeroblob(?), 1)',
                       ((i, i, BYTES) for i in range(1, ROWS + 1)))
        db.execute('COMMIT')
        db.execute('ANALYZE')
        plans = {}
        for sql, kind in ((POINT, 'SEARCH'), (SCAN, 'SCAN'), (WRITE, 'SEARCH')):
            plan = db.execute('EXPLAIN QUERY PLAN '+sql, keys[0]).fetchone()[3]
            plans[sql] = plan
            if not plan.startswith(kind):
                raise RuntimeError(f'Inspect this query plan before measuring {sql!r}: {plan}')
        for key in keys[:8]:
            assert db.execute(POINT, key).fetchall() == db.execute(SCAN, key).fetchall() == [(bytes(BYTES),)]

        # A separate query mix tests the mean without feeding it into the preset.
        mixed = [POINT] * 98 + [SCAN, WRITE]
        rng.shuffle(mixed)
        batches = {
            'point': [POINT] * 10_000,
            'scan': [SCAN] * 20,
            'write': [WRITE] * 5_000,
            'mixed': mixed * 10,
        }
        values = {op: [] for op in batches}
        cur = db.cursor()
        it = cycle(keys)
        for round_index in range(ROUNDS + 1):
            order = list(batches)
            rng.shuffle(order)
            for op in order:
                calls = list(zip(batches[op], islice(it, len(batches[op]))))
                start = perf_counter_ns()
                for sql, key in calls:
                    cur.execute(sql, key).fetchall()
                elapsed = perf_counter_ns() - start
                if round_index:  # Discard the complete warm-up round.
                    values[op].append(elapsed / len(calls) / 1e6)
        stats = {}
        for op, times in values.items():
            stats[op] = dict(calls=len(batches[op])*ROUNDS, meanMs=round(mean(times), 6),
                             medianBatchMs=round(median(times), 6),
                             batchMeansMs=[round(v, 6) for v in times])
        predicted = (98*mean(values['point'])+mean(values['write'])+mean(values['scan']))/100
        return dict(python=platform.python_version(), sqlite=sqlite3.sqlite_version,
                    os=platform.system(), machine=platform.machine(),
                    rows=ROWS, payloadBytes=BYTES, rounds=ROUNDS, plans=plans,
                    measurements=stats, predictedMixMs=round(predicted, 6),
                    measuredMixMs=stats['mixed']['meanMs'])


if __name__ == '__main__':
    print(json.dumps(benchmark(), indent=2))
